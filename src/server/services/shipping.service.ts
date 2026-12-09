import 'server-only';
import { z } from 'zod';
import { db, type Tx } from '../db';
import { assertRole, DomainError, NotFoundError, type Actor } from '../actor';
import { audit } from '../audit';
import { sha256 } from '../auth/crypto';
import { getShippingProvider, type CourierStatus } from '../providers/shipping';
import { canTransition, type OrderStatusValue } from '../rules/order-status';
import { getSettings } from '../settings';
import type { AddressSnapshot } from './invoice.service';
import { applyTransition } from './order.service';
import { normalizeIndianMobile } from '@/lib/india';
import type { Prisma } from '@/generated/prisma/client';

/**
 * Create the shipment for a CONFIRMED/PACKED order. Idempotent: a placeholder row ("CREATING") is written first,
 * so a second caller (job retry, staff click) sees it and does not book the courier twice.
 * LOCAL (Udaipur) orders get a "local" shipment with no courier; staff deliver them.
 */
export async function createShipmentForOrder(actor: Actor, orderId: string) {
  assertRole(actor, 'STAFF');
  const provider = getShippingProvider();
  const claim = await db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: { include: { variant: { select: { weightGrams: true } } } }, shipments: true },
    });
    if (!order) throw new NotFoundError('order');
    const existing = order.shipments.find((s) => s.status !== 'FAILED' && s.status !== 'CANCELLED');
    if (existing) return { existing, order: null };
    if (!['CONFIRMED', 'PACKED'].includes(order.status)) throw new DomainError('shipment.orderNotReady', { status: order.status });
    const local = order.deliveryType === 'LOCAL';
    const row = await tx.shipment.create({
      data: { orderId, provider: local ? 'local' : provider.name, status: local ? 'LOCAL_PENDING' : 'CREATING' },
    });
    await audit(actor, 'shipment.create', 'Shipment', row.id, { after: { orderId, provider: row.provider } }, tx);
    return { existing: null, order: local ? null : order, row };
  });
  if (claim.existing || !claim.order) return claim.existing ?? claim.row!;

  const { order, row } = claim as { order: NonNullable<typeof claim.order>; row: NonNullable<typeof claim.row> };
  const { shipping } = await getSettings('shipping');
  const addr = order.addressSnapshot as unknown as AddressSnapshot;
  const bySku = new Map<string, { name: string; sku: string; units: number; grossPaise: number; hsn: string }>();
  let weight = shipping.parcel.packagingGrams;
  for (const i of order.items) {
    weight += (i.variant?.weightGrams ?? 0) * i.qty;
    const cur = bySku.get(i.sku) ?? { name: i.nameEn, sku: i.sku, units: 0, grossPaise: 0, hsn: i.hsnCode };
    cur.units += i.qty;
    cur.grossPaise += i.lineTotalPaise - i.discountPaise;
    bySku.set(i.sku, cur);
  }
  try {
    const res = await provider.createShipment({
      orderNumber: order.number,
      orderDate: order.createdAt,
      paymentMethod: order.paymentMethod === 'COD' ? 'COD' : 'Prepaid',
      pickupPincode: shipping.pickupPincode,
      customer: { name: addr.name, phone: addr.phone, email: order.email, line1: addr.line1, line2: [addr.line2, addr.landmark].filter(Boolean).join(', ') || null, city: addr.city, state: addr.state, pincode: addr.pincode },
      items: [...bySku.values()].map((i) => ({ name: i.name, sku: i.sku, units: i.units, sellingPricePaise: Math.round(i.grossPaise / i.units), hsn: i.hsn })),
      subTotalPaise: order.grandTotalPaise,
      parcel: { lengthCm: shipping.parcel.lengthCm, breadthCm: shipping.parcel.breadthCm, heightCm: shipping.parcel.heightCm, weightGrams: weight },
    });
    const updated = await db.shipment.update({
      where: { id: row.id },
      data: { providerOrderId: res.providerOrderId, shipmentId: res.shipmentId, awb: res.awb, courier: res.courier, trackingUrl: res.trackingUrl, status: res.awb ? 'AWB_ASSIGNED' : 'BOOKED' },
    });
    await audit(actor, 'shipment.booked', 'Shipment', row.id, { after: res });
    return updated;
  } catch (e) {
    await db.shipment.update({ where: { id: row.id }, data: { status: 'FAILED', events: [{ at: new Date().toISOString(), error: String(e).slice(0, 500) }] } });
    throw e;
  }
}

const CHAIN: OrderStatusValue[] = ['CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];

/**
 * Move an order forward to the courier-reported status through allowed transitions only
 * (e.g. CONFIRMED → PACKED → SHIPPED). Late or out-of-order updates (already further along) are ignored.
 */
async function advanceOrder(tx: Tx, actor: Actor, orderId: string, target: CourierStatus, note: string) {
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
  let cur = order.status as OrderStatusValue;
  if (target === 'RTO') {
    if (cur === 'CONFIRMED' || cur === 'PACKED') {
      await advanceOrder(tx, actor, orderId, 'SHIPPED', note);
      cur = 'SHIPPED';
    }
    if (canTransition(cur, 'RTO')) await applyTransition(tx, actor, orderId, 'RTO', { note });
    return;
  }
  if (target !== 'SHIPPED' && target !== 'OUT_FOR_DELIVERY' && target !== 'DELIVERED') return;
  const want = CHAIN.indexOf(target);
  let idx = CHAIN.indexOf(cur);
  if (idx < 0 || idx >= want) return; // PLACED (COD unconfirmed), cancelled, or already past this point
  while (cur !== target) {
    const next = canTransition(cur, target) ? target : CHAIN[++idx]!;
    await applyTransition(tx, actor, orderId, next, { note });
    cur = next;
    idx = CHAIN.indexOf(cur);
  }
}

/** Courier tracking webhook: authenticate, de-duplicate, store the scan, advance the order. */
export async function handleCourierWebhook(rawBody: string, headers: Headers): Promise<'ok' | 'duplicate' | 'ignored'> {
  const provider = getShippingProvider();
  const update = provider.parseWebhook(rawBody, headers);
  if (!update) throw new DomainError('webhook.badSignature');
  const actor: Actor = { kind: 'WEBHOOK', provider: provider.name };
  const eventId = sha256(update.eventKey);

  const inserted = await db.webhookEvent.createMany({
    data: [{ provider: 'courier', eventId, type: update.rawStatus.slice(0, 100), payload: JSON.parse(rawBody) as Prisma.InputJsonValue }],
    skipDuplicates: true,
  });
  const record = await db.webhookEvent.findUniqueOrThrow({ where: { provider_eventId: { provider: 'courier', eventId } } });
  if (inserted.count === 0 && record.processedAt) return 'duplicate';

  try {
    const shipment = await db.shipment.findFirst({ where: { awb: update.awb }, orderBy: { createdAt: 'desc' } });
    if (!shipment) {
      await db.webhookEvent.update({ where: { id: record.id }, data: { processedAt: new Date(), error: 'unknown awb' } });
      return 'ignored';
    }
    await db.$transaction(async (tx) => {
      const events = Array.isArray(shipment.events) ? shipment.events : [];
      await tx.shipment.update({
        where: { id: shipment.id },
        data: { status: update.rawStatus.slice(0, 60), events: [...events, { at: update.at, status: update.rawStatus, scans: update.scans.slice(0, 20) }] as Prisma.InputJsonValue },
      });
      await advanceOrder(tx, actor, shipment.orderId, update.status, `Courier: ${update.rawStatus}`);
    });
    await db.webhookEvent.update({ where: { id: record.id }, data: { processedAt: new Date(), error: null } });
    return 'ok';
  } catch (e) {
    await db.webhookEvent.update({ where: { id: record.id }, data: { error: String(e).slice(0, 1000) } });
    throw e;
  }
}

export const trackInput = z.object({
  orderNumber: z.string().trim().toUpperCase().regex(/^VN-\d{4}-\d{6}$/, 'track.invalidNumber'),
  phone: z.string().transform((v, ctx) => {
    const p = normalizeIndianMobile(v);
    if (!p) ctx.addIssue({ code: 'custom', message: 'phone.invalid' });
    return p ?? '';
  }),
});

export interface TrackingView {
  number: string;
  status: string;
  placedAt: Date;
  deliveryType: 'LOCAL' | 'COURIER';
  city: string;
  items: Array<{ nameEn: string; nameHi: string; qty: number }>;
  timeline: Array<{ status: string; at: Date }>;
  shipment: { courier: string | null; awb: string | null; trackingUrl: string | null; status: string | null } | null;
}

/**
 * Public order tracking by order number + the phone used at checkout. Returns no address or payment details.
 * Both values must match; the same "not found" is returned either way so numbers cannot be probed.
 */
export async function trackOrder(raw: unknown): Promise<TrackingView> {
  const parsed = trackInput.safeParse(raw);
  if (!parsed.success) throw new DomainError(parsed.error.issues[0]?.message ?? 'track.notFound');
  const { orderNumber, phone } = parsed.data;
  const order = await db.order.findUnique({
    where: { number: orderNumber },
    include: { items: { select: { nameEn: true, nameHi: true, qty: true } }, events: { orderBy: { at: 'asc' } }, shipments: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
  if (!order || order.phone !== phone) throw new DomainError('track.notFound');
  const s = order.shipments[0];
  const addr = order.addressSnapshot as unknown as AddressSnapshot;
  return {
    number: order.number,
    status: order.status,
    placedAt: order.createdAt,
    deliveryType: order.deliveryType,
    city: addr.city,
    items: order.items,
    timeline: order.events.filter((e) => e.from !== e.to).map((e) => ({ status: e.to, at: e.at })),
    shipment: s && s.status !== 'FAILED' ? { courier: s.courier, awb: s.awb, trackingUrl: s.trackingUrl, status: s.status } : null,
  };
}
