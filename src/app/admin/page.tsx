import { requireRole } from '@/server/auth';

export const dynamic = 'force-dynamic';

/** Phase 1 placeholder. Non-admins (and signed-out visitors) get a 404 from requireRole(). */
export default async function AdminHome() {
  const user = await requireRole('ADMIN');
  return (
    <main className="mx-auto max-w-2xl px-6 py-20">
      <p className="text-sm font-semibold uppercase tracking-widest text-earth-600">Varidhi Naturals</p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-900">Admin panel coming in Phase 2</h1>
      <p className="mt-4 text-ink-muted">
        Signed in as {user.phone} ({user.role}). Until then, edit prices, settings, banners and policy pages with
        <code className="mx-1 rounded bg-paper px-1.5 py-0.5">pnpm db:studio</code> or the seed script.
      </p>
    </main>
  );
}
