/** Who is performing a service call. Passed explicitly so services can check roles and audit. */
export type Role = 'CUSTOMER' | 'STAFF' | 'ADMIN';

export type Actor =
  | { kind: 'USER'; userId: string; role: Role }
  | { kind: 'GUEST' }
  | { kind: 'SYSTEM'; job?: string }
  | { kind: 'WEBHOOK'; provider: string };

export const SYSTEM: Actor = { kind: 'SYSTEM' };

export class ForbiddenError extends Error {
  constructor(message = 'Forbidden') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** Domain/validation failure that is safe to show to the user (message is a translation key). */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = 'DomainError';
  }
}

const RANK: Record<Role, number> = { CUSTOMER: 0, STAFF: 1, ADMIN: 2 };

/** Role check used INSIDE services (not only pages). SYSTEM actors pass. */
export function assertRole(actor: Actor, min: Role): void {
  if (actor.kind === 'SYSTEM') return;
  if (actor.kind !== 'USER' || RANK[actor.role] < RANK[min]) throw new ForbiddenError();
}

export const hasRole = (actor: Actor, min: Role): boolean =>
  actor.kind === 'SYSTEM' || (actor.kind === 'USER' && RANK[actor.role] >= RANK[min]);
