import { getInvoicePdf } from '@/server/services/invoice.service';
import { getOrderAccess } from '@/server/web-cookies';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/invoices/VN-2026-000123 → PDF, for the order's owner, the guest browser that placed it, or staff. */
export async function GET(_req: Request, ctx: RouteContext<'/api/invoices/[number]'>) {
  const { number } = await ctx.params;
  if (!/^VN-\d{4}-\d{6}$/.test(number)) return new Response('Not found', { status: 404 });
  const pdf = await getInvoicePdf(await getOrderAccess(), number);
  if (!pdf) return new Response('Not found', { status: 404 });
  return new Response(pdf.bytes as BodyInit, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${pdf.filename}"`,
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex',
    },
  });
}
