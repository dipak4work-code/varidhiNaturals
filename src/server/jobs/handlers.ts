import 'server-only';
import { db } from '../db';
import type { Actor } from '../actor';
import { getCapiSender, purchasePayload } from '../providers/analytics/meta-capi';
import { createShipmentForOrder } from '../services/shipping.service';
import type { AddressSnapshot } from '../services/invoice.service';
import { codPayload } from '../messaging/templates';
import { firstName, sendEmail, sendOwnerAlert, sendWhatsApp, siteUrl } from '../services/messaging.service';
import { formatPaise } from '@/lib/money';
import type { JobHandler } from './runner';

const SYSTEM_JOB: Actor = { kind: 'SYSTEM', job: 'worker' };

async function loadOrder(id: unknown) {
  return db.order.findUnique({
    where: { id: String(id) },
    include: { items: { include: { variant: { select: { productId: true, product: { select: { slug: true, nameEn: true, nameHi: true } } } } } }, shipments: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
}
type LoadedOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;
const nameOf = (o: LoadedOrder) => firstName((o.addressSnapshot as unknown as AddressSnapshot).name);
const productName = (o: LoadedOrder, p: { nameEn: string; nameHi: string }) => (o.locale === 'hi' ? p.nameHi : p.nameEn);

/** Job type → handler. Each handler is idempotent (MessageLog / shipment checks), so retries are safe. */
export const JOB_HANDLERS: Record<string, JobHandler> = {
  'shipment.create': async (payload) => {
    await createShipmentForOrder(SYSTEM_JOB, String(payload.orderId));
  },

  'order.placed': async (payload) => {
    const o = await loadOrder(payload.orderId);
    if (!o) return;
    const total = formatPaise(o.grandTotalPaise);
    if (o.paymentMethod === 'COD') {
      await sendWhatsApp({
        to: o.phone, template: 'cod_confirm', locale: o.locale, orderId: o.id, params: [nameOf(o), o.number, total],
        quickReplyPayloads: [codPayload('YES', o.id), codPayload('NO', o.id)],
      });
    } else {
      await sendWhatsApp({ to: o.phone, template: 'order_placed', locale: o.locale, orderId: o.id, params: [nameOf(o), o.number, total] });
    }
    if (o.email) {
      await sendEmail({
        to: o.email, template: 'email.order_confirmation', orderId: o.id,
        subject: `Order ${o.number} placed — Varidhi Naturals`,
        text: [
          `Hi ${nameOf(o)},`, '', `Thank you for your order ${o.number}.`,
          ...o.items.map((i) => `• ${i.nameEn} × ${i.qty}`), '', `Total: ${total} (incl. GST)`,
          o.paymentMethod === 'COD' ? 'Payment: cash on delivery.' : 'Payment received.',
          '', `Track your order: ${siteUrl()}/track`,
        ].join('\n'),
      });
    }
    await sendOwnerAlert('owner.newOrder', `New order ${o.number} · ${total} · ${o.paymentMethod === 'COD' ? 'COD' : 'Prepaid'}`, [
      `Order ${o.number}`, `Total ${total}`, `Payment ${o.paymentMethod}`, `Delivery ${o.deliveryType}`,
      ...o.items.map((i) => `${i.sku} × ${i.qty}`),
      o.paymentMethod === 'COD' && !o.whatsappOptIn ? 'Customer did NOT opt in to WhatsApp: call to confirm this COD order.' : '',
    ].filter(Boolean), o.id);
  },

  'whatsapp.codConfirmed': async (payload) => {
    const o = await loadOrder(payload.orderId);
    if (o) await sendWhatsApp({ to: o.phone, template: 'cod_confirmed', locale: o.locale, orderId: o.id, params: [o.number] });
  },

  'order.shipped': async (payload) => {
    const o = await loadOrder(payload.orderId);
    const s = o?.shipments[0];
    if (!o || !s?.awb) return; // local deliveries have no AWB
    await sendWhatsApp({ to: o.phone, template: 'order_shipped', locale: o.locale, orderId: o.id, params: [nameOf(o), o.number, s.courier ?? 'courier', s.awb] });
  },

  'order.delivered': async (payload) => {
    const o = await loadOrder(payload.orderId);
    if (o) await sendWhatsApp({ to: o.phone, template: 'order_delivered', locale: o.locale, orderId: o.id, params: [o.number] });
  },

  'order.cancelled': async (payload) => {
    const o = await loadOrder(payload.orderId);
    if (!o) return;
    // Unpaid prepaid orders that simply expired get no message (the customer never completed checkout).
    const wasPlaced = await db.orderStatusEvent.count({ where: { orderId: o.id, to: 'PLACED' } });
    if (wasPlaced) await sendWhatsApp({ to: o.phone, template: 'order_cancelled', locale: o.locale, orderId: o.id, params: [o.number] });
  },

  'review.request': async (payload) => {
    const o = await loadOrder(payload.orderId);
    if (!o || o.status !== 'DELIVERED') return;
    const reviewed = new Set(o.userId ? (await db.review.findMany({ where: { userId: o.userId }, select: { productId: true } })).map((r) => r.productId) : []);
    const product = o.items.map((i) => i.variant).find((v) => v && !reviewed.has(v.productId));
    if (!product) return;
    await sendWhatsApp({ to: o.phone, template: 'review_request', locale: o.locale, orderId: o.id, params: [nameOf(o), productName(o, product.product)], urlButtonParam: product.product.slug });
  },

  'reorder.reminder': async (payload) => {
    const o = await loadOrder(payload.orderId);
    if (!o || o.status !== 'DELIVERED') return;
    const newer = await db.order.count({ where: { phone: o.phone, createdAt: { gt: o.createdAt }, status: { notIn: ['PENDING_PAYMENT', 'CANCELLED'] } } });
    if (newer) return; // already reordered
    const first = o.items.find((i) => i.variant)?.variant;
    if (!first) return;
    await sendWhatsApp({ to: o.phone, template: 'reorder_reminder', locale: o.locale, orderId: o.id, params: [nameOf(o), productName(o, first.product)] });
  },

  'cart.abandoned': async (payload) => {
    const cart = await db.cart.findUnique({
      where: { id: String(payload.cartId) },
      include: { user: { select: { phone: true, name: true } }, items: { include: { variant: { include: { product: { select: { nameEn: true } } } }, combo: { select: { nameEn: true } } } } },
    });
    if (!cart?.user || cart.convertedAt || !cart.items.length) return;
    const names = cart.items.map((i) => i.variant?.product.nameEn ?? i.combo?.nameEn ?? '').filter(Boolean);
    const summary = names.length > 1 ? `${names[0]} and ${names.length - 1} more` : names[0]!;
    // One reminder per stage: dedupe by cart+stage in MessageLog via the template name.
    const template = 'abandoned_cart' as const;
    const already = await db.messageLog.count({ where: { to: cart.user.phone, template, status: 'SENT', createdAt: { gt: cart.updatedAt } } });
    if (already >= (payload.stage === '24h' ? 2 : 1)) return;
    await sendWhatsApp({ to: cart.user.phone, template, locale: 'en', params: [firstName(cart.user.name), summary], once: false });
  },

  'meta.purchase': async (payload) => {
    const send = getCapiSender();
    const o = await loadOrder(payload.orderId);
    if (!send || !o || !o.adConsent) return;
    await send(purchasePayload({
      eventId: o.number, eventTime: o.createdAt, url: `${siteUrl()}/checkout`, phoneE164: o.phone, email: o.email,
      valuePaise: o.grandTotalPaise, contentIds: [...new Set(o.items.map((i) => i.sku))],
    }));
  },

  'owner.bulkEnquiryAlert': async (payload) => {
    const e = await db.bulkEnquiry.findUnique({ where: { id: String(payload.enquiryId) } });
    if (!e) return;
    await sendOwnerAlert('owner.bulkEnquiry', `Bulk enquiry from ${e.name}, ${e.city}`, [
      `Name: ${e.name}`, `Phone: ${e.phone}`, e.email ? `Email: ${e.email}` : '', e.business ? `Business: ${e.business}` : '',
      `City: ${e.city}`, `Products: ${e.products}`, `Quantity: ${e.quantity}`, e.message ? `Message: ${e.message}` : '',
    ].filter(Boolean));
  },

  'owner.latePayment': async (payload) => {
    const o = await loadOrder(payload.orderId);
    if (o) await sendOwnerAlert('owner.latePayment', `Refund needed: payment received after ${o.number} expired`, [`Order ${o.number} was cancelled for non-payment, then a payment of ${formatPaise(o.grandTotalPaise)} arrived. Refund it in Razorpay or re-create the order.`], o.id);
  },

  'owner.paymentMismatch': async (payload) => {
    const o = await loadOrder(payload.orderId);
    if (o) await sendOwnerAlert('owner.paymentMismatch', `Check payment for ${o.number}: amount mismatch`, [`The captured amount differs from the order total ${formatPaise(o.grandTotalPaise)}. The order was not placed automatically.`], o.id);
  },
};
