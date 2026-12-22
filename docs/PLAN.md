# Varidhi Naturals — Phase 1 Build Plan

Status: **APPROVED 2026-12-09.** M1–M6 done (2026-12-09). Phase 1 build complete; launch blockers in docs/COMPLIANCE.md and Questions below.

M6 notes: E2E now covers UPI + COD checkout, OTP login, reorder, track, cookie consent, axe (WCAG 2.1 AA on 40 pages
EN+HI + cart/checkout/banner; all pass after fixes) and a product-page JS budget (161 KB gzip < 170). Lighthouse CI
(`pnpm lhci`, mobile slow-4G): accessibility/SEO/best-practices 1.0, CLS ≈ 0, performance 0.76–0.96, but **lab LCP
3.4–5.0 s and TBT 204–285 ms miss the spec targets (2.5 s / 200 ms)**: the simulated LCP is dominated by ~165 KB of
framework JS (unthrottled LCP ≈ 0.5 s). Those two are CI warnings; regressions fail. Measure field data after launch
(Vercel Speed Insights / CrUX). Fixes made: product images server-rendered without next/image (−16 KB JS), Devanagari
fonts no longer preloaded on every page (−260 KB), cookie banner server-rendered (was the LCP element), CSP scoped to
documents. Security: static CSP + HSTS etc., spoof-proof client IP for rate limits, new limits on OTP verify / payment
start / account actions, production config check at startup. Deploy: docs/DEPLOY.md (Vercel primary; Docker Compose +
Caddy + nightly pg_dump fallback, standalone build verified, Compose not run: no Docker here). Admin: docs/ADMIN-PHASE-2.md.

M5 notes: messages go out from background jobs run by `/api/cron/jobs`, which also expires unpaid orders, queues
abandoned-cart reminders and purges old rate-limit rows (one tick every ~5 min; `pnpm cron:worker` pings it from any
machine). WhatsApp uses the console provider until a BSP is chosen; **no WhatsApp, email or Meta API has been called**.
Templates live in `src/server/messaging/templates.ts` (EN + HI); `docs/WHATSAPP-TEMPLATES.md` is generated from them for
BSP submission (`pnpm docs:templates`). Sends require an active opt-in, are logged in `message_logs` and never repeat per
(order, template). COD: `cod_confirm` with Yes/No buttons; inbound `/api/webhooks/whatsapp` (Yes/हाँ → CONFIRMED and
courier booking, No → CANCELLED + stock released; STOP/START opt-out). No opt-in → owner email says to call. Order
language follows the checkout page (EN/HI). Cookie banner (essential / analytics / marketing) gates GA4 + Clarity
(analytics) and Meta Pixel (marketing); add_to_cart, begin_checkout and purchase events; server-side Meta CAPI
purchase only with marketing consent (same event ID = order number, so Meta de-duplicates). Feeds: `/feeds/google.xml`,
`/feeds/meta.xml` (price = MRP, sale_price = selling price). Abandoned-cart reminders only for signed-in carts, in English.

M4 notes: shipping provider has a Shiprocket implementation (REST, token cached) and the mock default; **Shiprocket has not
been called** (needs your account credentials and an OK, since it is a live API). Prepaid orders auto-confirm on payment
(Setting `shipping.autoConfirmPrepaid`); CONFIRMED queues a `shipment.create` job (Setting `shipping.autoCreateShipment`),
run by `/api/cron/jobs`. Udaipur LOCAL orders get a "local" shipment (no courier). Courier tracking webhook is
`/api/webhooks/courier` (Shiprocket rejects URLs containing "shiprocket"/"sr"/"kr"), authenticated by `x-api-key`.
Courier statuses walk the order forward through allowed transitions only; DELIVERED queues review request (+7 d) and
reorder reminder (+25 d) jobs for M5. Track page `/track` is a POST Server Action (order no. + phone, no address shown).
Account: profile, orders (invoice, tracking, one-tap reorder), addresses, reviews (verified buyers, PENDING until staff
approve; approval refuses banned claims), delete-account request. OTP login links earlier guest orders with the same phone.
Subscriptions: service + page exist but are hidden/refused while `features.subscriptions` is off; **the scheduled
subscription-order job is not built** until Question 8 is decided. Review photo upload is not built (needs moderation of
images; proposed for Phase 2).

M3 notes: cart = signed `vn_cart` guest cookie or the user's open cart, merged on login. Checkout is one page with a
live server quote. Order placement is idempotent (`idempotencyKey`) and reserves stock in the same transaction.
COD orders go straight to PLACED; prepaid orders wait in PENDING_PAYMENT and are cancelled (stock released) after
`checkout.pendingPaymentMinutes` (30) by `/api/cron/release-pending`. **The invoice number is allocated when an order
reaches PLACED** (COD at placement, prepaid on payment); see COMPLIANCE item 13. Guests can view their own orders via a
signed `vn_orders` cookie; the track page (order no. + phone) comes in M4. Razorpay uses its REST API directly (no SDK);
`PAYMENT_PROVIDER=mock` shows a test-mode pay sheet. Razorpay **auto-capture must be enabled** on the account
(we act on `payment.captured`). Invoice PDFs are English-only (built-in Helvetica; no ₹ glyph, so "Rs.").
New question 15 below.

M2 notes: "Add to cart" buttons call a stub that shows a notice until the M3 cart service exists. Shop URLs are
`/shop` and `/shop/[category]`. The pincode check uses the mock shipping provider until Shiprocket (M4). Bulk enquiries
are saved and queue an `owner.bulkEnquiryAlert` job; the M5 worker delivers it.
Source spec: [Varidhi-Naturals-Claude-Code-Prompt.md](../Varidhi-Naturals-Claude-Code-Prompt.md)

## 0. Decisions from the owner (2026-12-09)

- **Customer care phone/email, grievance officer:** placeholders for now (Setting `contact`, shown as "To be updated" in dev).
- **Subscriptions:** the owner answered "no" to COD/pay-link subscription orders. The data model stays (as the spec requires), behind `features.subscriptions = false`, so the subscribe toggle is hidden. Next step: confirm whether to drop subscriptions from Phase 1 or wait for Razorpay recurring (e-mandate) approval.
- **COD is allowed only in Udaipur and Ahmedabad.** Setting `cod.allowedPincodePrefixes`, default `["313", "380", "382"]`, editable later. Ahmedabad city is 380xxx; 382xxx also covers Gandhinagar and nearby areas, so the owner should trim this list. Udaipur local orders skip the courier COD check. Ahmedabad orders still need Shiprocket's COD serviceability and the ₹3,000 limit.
- **Hosting: Vercel + managed Postgres** (e.g. Neon). Consequences:
  - The storage module's prod driver is S3-compatible (Cloudflare R2), because Vercel's filesystem is read-only. Local disk is used in dev.
  - Background jobs run through `/api/cron/*` route handlers secured by `CRON_SECRET`. **Vercel Hobby crons run at most once a day**, but abandoned-cart (1 h) and job retries need roughly every 5–15 minutes. Options: Vercel Pro, or a free external pinger (e.g. cron-job.org) hitting the same endpoints. To decide before M5.
  - Invoice PDFs are generated in a Node.js-runtime route and stored in R2.
  - Dockerfile/compose are still shipped as a fallback, as the spec asks, but Vercel is the documented primary path.
- **Git:** not answered, so the folder stays untracked; no `git init`.

---

## 1. Stack (pinned versions, checked 2026-12-09)

| Concern | Choice | Version |
|---|---|---|
| Framework | Next.js App Router, TypeScript strict, React Server Components by default | next 16.5.x |
| DB / ORM | PostgreSQL 16 + Prisma (stable 7.x; 8.0 is still RC, so not used) | prisma 7.10.x |
| Styling | Tailwind CSS v4 (CSS-first `@theme` tokens) + in-repo `src/components/ui` | tailwindcss 4.3.x |
| Validation | Zod | zod 4.x |
| i18n | next-intl, `localePrefix: 'as-needed'` (EN at `/`, Hindi at `/hi/...`) | next-intl 4.x |
| Payments | Razorpay Node SDK + Checkout.js (test keys only) | razorpay 2.9.x |
| PDF invoices | @react-pdf/renderer (pure JS, works in Docker and Vercel; supports a Devanagari-capable font) | 4.x |
| Images | sharp (asset pipeline + `next/image` optimisation) | 0.35.x |
| Tests | Vitest (unit + service tests against a real test DB), Playwright (E2E) | vitest 5.x, playwright 1.65.x |
| Perf | Lighthouse CI (`@lhci/cli`) | latest |
| Package manager | pnpm 9 | |

### Auth choice: hand-rolled session auth (Lucia-style), not Auth.js

- Login is phone + OTP only. Auth.js has no first-class OTP-by-SMS provider; bending its Credentials provider means JWT sessions and no server-side revocation.
- Lucia itself is deprecated (its author now publishes it as a guide), so I'll follow that guide: a `Session` table, a random 32-byte token in an `httpOnly; Secure; SameSite=Lax` cookie, SHA-256 hash stored in the DB, sliding 30-day expiry, and revoke on logout or role change.
- Guest checkout keeps a signed `vn_cart` cookie (cart id only); on login the guest cart merges into the user's cart.
- CSRF: Server Actions get Next's built-in Origin check. Route handlers that mutate state check `Origin`/`Host` plus a double-submit token. Webhooks are exempt and verified by signature instead.

---

## 2. Local dev environment (this machine)

- **No Docker here.** Dev DB is a **portable PostgreSQL 16** copied into `tools/pgsql` (gitignored, same build as the AttendanceApp one), managed by `scripts/db.ps1 setup|start|stop|status`, **port 5434** (5432 and 5433 are already in use). Databases: `varidhi_dev` and `varidhi_test`.
- `Dockerfile` (multi-stage, Next `output: 'standalone'`) and `docker-compose.yml` (app + postgres + caddy + worker) are still provided for the VPS. They won't be run locally.
- All external providers default to **mock/console** implementations, selected by env (`OTP_PROVIDER=console`, `SHIPPING_PROVIDER=mock`, `MESSAGING_PROVIDER=console`, `EMAIL_PROVIDER=console`, `STORAGE_DRIVER=local`). Razorpay runs in test mode once you give me test keys. Until then a `mock` payment provider simulates success and failure.

---

## 3. Folder structure

```
/
├─ CLAUDE.md                     # stack, commands, conventions, business rules (for future sessions)
├─ docs/  PLAN.md  ADMIN-PHASE-2.md  DEPLOY.md  COMPLIANCE.md
├─ assets-input/                 # raw logo + pack photos (you provide; gitignored output in public/images)
├─ scripts/  db.ps1  process-assets.ts  cron-worker.ts
├─ prisma/  schema.prisma  migrations/  seed.ts  seed-data/*.ts
├─ messages/  en.json  hi.json
├─ public/images/                # generated: logo + pack shots @400/800/1200 (webp + avif)
├─ src/
│  ├─ app/
│  │  ├─ [locale]/               # all customer pages (en default, hi)
│  │  │  ├─ (shop)/ page.tsx, shop/, category/[slug]/, products/[slug]/, combos/, recipes/, search/
│  │  │  ├─ cart/ checkout/ order/[number]/ track/
│  │  │  ├─ account/ (orders, addresses, subscriptions, delete-request)
│  │  │  ├─ our-story/ quality/ bulk-orders/ contact/ faq/ policies/[slug]/
│  │  │  └─ login/
│  │  ├─ admin/                  # Phase 1 placeholder (role-gated, 404 otherwise)
│  │  ├─ api/                    # route handlers: webhooks/razorpay, webhooks/shiprocket, webhooks/whatsapp, otp, cron
│  │  ├─ feeds/ google.xml/ meta.xml/
│  │  ├─ sitemap.ts robots.ts
│  ├─ components/ ui/ (Button, Pill, Chip, Card, Input, Sheet, Icon...) · storefront/ (ProductCard, ComboCard, Arch, TrustRow, SwapGuide, StickyAddBar, WhatsAppFab, BottomNav...)
│  ├─ i18n/  routing.ts request.ts
│  ├─ lib/   money.ts  phone.ts  pincode.ts  seo/jsonld.ts  analytics/
│  └─ server/
│     ├─ db.ts                   # Prisma client (imported ONLY by services/repos)
│     ├─ auth/                   # session, otp, requireUser(), requireRole()
│     ├─ audit.ts                # audit(actor, action, entity, id, before, after)
│     ├─ settings/               # Zod schemas per key + typed getSetting()/setSetting()
│     ├─ rules/                  # PURE functions: pricing, tax, delivery, cod, coupon, subscription, claims — unit tested
│     ├─ services/               # catalog, cart, checkout, order, payment, shipping, invoice, coupon, subscription,
│     │                          #   review, cms, enquiry, user, settings, messaging-queue — Zod-validated inputs
│     ├─ providers/              # interfaces + impls: otp/, payment/, shipping/, messaging/, email/, storage/
│     └─ jobs/                   # job table handlers (whatsapp sends, abandoned cart, subscriptions, review requests)
├─ tests/  unit/  services/  e2e/
├─ Dockerfile  docker-compose.yml  Caddyfile  lighthouserc.json  .env.example
```

**Hard rule** (enforced by an ESLint `no-restricted-imports` rule): only `src/server/services/**`, `src/server/auth/**`, `src/server/jobs/**` and `prisma/seed.ts` may import `@/server/db`. Pages, actions and route handlers call services.

---

## 4. Data model (Prisma)

Everything from spec section 6 is included. Additions and decisions are marked **(+)**.

**Identity**
- `User` (id, phone unique E.164, name?, email?, role `CUSTOMER|STAFF|ADMIN`, deletedAt?, createdAt)
- **(+)** `Session` (id = token hash, userId, expiresAt, userAgent?, ip?)
- `OtpRequest` (phone, codeHash, expiresAt, attempts, consumedAt?, ip, createdAt). Rate-limited to 5 per phone per hour, max 5 verify attempts.
- `Address` (userId, name, phone, line1, line2?, landmark?, pincode, city, state, stateCode, isDefault)
- **(+)** `Pincode` (pincode, city, state, stateCode). Seeded from a public India pincode dataset for offline autofill; Shiprocket serviceability is checked separately.
- **(+)** `AccountDeletionRequest` (userId, reason?, status, requestedAt, processedAt?) for DPDP.
- **(+)** `RateLimitHit` (key, windowStart, count). A Postgres-backed limiter, so no Redis is needed for Phase 1.

**Catalogue**
- `Category` (slug, name_en, name_hi, sortOrder, tint)
- `Product`: spec fields plus **(+)** `netQuantityText`, `manufacturerText` (manufacturer/packer/marketer name and address), `customerCareText?`, `categoryId`, `status DRAFT|ACTIVE|COMING_SOON`, `faqs Json`, `sortOrder`, `deletedAt`. Bilingual text fields are columns `*_en`/`*_hi` (only a handful of fields need it, and this is simpler for admin forms than a translation table).
- `Variant` (productId, sku unique, label, weightGrams, mrpPaise, pricePaise, stock, isActive, deletedAt)
- `ProductImage` (productId, url, alt_en, alt_hi, kind `FRONT|BACK_LABEL|TEXTURE|IN_USE|IN_HAND`, sortOrder)
- `Combo` (slug, name_en/hi, description, pricePaise, compareAtPaise, badge?, isGiftBox, **(+)** `freeDelivery bool`, imageUrl, isActive, deletedAt) + `ComboItem` (comboId, variantId, qty) + **(+)** `extraItemsText` (for "recipe card")
- **(+)** `FrequentlyBoughtTogether` (productId, relatedProductId, sortOrder)

**Cart and orders**
- `Cart` (id, userId?, guestToken?, couponCode?, updatedAt, **(+)** `abandonedNotifiedAt1h/24h`), `CartItem` (cartId, variantId? XOR comboId?, qty, **(+)** `isSubscription`, `intervalDays?`)
- `Order`: spec fields plus **(+)** `userId?`, `guestPhone`, `email?`, `deliveryType LOCAL|COURIER`, `placeOfSupplyStateCode`, `isInterState`, `cgst/sgst/igst` totals, `couponId?`, `subscriptionId?`, `idempotencyKey unique`, `whatsappOptIn`, `codConfirmedAt?`. Order number `VN-<year>-<6-digit>` from a Postgres sequence (no gaps across races).
- `OrderItem` (snapshot of name_en, name_hi, sku, hsn, gstRate, unitPricePaise, qty, taxablePaise, taxPaise, **(+)** `comboId?` and `comboGroup` so combo lines are invoiced per component, with tax split by component price share)
- **(+)** `OrderStatusEvent` (orderId, from, to, actorId?, note, at): a customer-visible timeline, separate from AuditLog.
- `Payment` (orderId, provider, method, razorpayOrderId, razorpayPaymentId?, signature?, amountPaise, status, rawEvents Json[])
- **(+)** `WebhookEvent` (provider, eventId unique, receivedAt, processedAt?, payload) for idempotency across all webhooks.
- `Shipment` (orderId, provider, providerOrderId, shipmentId, awb, courier, status, trackingUrl, events Json)
- `Invoice` (orderId, number from a separate FY-based series `VN/2026-27/00001`, pdfUrl, issuedAt)
- `Coupon` (code unique, type `FLAT|PERCENT`, value, maxDiscountPaise?, minOrderPaise, startsAt, endsAt, usageLimit, perUserLimit, isActive, deletedAt) + **(+)** `CouponRedemption` (couponId, orderId, userId?, phone)
- `Subscription` (userId, variantId, qty, intervalDays 30|45|60, nextRunAt, status `ACTIVE|PAUSED|CANCELLED`, addressId, paymentMode). See Questions about how subscription orders are paid.

**Content, growth, ops**
- `Review` (productId, userId, orderId?, rating, text, photoUrl?, status), restricted to verified buyers
- `Recipe` (slug, title_en/hi, body, ingredients Json, steps Json, prepMinutes, imageUrl, deletedAt) + `RecipeProduct`
- `Banner` (placement, title_en/hi, subtitle, ctaLabel, ctaHref, imageUrl, startsAt?, endsAt?, sortOrder, deletedAt), `HomeSection` (key, type, title_en/hi, config Json, sortOrder, isVisible)
- `Page` (slug, title_en/hi, body_en/hi as Markdown, updatedAt)
- `BulkEnquiry` (name, phone, business, city, products, qty, message, status, createdAt)
- `WhatsAppOptIn` (phone, userId?, consentedAt, source, revokedAt?)
- **(+)** `Job` (type, payload, runAt, attempts, maxAttempts, lastError, status, lockedAt): a queue for WhatsApp, email, abandoned cart and subscription runs, polled by `scripts/cron-worker.ts` with `FOR UPDATE SKIP LOCKED`.
- **(+)** `Referral` (referrerUserId, code, refereePhone, orderId?, status). Data only; `features.referral` is set to false.
- `Setting` (key, value Json, updatedAt, updatedBy). Keys: `store`, `delivery`, `cod`, `tax`, `subscription`, `offerStrip`, `features`, `analytics`, `contact`. Each is validated by its own Zod schema on read and write.
- `AuditLog` (actorId?, actorType `USER|SYSTEM|WEBHOOK`, action, entity, entityId, before Json?, after Json?, at)

Soft delete (`deletedAt`) on Product, Variant, Combo, Coupon, Recipe, Banner, applied as a default filter in the service layer.

---

## 5. Business-rule engine (`src/server/rules`, pure and unit tested)

Order of computation for a cart:

1. Line prices: variant price (or combo price). Subscription lines get 5% off (`subscription.discountPercent`), rounded half-up to the paise.
2. Subtotal, then coupon discount (FLAT or PERCENT, with cap; minOrder checked on the pre-discount subtotal), giving the discounted subtotal.
3. Delivery fee is decided on the **discounted subtotal**:
   - LOCAL (pincode in `delivery.localPincodes` — Udaipur — or starting with a `delivery.localPincodePrefixes` entry — Ahmedabad 380/382): ₹30, free when the discounted subtotal is **above** ₹599 (strictly `>`). Owner change 2026-12-09 (was Udaipur only, above ₹299).
   - COURIER: ₹59 when below ₹999, free at **₹999 and above** (`>=`). Owner change 2026-12-09 (was ₹699).
   - Any combo with `freeDelivery` (Family Pack) makes delivery free.
4. COD: ₹49 fee. Allowed only when the shipping provider says the pincode supports COD **and** the grand total (including the COD fee) is ≤ `cod.maxOrderPaise` (₹3,000). Local orders: COD is allowed without a Shiprocket check (see Questions).
5. Tax: per line, `taxable = round(price × 100 / (100 + rate))`, `tax = price − taxable`. The coupon discount is apportioned across lines pro-rata before tax, so the invoice taxable values stay correct. Delivery/COD fees use `tax.shippingGstRate` (default 5%, flagged for the CA, see Questions). Intra-state (place of supply `08`) is split into CGST+SGST (odd paise go to CGST); otherwise IGST.
6. Grand total = discounted subtotal + delivery + COD fee. Tax is already included and only shown as a breakup.

Tests cover every threshold edge (₹598.99/599/599.01, ₹998.99/999), coupon caps, mixed GST rates (0% salt + 5% sugars) in one cart, combo apportioning, intra vs inter-state, and COD limit boundaries.

**Claims guard:** `rules/claims.ts` has the banned-word list (`organic`, `cures`, `diabetic-friendly`, `sugar-free`, `weight loss`, `chemical-free`, plus Hindi equivalents such as `जैविक`). A Vitest test scans `messages/*.json`, `prisma/seed-data/**`, and the source of `Page`/`Recipe` seeds. The product/recipe/page services also reject these words on save, so admin edits are guarded too.

**Publish validation:** `productService.publish()` fails unless the product has a FRONT image, a BACK_LABEL image, ingredients, net quantity, at least one active variant with MRP, best-before, storage, manufacturer text, country of origin, and customer-care details (taken from Setting `contact` when the product field is empty).

---

## 6. Milestones

Each milestone ends with: `pnpm lint && pnpm typecheck && pnpm test`, then a short summary plus "how to test locally". **I stop after each milestone and wait for your go-ahead.**

| # | Milestone | Key deliverables |
|---|---|---|
| M1 | Foundation | pnpm + Next 16 scaffold, TS strict, ESLint (with the db-import rule), Tailwind v4 tokens, Poppins + Mukta via `next/font`, next-intl EN/HI, layout shell (offer strip, header, footer, bottom nav, WhatsApp FAB), portable Postgres + `db.ps1`, full Prisma schema + first migration, seed (catalogue, combos, categories, settings, policies as placeholders, sample recipes), asset pipeline script, OTP auth (console provider) + sessions + `requireRole()`, service-layer skeleton, `audit()`, typed settings, `/admin` placeholder, `CLAUDE.md`, `.env.example`, Vitest setup with pricing/tax rules tests |
| M2 | Storefront | Home (DB-driven banners and sections), shop + category (filter/sort), product page (gallery, size buttons, metrology block, pincode check via the mock shipping provider, subscribe toggle, FBT, reviews, FAQ, sticky bar), combos, recipes, story/quality/contact/FAQ/bulk-orders/policies, search (Postgres `ILIKE` + trigram on name_en/hi), metadata, hreflang, sitemap, robots, JSON-LD |
| M3 | Cart and checkout | Cart service (guest cookie, merge on login), free-delivery progress bar, upsell, coupons, one-page checkout, pincode autofill, delivery option, Razorpay (mock → test mode) + signature verify + webhooks, COD flow, idempotent order creation, stock reservation, confirmation page, invoice PDF (intra and inter state) via the storage module |
| M4 | Post-purchase | Shipping provider (Shiprocket staging impl + mock), create shipment on CONFIRMED, tracking webhook, track page (order no + phone, POST form, no PII in URL), account: orders, reorder, addresses, invoices, subscriptions (create/pause/skip/cancel + scheduled order job), reviews (verified buyers, PENDING moderation), delete-account request |
| M5 | Messaging and growth | Job queue + cron worker, WhatsApp templates (order placed, COD confirm Yes/No with inbound webhook, shipped, delivered, review request +7d, abandoned cart 1h/24h, reorder +25d), opt-in enforcement, email provider, bulk enquiry alerts, consent banner + GA4/Meta Pixel/Clarity loaded after consent, Meta CAPI purchase event, Google and Meta feeds |
| M6 | Hardening | Playwright: UPI checkout, COD checkout, OTP login, reorder; axe accessibility pass; Lighthouse CI budgets; CSP/HSTS headers; rate-limit review; Dockerfile + compose + Caddy + `DEPLOY.md` (including Postgres backups); `docs/ADMIN-PHASE-2.md` |

---

## 7. Flags (things I noticed that you should know)

1. **`assets-input/` does not exist yet.** There is no logo and no pack photos in the repo. Until you add them I'll use neutral SVG placeholders (packaging-style arch plus product name), and `process-assets.ts` will produce the real images once the files are there.
2. **Desi Khand pack photo misprint ("Desi Khara")**, as the spec notes. It will be used as a placeholder and listed in `docs/COMPLIANCE.md` as must-replace before launch.
3. **Combo arithmetic checks out.** Every "compare at" price equals the sum of the component *website* prices (not MRP): Family Pack 169+185+185+175+119 = 833, Healthy Kitchen 185+175+119 = 479, Chai Swap 185+95 = 280, Uttarayan 169×2 = 338. I'll label it "Bought separately ₹…" rather than as an MRP strike-through, because a struck-out figure suggests MRP.
4. **Order number year.** The spec example is `VN-2027-000123`. I'll use the current calendar year (orders now would be `VN-2026-…`) and a counter that never resets. Say so if you want it to reset yearly.
5. **Git.** `Projects/Varidhi` currently sits inside a parent git repo rooted at `D:\Softwares` (with everything untracked). I won't run `git init` or commit unless you ask. See Questions.
6. **Mustard oil** is seeded as `COMING_SOON` with no purchasable variant.
7. **"No percentage discount for prepaid"** is respected; there is no prepaid incentive anywhere.
8. **Fonts:** Poppins lacks Devanagari, so Hindi headings fall back to Mukta 700 (`font-family: Poppins, Mukta`). The PDF invoice embeds Mukta so Hindi product names render.

---

## 8. Questions

Placeholders will be used for all of these; none of them blocks M1.

1. **Customer care** phone and email, and the **grievance officer** name, designation and contact (needed for footer, product pages, invoice and grievance page).
2. **Full Udaipur local-delivery pincode list** (seeding 313001–313004 for now). Should local orders allow COD without a courier check? (I assume **yes**, since you deliver them yourselves.)
3. **Mustard oil** price, MRP, pack size and bottle type.
4. **Swap ratios, founder story, recipe photos**: placeholder copy for now (claims-safe).
5. **Domain**: varidhinaturals.com / .in / varidhi.in? Used for canonical URLs, sitemap and feeds (env `NEXT_PUBLIC_SITE_URL`).
6. **Is "Desi Gud" the same product as the Jaggery Cubes pack?** I'm modelling it as one product "Desi Gud (Jaggery Cubes)" with 500 g and 1 kg variants.
7. **Delivery/COD fee GST**: I'm defaulting to 5% (following the principal supply of mostly 5% goods). This needs the CA's confirmation, especially for salt-only (0%) orders.
8. **Subscription payments**: Razorpay recurring for UPI needs e-mandate/Subscriptions API approval on the account. For Phase 1 I propose that each scheduled subscription order is created as **COD or a pay-by-link** (a WhatsApp/SMS Razorpay payment link), with the 5% discount applied. OK?
9. **Invoice number series**: is `VN/2026-27/00001` (resets each financial year) acceptable to your CA?
10. **Stock**: should out-of-stock variants be hidden or shown as "Out of stock"? (I assume shown, with the Add button disabled.) Should stock be reserved at PENDING_PAYMENT, with a 30-minute release? (I assume yes.)
11. **Returns policy**: food items are usually non-returnable except damaged or wrong items reported within 48 h with photos. Shall I draft the placeholder policy text that way?
12. **Git**: create a separate repo inside `Projects/Varidhi`, or leave it untracked like AttendanceApp?
13. **Hosting**: VPS + Docker Compose, or Vercel + managed Postgres? Both are supported. This affects the cron worker (a long-running container on a VPS vs Vercel Cron hitting `/api/cron`). I'll build the worker so it runs either way.
14. **Razorpay test keys and MSG91/WhatsApp BSP choice**: needed from M3/M5. Until then mocks are used.
15. **Payment window and cron frequency**: unpaid prepaid orders hold stock for 30 minutes (Setting `checkout.pendingPaymentMinutes`). Releasing them needs `/api/cron/release-pending` to run every ~10–15 minutes, which is another reason Vercel Hobby's once-a-day cron is not enough (see §0 Hosting). Decide Vercel Pro vs an external pinger before launch.
16. **Shiprocket account**: to switch from the mock, I need SHIPROCKET_EMAIL/PASSWORD (an API user), the pickup location name as set in Shiprocket, and a webhook token; then your OK to make test calls (Shiprocket has no sandbox, so bookings are real). Also confirm the default parcel (25×20×10 cm + 150 g packaging; Setting `shipping.parcel`).
17. **Prepaid auto-confirm**: paid orders currently go straight to CONFIRMED and are booked with the courier automatically. Turn either off (Settings `shipping.autoConfirmPrepaid` / `autoCreateShipment`) if you want to check stock or pack first.
18. **WhatsApp BSP**: Interakt, WATI or AiSensy? I need the account (API key + webhook secret) and the WhatsApp Business number, then submit the 9 templates in `docs/WHATSAPP-TEMPLATES.md` (EN + HI). Until approved, nothing is sent.
19. **Owner alert email** (`OWNER_ALERT_EMAIL`) and an email sender (Resend account + verified domain for `EMAIL_FROM`). Without them, new-order and bulk-enquiry alerts only appear in the server log.
20. **Cron on Vercel**: Hobby crons run once a day, which is too slow for COD confirmations, unpaid-order expiry and reminders. Options: Vercel Pro (cron every 5 min), or a free external pinger (e.g. cron-job.org) calling `/api/cron/jobs` with the `CRON_SECRET`. Which do you prefer?
21. **Feed images**: Google and Meta reject SVG images. The feeds will be accepted once real product photos (JPG/PNG/WebP) replace the placeholders.
22. **Performance targets**: lab LCP under Lighthouse's slow-4G profile is 3.4–5.0 s (target 2.5 s). Getting there needs structural work (e.g. removing client-side next-intl, fewer client components on product pages). Accept for launch and judge by field data, or schedule that work?
23. **Ahmedabad local delivery** (added 2026-12-09): every pincode starting 380 or 382 now counts as local (₹30, free above ₹599), the same as Udaipur. 382 also covers Gandhinagar and surrounding towns, so please give the exact Ahmedabad pincodes your team can reach (Setting `delivery.localPincodePrefixes` / `localPincodes`). Will Ahmedabad orders be packed and delivered from the Ahmedabad office (G-405, Swaminarayan Castle-1, Nirnay Nagar 382481)? If yes, should it also be a Shiprocket pickup location?
24. **WhatsApp ordering, offline payment** (owner, 2026-12-09): online checkout is switched off (`features.onlineCheckout = false`). The cart sends the order to WhatsApp 9054305377 and payment is settled offline. Orders taken this way are not recorded on the site (no order number, GST invoice, stock reservation or order emails/WhatsApp updates). Please confirm: (a) which offline payment methods to list (currently "cash, UPI or bank transfer"); (b) whether the GST invoice will come from your accounting software; (c) whether the "COD in Udaipur & Ahmedabad" trust badge on the home page should change. When you want online orders back, switch the setting on; the Razorpay keys are still needed then.
25. **Prices (owner, 2026-12-22):** MRP = the printed pack MRP from the supplier invoice (Desi Gud cubes 1 kg ₹150, Premium Brown Sugar ₹150, Desi Khand ₹150, Jaggery Powder ₹130, Pink Salt ₹95). Launch offer: ₹110 / ₹110 / ₹110 / ₹95 / ₹70. Desi Gud 500 g dropped (only 1 kg); the Chai Swap Kit now uses Gud 1 kg. Combos carry no extra discount (price = sum of launch prices: Family ₹495, Healthy Kitchen ₹275, Chai ₹205, Uttarayan ₹220), so the "Best value" badge is off. Open: the Desi Gud photo shows the 500 g pack; a 1 kg pack photo is needed. Oil prices still to come.
