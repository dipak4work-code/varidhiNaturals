import 'server-only';
import { db, type Tx } from '../db';
import { NotFoundError } from '../actor';
import { renderInvoicePdf, type InvoiceData, type InvoiceLine } from '../invoice/InvoicePdf';
import { getStorage } from '../providers/storage';
import { financialYear, formatInvoiceNumber } from '../rules/numbering';
import { splitGst, splitInclusive } from '../rules/tax';
import { getSettings } from '../settings';
import { nextCounter } from './counter';
import { canViewOrder, type OrderAccess } from './order-access';
import { displayMobile, GST_STATES } from '@/lib/india';

/** Shape of Order.addressSnapshot (written by checkout). */
export interface AddressSnapshot {
  name: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
}

/**
 * Allocate the next number in the per-FY series (VN/2026-27/00001) and create the Invoice row.
 * Called from applyTransition(→ PLACED) inside the order transaction; idempotent per order.
 */
export async function issueInvoice(tx: Tx, orderId: string, at = new Date()) {
  const existing = await tx.invoice.findUnique({ where: { orderId } });
  if (existing) return existing;
  const fy = financialYear(at);
  const seq = await nextCounter(tx, `invoice:${fy}`);
  return tx.invoice.create({ data: { orderId, fy, seq, number: formatInvoiceNumber(fy, seq), issuedAt: at } });
}

const istDate = (d: Date) => {
  const ist = new Date(d.getTime() + 330 * 60_000);
  return `${String(ist.getUTCDate()).padStart(2, '0')}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${ist.getUTCFullYear()}`;
};

const PAYMENT_LABEL: Record<string, string> = {
  UPI: 'Prepaid (UPI)', CARD: 'Prepaid (Card)', NETBANKING: 'Prepaid (Netbanking)', WALLET: 'Prepaid (Wallet)', COD: 'Cash on delivery',
};

/** Assemble invoice data from the stored order snapshot (never from live catalogue/settings prices). */
export async function buildInvoiceData(orderId: string): Promise<InvoiceData> {
  const order = await db.order.findUnique({
    where: { id: orderId },
    include: { items: { orderBy: { id: 'asc' }, include: { combo: { select: { nameEn: true } } } }, invoice: true },
  });
  if (!order?.invoice) throw new NotFoundError('invoice');
  const { store, contact } = await getSettings('store', 'contact');
  const addr = order.addressSnapshot as unknown as AddressSnapshot;
  const inter = order.isInterState;

  const lines: InvoiceLine[] = order.items.map((i) => {
    const gst = splitGst(i.taxPaise, inter);
    return {
      description: i.combo ? `${i.nameEn} (in ${i.combo.nameEn})` : i.nameEn,
      hsn: i.hsnCode, qty: i.qty,
      grossPaise: i.lineTotalPaise, discountPaise: i.discountPaise,
      taxablePaise: i.taxablePaise, gstRate: i.gstRate, ...gst,
      totalPaise: i.lineTotalPaise - i.discountPaise,
    };
  });
  for (const [label, fee] of [['Delivery charges', order.deliveryFeePaise], ['COD charges', order.codFeePaise]] as const) {
    if (fee <= 0) continue;
    const { taxablePaise, taxPaise } = splitInclusive(fee, order.feeGstRate);
    lines.push({
      description: label, hsn: order.feeSacCode ?? '', qty: 1, grossPaise: fee, discountPaise: 0,
      taxablePaise, gstRate: order.feeGstRate, ...splitGst(taxPaise, inter), totalPaise: fee,
    });
  }
  const sum = (k: keyof InvoiceLine) => lines.reduce((a, l) => a + (l[k] as number), 0);
  const stateName = (code: string, fallback: string) => `${GST_STATES[code] ?? fallback} (State code ${code})`;

  return {
    invoiceNumber: order.invoice.number,
    invoiceDate: istDate(order.invoice.issuedAt),
    orderNumber: order.number,
    orderDate: istDate(order.createdAt),
    paymentLabel: PAYMENT_LABEL[order.paymentMethod] ?? order.paymentMethod,
    seller: {
      legalName: store.legalName,
      brandName: store.brandName,
      addressLines: [...store.addressLines, `${store.city} - ${store.pincode}`],
      gstin: store.gstin,
      fssai: store.fssaiLicence,
      stateLine: stateName(store.stateCode, store.state),
      care: `Customer care: ${contact.customerCarePhone} · ${contact.customerCareEmail}`,
    },
    buyer: {
      name: addr.name,
      phone: displayMobile(addr.phone),
      lines: [addr.line1, addr.line2, addr.landmark ? `Near ${addr.landmark}` : null, `${addr.city} - ${addr.pincode}`].filter(Boolean) as string[],
      stateLine: stateName(addr.stateCode, addr.state),
    },
    placeOfSupply: stateName(order.placeOfSupplyStateCode, addr.state),
    isInterState: inter,
    lines,
    totals: {
      taxablePaise: sum('taxablePaise'), cgstPaise: sum('cgstPaise'), sgstPaise: sum('sgstPaise'), igstPaise: sum('igstPaise'),
      discountPaise: order.discountPaise, grandTotalPaise: order.grandTotalPaise,
    },
    statusMark: order.status === 'CANCELLED' ? 'CANCELLED' : order.status === 'REFUNDED' ? 'REFUNDED' : null,
    notes: [
      'Prices are inclusive of GST. Tax is shown as a breakup of the amounts paid.',
      ...(order.codFeePaise ? ['Cash on delivery: please pay the invoice total to the delivery agent.'] : []),
    ],
  };
}

/**
 * Invoice PDF for a customer/staff download. The first render is archived in storage (as issued);
 * cancelled/refunded orders are re-rendered with a status mark.
 */
export async function getInvoicePdf(access: OrderAccess, orderNumber: string): Promise<{ filename: string; bytes: Uint8Array } | null> {
  const order = await db.order.findUnique({ where: { number: orderNumber }, select: { id: true, userId: true, status: true, invoice: true } });
  if (!order?.invoice || !canViewOrder(access, order)) return null;
  const filename = `${order.invoice.number.replaceAll('/', '-')}.pdf`;
  const storage = getStorage();
  const marked = order.status === 'CANCELLED' || order.status === 'REFUNDED';

  if (order.invoice.pdfKey && !marked) {
    const cached = await storage.get(order.invoice.pdfKey);
    if (cached) return { filename, bytes: cached };
  }
  const bytes = await renderInvoicePdf(await buildInvoiceData(order.id));
  if (!order.invoice.pdfKey && !marked) {
    const key = `invoices/${order.invoice.fy}/${filename}`;
    await storage.put(key, bytes, 'application/pdf');
    await db.invoice.update({ where: { id: order.invoice.id }, data: { pdfKey: key } });
  }
  return { filename, bytes };
}
