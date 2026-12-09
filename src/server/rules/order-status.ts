export const ORDER_STATUSES = [
  'PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED',
  'CANCELLED', 'RTO', 'REFUNDED',
] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

/** Allowed transitions. All changes go through orderService.transition(), which enforces this map. */
export const ORDER_TRANSITIONS: Record<OrderStatusValue, readonly OrderStatusValue[]> = {
  PENDING_PAYMENT: ['PLACED', 'CANCELLED'],
  PLACED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKED', 'CANCELLED'],
  PACKED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED', 'RTO'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'RTO'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: ['REFUNDED'],
  RTO: ['REFUNDED'],
  REFUNDED: [],
};

export function canTransition(from: OrderStatusValue, to: OrderStatusValue): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

/**
 * COD orders need the customer's WhatsApp confirmation before PLACED → CONFIRMED
 * (staff can override with a note, recorded in the audit log).
 */
export function confirmationBlocker(order: {
  paymentMethod: string;
  codConfirmedAt: Date | null;
}): 'COD_NOT_CONFIRMED' | null {
  return order.paymentMethod === 'COD' && !order.codConfirmedAt ? 'COD_NOT_CONFIRMED' : null;
}
