import { hasRole, type Actor } from '../actor';

/** Who may read an order: its user, staff, or the guest browser that placed it (signed cookie of order ids). */
export interface OrderAccess {
  actor: Actor;
  guestOrderIds?: readonly string[];
}

export function canViewOrder(access: OrderAccess, order: { id: string; userId: string | null }): boolean {
  if (hasRole(access.actor, 'STAFF')) return true;
  if (access.actor.kind === 'USER' && order.userId === access.actor.userId) return true;
  return Boolean(access.guestOrderIds?.includes(order.id));
}
