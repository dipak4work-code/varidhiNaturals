# Varidhi Naturals — D2C storefront

Seller: **Ankita Enterprises**, Udaipur (GSTIN 08AXRPJ6677Q2Z5, FSSAI 12222042000293).
Spec: `Varidhi-Naturals-Claude-Code-Prompt.md`. Plan, decisions and open questions: `docs/PLAN.md`.
Compliance checklist (must-fix before launch): `docs/COMPLIANCE.md`.

## Working agreement
- Build milestone by milestone (M1–M6 in docs/PLAN.md). **Stop after each milestone** and wait for the owner's go-ahead.
- After each milestone run `pnpm check` (lint + typecheck + tests) and give a short summary + how to test locally.
- Unclear or conflicting requirements go into docs/PLAN.md "Questions", not silent guesses.
- Test/sandbox keys only. **Ask before calling any paid or live API.** Never deploy or push without explicit OK.
- Own git repo (main → github.com/dipak4work-code/varidhiNaturals); commit/push only when asked, no Claude author/co-author lines.
- Deployed: https://varidhi-naturals.vercel.app (Vercel, Neon Singapore, `ORDERING_MODE=whatsapp`). No Git integration:
  deploy with `vercel deploy --prod` (after `pnpm db:deploy` / seed against Neon when the schema or catalogue changes).
  Ignore patterns must be root-anchored (`/storage`): an unanchored `storage/` once hid `src/server/providers/storage`.

## Stack
Next.js 16 (App Router, Turbopack, `src/proxy.ts` not middleware) · React 19 · TypeScript 6 strict · Prisma 7
(`prisma-client` generator → `src/generated/prisma`, `@prisma/adapter-pg`, config in `prisma.config.ts`) · PostgreSQL 16 ·
Tailwind v4 (tokens in `src/app/globals.css` `@theme`) · next-intl 4 (EN default unprefixed, Hindi at `/hi`) · Zod 4 · Vitest 5.
Hosting target: **Vercel + managed Postgres**; images in Cloudflare R2 (S3 API) in prod.

## Commands
```powershell
.\scripts\db.ps1 setup|start|stop|status|psql|reset   # portable Postgres 16 on localhost:5434 (no Docker on this machine)
pnpm dev                 # http://localhost:3000  (OTP codes print in this console: [otp:console])
pnpm check               # lint + typecheck + tests (run before reporting a milestone)
pnpm test                # vitest; service tests use varidhi_test (migrated automatically)
pnpm db:migrate          # prisma migrate dev  (set $env:CI=1 if it hangs on a prompt)
pnpm db:seed             # idempotent; SEED_OVERWRITE=1 resets settings/pages; SEED_ADMIN_PHONE=+91… makes an admin
pnpm db:studio           # edit prices/settings/banners/pages until the Phase 2 admin exists
pnpm assets              # placeholder SVGs + ./assets-input: <product-slug>-front.jpg, combo-<slug>.png, logo-app-icon.png
                         # (logo → header lockup + favicon/apple-icon); then pnpm db:seed swaps placeholder URLs for photos
pnpm cron:worker         # pings /api/cron/jobs every 5 min (CRON_TARGET, CRON_SECRET)
pnpm docs:templates      # regenerate docs/WHATSAPP-TEMPLATES.md from src/server/messaging/templates.ts
pnpm lhci                # Lighthouse CI vs a running prod build on :3100 (LHCI_RUNS=1 for a quick pass)
pnpm e2e                 # Playwright vs a running server (default :3100, local Edge); needs PAYMENT_PROVIDER=mock + ALLOW_MOCK_PAYMENTS=1;
                         # set E2E_SERVER_LOG=<server stdout log> for the OTP-login test; clears local rate-limit counters first
```
Env: copy `.env.example` to both `.env` (Prisma CLI, scripts) and `.env.local` (Next). Never commit real `.env*`.

## Architecture rules
- **Service layer:** all business logic in `src/server/services/*` with Zod-validated inputs. Pages, Server Actions and
  route handlers call services; they never import Prisma. ESLint `no-restricted-imports` enforces this — only
  `src/server/{services,auth,jobs}`, `db.ts`, `audit.ts`, `settings/`, `rate-limit.ts`, `prisma/`, `tests/` may import `@/server/db`.
- **Pure rules** in `src/server/rules/*` (pricing, tax, delivery, COD, coupon, claims, order-status, numbering, publish), unit-tested, no I/O.
- **Actor** (`src/server/actor.ts`) is passed into every mutating service. Role checks happen **inside services**
  (`assertRole`), and pages also gate with `requireRole()` / `requireUser()` from `src/server/auth`.
- **Audit:** every mutating service calls `audit(actor, action, entity, id, {before, after}, tx)` in the same transaction.
- **Settings:** every configurable number/text is a `Setting` row validated by `src/server/settings/schemas.ts`
  (defaults there). Read with `getSetting(key)`; write only via `updateSetting(actor, key, value)` (ADMIN).
- **Soft delete** (`deletedAt`) on Product, Variant, Combo, Coupon, Recipe, Banner — services filter it out.
- **Providers** behind interfaces in `src/server/providers/*` with console/mock defaults chosen by env
  (OTP, payment, shipping, messaging, email, storage).
- **i18n:** every UI string in `messages/en.json` + `messages/hi.json`. Bilingual DB text uses `xxxEn`/`xxxHi` columns.
- **Auth:** phone + OTP, hand-rolled sessions (SHA-256 of a random token stored; httpOnly `vn_session` cookie, 30 days sliding).
- Server Actions rely on Next's Origin check for CSRF; mutating route handlers must check Origin; webhooks verify signatures.
- Storefront URLs: /shop, /shop/[category], /products/[slug], /combos/[slug], /recipes/[slug], /policies/[slug], /search; Hindi under /hi.
- CMS pages (our-story, quality, faq, policies) render `Page` Markdown via `src/lib/markdown.ts` (escapes all HTML; small subset only).
- Home sections come from `HomeSection` rows (type → component switch in `src/app/[locale]/page.tsx`). The reviews section
  stays hidden until real approved reviews exist. Never seed fake reviews.
- Local production runs: `pnpm build` clears `.next/server/route-cache` (prebuild), because Next 16 keeps ISR output there
  across builds. Stop any old `next start` process (kill by port) before rebuilding.
- Cart/checkout/order: `src/server/web-cookies.ts` owns the signed `vn_cart` (guest cart) and `vn_orders` (guest order
  access) cookies. Order status changes only via `applyTransition()` in order.service (invoice on PLACED, stock release on
  CANCELLED, jobs). Payments: `payment.service` (`markPaid` is the single idempotent success path for handler + webhook).
- Background jobs: `enqueueJob()` (services) → `runDueJobs(JOB_HANDLERS)` via `/api/cron/jobs` (SKIP LOCKED, backoff).
  Add handlers in `src/server/jobs/handlers.ts`; unhandled job types stay PENDING. Shipments: `shipping.service`
  (courier webhook at `/api/webhooks/courier`, never a URL containing "shiprocket").
- Messaging: job handlers call `sendWhatsApp` / `sendEmail` / `sendOwnerAlert` (messaging.service). WhatsApp needs an active
  opt-in, logs to MessageLog, sends once per (order, template). Template text lives only in `messaging/templates.ts`
  (EN + HI, claims-scanned); after editing run `pnpm docs:templates` (a test checks the doc is current).
  `/api/cron/jobs` is the single housekeeping tick (expire unpaid orders, abandoned carts, rate-limit purge, jobs).
- Analytics load only after cookie consent (`vn_consent` = `a<0|1>m<0|1>`, `src/lib/consent.ts`). Use `track()` from
  `src/lib/analytics.ts`; catalogue/analytics item ids are variant SKU or `combo-<slug>` (feeds use the same ids).
- Hardening (M6): security headers in `src/lib/security-headers.ts` (static CSP allow-list, not nonces, so ISR keeps
  working; add any new third-party origin there). `clientIp()` trusts `x-real-ip`, then the LAST X-Forwarded-For hop.
  `src/server/env-check.ts` refuses to boot a live deployment (VERCEL_ENV/APP_ENV=production) with dev providers/secrets.
- Images: use `components/ui/Img` (server-rendered `<img>` + `/_next/image` srcset), **not** `next/image`: Turbopack
  copied next/image's client code into every page chunk and broke the 170 KB JS budget. Widths in `lib/image-config.ts`.
- Fonts: only the Latin subsets are preloaded; Devanagari loads on demand via unicode-range. Don't add weights casually.
- E2E includes axe (WCAG 2.1 AA, EN + HI) and a product-page JS budget (< 170 KB gzip); keep both green.
- next-intl reads `.` in message keys as nesting: never use dotted keys (a test enforces this).
- Keep the storefront layout free of per-user reads (pages stay ISR-cacheable, `revalidate = 300`); per-user bits load client-side.

## Business rules (source of truth: docs/PLAN.md §5 and settings defaults)
- Money = **integer paise**, prices **GST-inclusive**. taxable = round(price×100/(100+rate)); tax = price − taxable.
  Seller state 08 (Rajasthan): intra-state CGST+SGST (odd paisa → CGST), else IGST. Fee GST rate is a setting (5%, CA to confirm).
- Order of computation: line prices (subscription −5%) → subtotal → coupon → delivery fee on discounted subtotal → COD fee.
  Coupon discount and combo prices are apportioned across component lines (largest remainder) for the invoice.
- Courier ₹59 below ₹999, free at ₹999+. Local = Udaipur (`delivery.localPincodes`) + Ahmedabad (`delivery.localPincodePrefixes`
  380/382): ₹30, free strictly above ₹599. Local orders skip the courier COD check.
  Family Monthly Pack combo = free delivery.
- **Ordering is on WhatsApp for now** (owner, 2026-12-09): `features.onlineCheckout = false` → the cart's button opens
  wa.me/<contact.whatsappNumber> with the cart pre-filled (`lib/whatsapp-order.ts`), /checkout redirects to /cart,
  `placeOrderAction` refuses, payment is taken offline. The full checkout/payment flow stays built; flip the setting to
  re-enable. E2E global-setup turns it on for the run and global-teardown restores it.
- **COD only for Udaipur and Ahmedabad** (`cod.allowedPincodePrefixes` 313/380/382), fee ₹49, total incl. fee ≤ ₹3,000;
  courier orders also need Shiprocket COD serviceability; local orders skip that check. No prepaid discount.
- Subscriptions: modelled, but `features.subscriptions = false` (owner said no to COD/pay-link subscription orders).
- Referral modelled, `features.referral = false`.
- Order statuses via `orderService.transition()` only (map in `rules/order-status.ts`); COD needs WhatsApp confirmation before CONFIRMED.
- Order no. `VN-<IST year>-<000123>`; invoice no. `VN/<FY>/<00001>` per Indian FY.
- **Banned claims** anywhere (EN + HI): organic, cures, diabetic-friendly, sugar-free, weight loss, chemical-free.
  `rules/claims.ts` + a test scanning seed data and message files; services reject them on save.
- Product publish requires FRONT + BACK_LABEL images, ingredients, net quantity, MRP, best before, storage,
  manufacturer/packer, country of origin, customer care (`rules/publish.ts`).
- FSSAI licence number must show in the footer, on every product page and on every invoice.

## Design
Mobile-first, mid-range Android on 4G. Tokens: leaf-900 #1F4D0B, leaf-950 #16380A, lime-500 #B9DA03, saffron-500 #FB7D02
(text on saffron = #2A1405, never white), earth-600 #895B38, cream-100 #F7EFE8, paper #FFFDF9, ink #2B2416,
ink-muted #6B5A45, salt-pink #FBD6E6 (Pink Salt only). Poppins 600/700 headings (Mukta for Hindi headings), Mukta body ≥16px.
Lime/saffron split **arch** motif (`components/storefront/Arch.tsx`) at most once per screen. Pill buttons ≥44px.
No emoji, no gradient washes, inline SVG icons only (`components/ui/Icon.tsx`), WCAG AA.
