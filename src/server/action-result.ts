import 'server-only';
import { DomainError, ForbiddenError, NotFoundError } from './actor';

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; details?: Record<string, unknown> };

/** Map a thrown error to a safe action result. DomainError codes are translation keys under `errors`. */
export function toFailure(e: unknown, tag: string): { ok: false; error: string; details?: Record<string, unknown> } {
  if (e instanceof DomainError) return { ok: false, error: e.code, details: e.details };
  if (e instanceof NotFoundError) return { ok: false, error: 'notFound' };
  if (e instanceof ForbiddenError) return { ok: false, error: 'forbidden' };
  console.error(`[${tag}]`, e);
  return { ok: false, error: 'generic' };
}
