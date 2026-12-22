# Deploying Varidhi Naturals

**Primary path: Vercel + managed Postgres (Neon) + Cloudflare R2.** A Docker Compose fallback for a VPS is at the end.
Every step that creates an account, costs money or goes live needs the owner's OK.

**Current deployment (2026-12-09):** https://varidhi-naturals.vercel.app — Vercel project `dipak4/varidhi-naturals`
(linked to GitHub `dipak4work-code/varidhiNaturals`, so pushes to `main` deploy to production), Neon free plan
`varidhi-db` in **Singapore** (Neon on Vercel has no Mumbai region; functions pinned to `sin1` in `vercel.json`).
Runs in **WhatsApp ordering mode** (`ORDERING_MODE=whatsapp`): no online checkout or customer login, so the env check
accepts console OTP, mock payment and local storage. Env: `NEXT_PUBLIC_SITE_URL`, `SESSION_SECRET`, `CRON_SECRET`,
`ORDERING_MODE`, provider vars set to console/mock/local; `DATABASE_URL` etc. come from the Neon integration.
No cron yet (nothing time-critical without online orders). To take online orders later: set the real provider env
vars from §2, remove `ORDERING_MODE`, set Setting `features.onlineCheckout = true`, and add the cron (§4).

## 1. Before the first deploy (owner)

Open items are tracked in `docs/PLAN.md` (Questions) and `docs/COMPLIANCE.md`. Launch blockers:

- Real customer-care and grievance-officer details (Setting `contact`; set `isPlaceholder: false`).
- Real pack photos (`pnpm assets`). Google and Meta feeds reject the SVG placeholders.
- Privacy policy covering the cookies, analytics and WhatsApp (COMPLIANCE 15); the CA's sign-off on the invoice (13–14).
- Accounts: domain, Vercel, Neon, Cloudflare R2, Razorpay (KYC done, live keys), MSG91 (DLT-registered OTP template),
  Shiprocket (API user + pickup location), WhatsApp BSP (templates from `docs/WHATSAPP-TEMPLATES.md` approved), Resend
  (verified sending domain).
- Cron: Vercel Pro (5-minute crons) **or** a free external pinger. See §4.

## 2. Services to create

| Service | What to create | Env vars |
|---|---|---|
| Neon (Postgres 16, region `ap-south-1` Mumbai) | Project `varidhi`, database `varidhi`. Use the **pooled** connection string for the app. | `DATABASE_URL` |
| Cloudflare R2 | One **private** bucket (e.g. `varidhi-private`) for invoice PDFs. Product images ship from `/public` today; once the Phase 2 admin uploads images, add a public bucket or custom domain and set `S3_PUBLIC_BASE_URL` (already allowed in the CSP). | `STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (`S3_PUBLIC_BASE_URL` later) |
| Razorpay | Live keys; **auto-capture on**; webhook (below) with events `payment.captured`, `payment.failed`, `refund.processed` | `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| MSG91 | OTP template (DLT approved) | `OTP_PROVIDER=msg91`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` |
| Shiprocket | API user, pickup location, webhook token | `SHIPPING_PROVIDER=shiprocket`, `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_WEBHOOK_TOKEN` |
| WhatsApp BSP | Number, approved templates, webhook secret (the adapter is written once the BSP is chosen) | `MESSAGING_PROVIDER`, `WHATSAPP_API_KEY`, `WHATSAPP_WEBHOOK_SECRET` |
| Resend | Verified domain | `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `OWNER_ALERT_EMAIL` |
| GA4 / Meta / Clarity (optional) | Property, pixel + Conversions API token, project | `NEXT_PUBLIC_GA4_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `META_CAPI_TOKEN`, `NEXT_PUBLIC_CLARITY_ID` |

Generate secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` for
`SESSION_SECRET` (32+ chars) and `CRON_SECRET` (24+ chars).

## 3. Vercel

1. Import the project (framework: Next.js; install `pnpm install`; build `pnpm build`; Node 24). Region: **bom1 (Mumbai)**,
   next to the Neon region.
2. Set all env vars above for **Production**. Set `NEXT_PUBLIC_SITE_URL=https://<domain>`. Leave `ALLOW_MOCK_PAYMENTS` unset.
   For **Preview**, use a separate Neon branch, Razorpay **test** keys and console providers.
3. **The server refuses to start in production with an unsafe configuration** (`src/server/env-check.ts`, run from
   `src/instrumentation.ts` when `VERCEL_ENV=production`): console OTP, mock payments, placeholder secrets, local storage,
   or a non-https site URL. Missing WhatsApp, email or Shiprocket only log warnings; check the function logs after a deploy.
4. Database (from your machine, with the production `DATABASE_URL` in `.env`, ideally the **direct**, non-pooled string):
   ```powershell
   pnpm db:deploy          # prisma migrate deploy: applies prisma/migrations, never resets
   pnpm db:seed            # first time only: catalogue, settings, pages (idempotent; won't overwrite edited settings)
   $env:SEED_ADMIN_PHONE="+91XXXXXXXXXX"; pnpm db:seed   # make the owner an ADMIN
   ```
   Run `pnpm db:deploy` again before every deploy that adds a migration.
5. Domain: add `<domain>` and `www.<domain>` (redirect www → apex). Vercel issues TLS and sends HSTS;
   the app also sends `Strict-Transport-Security: max-age=63072000; includeSubDomains`. Add `preload` only once every
   subdomain serves HTTPS.

## 4. Cron (required)

`GET /api/cron/jobs` with header `Authorization: Bearer <CRON_SECRET>` runs one housekeeping tick: expire unpaid
orders (releasing stock), queue abandoned-cart reminders, purge old rate-limit rows, then send queued WhatsApp messages
and emails, book shipments and send Meta events. It needs to run **every 5 minutes**.

- **Vercel Pro**: add `vercel.json` → `{ "crons": [{ "path": "/api/cron/jobs", "schedule": "*/5 * * * *" }] }`.
  Vercel sends the `CRON_SECRET` bearer automatically when the env var is set. (Hobby only allows daily crons, and a
  sub-daily schedule fails the deploy, so the file is not committed yet.)
- **Free alternative**: cron-job.org (or similar) calling the URL every 5 minutes with the header, or
  `pnpm cron:worker` on any always-on machine (`CRON_TARGET=https://<domain>`, `CRON_SECRET=...`).

`/api/cron/release-pending` still exists (unpaid-order expiry only) but is covered by `/api/cron/jobs`.

## 5. Webhooks

| Provider | URL | Auth |
|---|---|---|
| Razorpay | `https://<domain>/api/webhooks/razorpay` | HMAC with `RAZORPAY_WEBHOOK_SECRET` |
| Shiprocket | `https://<domain>/api/webhooks/courier` (the path must not contain "shiprocket", "sr" or "kr") | `x-api-key: SHIPROCKET_WEBHOOK_TOKEN` |
| WhatsApp BSP | `https://<domain>/api/webhooks/whatsapp` | `WHATSAPP_WEBHOOK_SECRET` (exact scheme depends on the BSP) |

All three are idempotent (WebhookEvent de-duplication) and return 401 on a bad signature.

## 6. Feeds

- Google Merchant Center: scheduled fetch of `https://<domain>/feeds/google.xml` (daily).
- Meta Commerce Manager: data feed `https://<domain>/feeds/meta.xml`.

Item ids are variant SKUs or `combo-<slug>`, the same ids the Pixel and Conversions API send.

## 7. Backups

- **Neon**: point-in-time restore is built in (retention depends on the plan; check it covers at least 7 days).
- **Plus an independent nightly logical backup** kept outside Neon, because GST law needs invoices and accounts kept for
  8 years. Example (any machine with `pg_dump` 16, e.g. a scheduled task on the office PC):
  ```powershell
  $f = "varidhi-$(Get-Date -Format yyyyMMdd).dump"
  pg_dump --format=custom --no-owner --file $f "$env:PROD_DATABASE_URL_DIRECT"
  # copy $f to R2 / Google Drive; keep 30 daily + 12 monthly
  ```
- **Restore drill** (do it once before launch, then quarterly): `pg_restore --clean --no-owner -d <scratch db> <file>`,
  then start the app against it and open an order and its invoice.
- Invoice PDFs live in R2 and are re-rendered from the database if missing, so the database is what matters.

## 8. Go-live checklist

- [ ] `pnpm check` green; `pnpm e2e` and `pnpm lhci` green against a production build (see CLAUDE.md).
- [ ] Production env complete; the deploy log shows no `[env]` errors and you accept any warnings.
- [ ] One real ₹1 test product order through Razorpay live mode, then refund it; one COD order to a Udaipur pincode
      confirmed by WhatsApp reply; the invoice PDF opens; the Shiprocket AWB appears; the courier webhook moves the status.
- [ ] Cron ticking (check `/api/cron/jobs` responses in the pinger or Vercel logs).
- [ ] Webhooks show successful deliveries in the Razorpay, Shiprocket and BSP dashboards.
- [ ] `robots.txt` and `sitemap.xml` use the real domain; Search Console verified; feeds accepted.
- [ ] Backup job ran once and a restore was tested.

## 9. Fallback: VPS with Docker Compose

For a single VPS (2 vCPU / 2 GB is enough to start). Files: `Dockerfile`, `docker-compose.yml`, `deploy/Caddyfile`.
The image uses Next's standalone output (`NEXT_OUTPUT=standalone`, set in the Dockerfile), which was verified locally;
the Compose stack itself has not been run because this development machine has no Docker.

```bash
cp .env.example .env.production     # fill it: DATABASE_URL=postgresql://varidhi:<pw>@db:5432/varidhi
export POSTGRES_PASSWORD=<pw> SITE_DOMAIN=<domain> NEXT_PUBLIC_SITE_URL=https://<domain>
docker compose build
docker compose run --rm migrate     # prisma migrate deploy
docker compose run --rm migrate pnpm db:seed
docker compose up -d                # app, db, caddy (automatic HTTPS), cron (5 min), backup (nightly, 14 days)
```

- `APP_ENV=production` turns on the same startup configuration check as Vercel.
- Caddy sets `X-Real-IP` from the real peer, which the rate limiter trusts. Don't expose port 3000 directly.
- Copy `./backups/*.dump` off the server (rclone to R2/Drive) and test restores as in §7.
- Update: `git pull && docker compose build && docker compose run --rm migrate && docker compose up -d`.
