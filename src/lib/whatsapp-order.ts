import { formatPaise } from './money';

/**
 * Builds the pre-filled WhatsApp message for "Order on WhatsApp" (Setting `features.onlineCheckout = false`).
 * Pure: the cart page passes translated labels in, so the same builder serves EN and HI.
 */
export interface WhatsAppOrderLine {
  name: string;
  label?: string | null;
  qty: number;
  lineTotalPaise: number;
}

export interface WhatsAppOrderInput {
  lines: WhatsAppOrderLine[];
  subtotalPaise: number;
  discountPaise: number;
  couponCode?: string | null;
  /** null when no pincode is known yet: the delivery charge is confirmed on WhatsApp. */
  deliveryFeePaise: number | null;
  totalPaise: number;
  pincode?: string | null;
  labels: {
    intro: string;
    subtotal: string;
    coupon: string;
    delivery: string;
    deliveryFree: string;
    deliveryToConfirm: string;
    total: string;
    pincode: string;
    outro: string;
  };
}

export function whatsappOrderText(o: WhatsAppOrderInput): string {
  const L = o.labels;
  const rows = o.lines.map((l) => `• ${l.name}${l.label ? ` (${l.label})` : ''} × ${l.qty} = ${formatPaise(l.lineTotalPaise)}`);
  const sums = [`${L.subtotal}: ${formatPaise(o.subtotalPaise)}`];
  if (o.discountPaise > 0) sums.push(`${L.coupon}${o.couponCode ? ` ${o.couponCode}` : ''}: −${formatPaise(o.discountPaise)}`);
  sums.push(`${L.delivery}: ${o.deliveryFeePaise === null ? L.deliveryToConfirm : o.deliveryFeePaise === 0 ? L.deliveryFree : formatPaise(o.deliveryFeePaise)}`);
  sums.push(`${L.total}: ${formatPaise(o.totalPaise)}${o.deliveryFeePaise === null ? ` + ${L.delivery.toLowerCase()}` : ''}`);
  return [L.intro, '', ...rows, '', ...sums, ...(o.pincode ? [`${L.pincode}: ${o.pincode}`] : []), '', L.outro].join('\n');
}
