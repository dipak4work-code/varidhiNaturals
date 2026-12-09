# Build prompt: Varidhi Naturals D2C website (Phase 1, admin-ready)

> Paste everything below into Claude Code at the root of an empty repository.
> Put the logo and the five pack photos in `./assets-input/` before you start.

---

## 1. Your role and how to work

You are a senior full-stack engineer building a production D2C e-commerce website for **Varidhi Naturals**, a family-run natural food brand from Udaipur, Rajasthan. The legal seller is **Ankita Enterprises**.

Work in this order and do not skip steps:

1. Read this whole prompt. Then write `docs/PLAN.md` with your milestones, folder structure, data model and open questions. **Stop and wait for my approval** before writing app code.
2. Build milestone by milestone (section 12). After each milestone, run lint, type-check and tests, then show me a short summary and how to test it locally.
3. Create a `CLAUDE.md` in the repo with the stack, commands, conventions and business rules from this prompt, so later sessions (including the Phase 2 admin panel) follow the same rules.
4. Never hard-code secrets. Use `.env.local` and keep an up-to-date `.env.example`. Never commit `.env*` files other than the example.
5. Use test/sandbox keys only (Razorpay test mode, Shiprocket staging if available). Ask me before calling any paid or live API.
6. If something in this prompt is unclear or conflicts, list it in `docs/PLAN.md` under "Questions" instead of guessing silently.

---

## 2. Phase plan (design Phase 1 so Phase 2 slots in without rewrites)

**Phase 1 (this build): customer storefront + checkout + order backend.**
Everything a customer sees and does, plus all the data, services and APIs the admin panel will later use. Prices, banners, offer strip, delivery rules and policy pages must be **stored in the database, not in code**, so the admin panel can edit them later. Until the admin panel exists, they are edited via the seed script and Prisma Studio.

**Phase 2 (next build, do NOT build now, but prepare for it):** an admin panel at `/admin` for the owner and staff:
- Dashboard (orders today, revenue, AOV, prepaid vs COD share, repeat customers)
- Products, variants, stock, prices, images
- Combos and coupons
- Orders: status changes, invoice re-download, create Shiprocket shipment, cancel/refund
- Customers, subscriptions, reviews moderation
- CMS: banners, offer strip, home sections, recipes, policy pages
- Settings: delivery fees and thresholds, COD fee, local delivery pincodes, store details
- Bulk enquiries inbox
- Staff users with roles, and an audit log of every admin change

**What Phase 1 must include to be admin-ready:**
- A `role` on users (`CUSTOMER`, `STAFF`, `ADMIN`) and a `requireRole()` server helper, already used by a placeholder `/admin` route that shows "Admin panel coming in Phase 2" to admins and 404 to others.
- All business logic in a **service layer** (`src/server/services/*`) with Zod-validated inputs. Pages and API routes call services; they never talk to Prisma directly. The admin panel will reuse the same services.
- An `AuditLog` table and an `audit()` helper called by every service function that changes data.
- A `Setting` key-value table (typed via Zod) for all configurable numbers and texts.
- Soft delete (`deletedAt`) on Product, Variant, Combo, Coupon, Recipe, Banner.
- Image handling through one `storage` module (local disk in dev, S3-compatible bucket such as Cloudflare R2 in prod), so admin uploads work later.

---

## 3. Tech stack

- **Next.js 15+ (App Router) with TypeScript, strict mode**, server components by default
- **PostgreSQL** with **Prisma** ORM and migrations
- **Tailwind CSS** with design tokens from section 4; a small in-repo component library (`src/components/ui`)
- **Auth:** phone number + OTP login (MSG91 or similar via an `otp` provider interface), plus guest checkout. Sessions with secure httpOnly cookies (Auth.js or Lucia-style, your choice; justify in PLAN.md)
- **Payments:** Razorpay (UPI intent on mobile, cards, netbanking) with server-side signature verification and webhooks
- **Shipping:** Shiprocket API (pincode serviceability, rate, create order/shipment, tracking webhook) behind a `shipping` provider interface
- **WhatsApp:** WhatsApp Business Platform via a BSP (Interakt, WATI or AiSensy) behind a `messaging` provider interface; ship with a console/mock provider for dev
- **Email:** transactional email provider (Resend or SES) behind an interface
- **i18n:** English default plus Hindi (`/hi/...`) using next-intl; all UI strings in message files
- **Testing:** Vitest for services and pricing logic, Playwright for the main flows
- **Hosting target:** a Linux VPS with Docker Compose (app + Postgres + Caddy/Nginx), or Vercel + managed Postgres. Provide a `Dockerfile` and `docker-compose.yml` either way.

---

## 4. Brand and design system

Match the approved UI mockup (home desktop, home mobile, product page mobile). Design mobile-first; most customers use mid-range Android phones on 4G.

**Colours (tokens):**

| Token | Hex | Use |
|---|---|---|
| `leaf-900` | #1F4D0B | Headings, primary buttons, offer strip |
| `leaf-950` | #16380A | Footer background |
| `lime-500` | #B9DA03 | Left half of arch, highlight chips |
| `saffron-500` | #FB7D02 | Right half of arch, "Add to cart" buttons (text #2A1405, never white) |
| `earth-600` | #895B38 | Eyebrow labels, secondary accents |
| `cream-100` | #F7EFE8 | Page background |
| `paper` | #FFFDF9 | Header, cards on cream |
| `ink` | #2B2416 | Body text |
| `ink-muted` | #6B5A45 | Secondary text (must pass 4.5:1 on cream) |
| `salt-pink` | #FBD6E6 | Pink Salt category tint only |

**Type:** Poppins (600/700) for headings, Mukta (400–700) for body; Mukta covers Hindi. Body 16 px minimum, 17–20 px for lead text.

**Signature motif:** the lime/orange split arch from the packaging (left half lime, right half saffron, rounded top), framing the hero product and category tiles. Use at most once per screen.

**Components:** pill buttons (min 44 px tall), product card (image, discount chip, name, Hindi name, size, price, struck MRP, "₹ per 100 g · incl. GST", Add button), combo card, trust row, swap-guide card, recipe card, sticky mobile add-to-cart bar, floating WhatsApp button, bottom navigation on mobile.

**Rules:** no emoji, no gradient washes, inline SVG icons only. WCAG AA contrast. Images as WebP/AVIF via `next/image`.

**Assets:** process `./assets-input/` into `public/images/` (logo with transparent background; pack shots resized to 400/800/1200 widths). The Desi Khand pack photo still shows an old misprint ("Desi Khara"); use it as a placeholder and flag it in PLAN.md.

---

## 5. Pages and features (Phase 1)

**Global:** offer strip (from DB), header (logo, nav, search, EN/हिं switch, account, cart count), footer (seller details, policies, payment methods), floating WhatsApp button, mobile bottom nav.

1. **Home:** hero (headline "Swap white sugar. Keep the taste.", Shop now, Order on WhatsApp), trust row, shop by category, product grid, swap guide, combos, founder story, reviews, recipes, WhatsApp band. Hero and sections are driven by `Banner`/`HomeSection` records.
2. **Shop and category pages:** filter by category and pack size, sort by price; price per 100 g on every card.
3. **Product page:** gallery (front, back label, texture, in use, in hand), size selector as buttons, price/MRP/saving, pincode delivery check, subscribe-and-save toggle, how to use, product details block with all legal metrology fields (section 8), frequently bought together, reviews, FAQs, sticky add-to-cart bar.
4. **Combos and gifts:** combo listing and detail; gift message field at checkout for gift boxes.
5. **Cart:** line items, qty, free-delivery progress bar ("Add ₹80 more for free delivery"), upsell, coupon field.
6. **Checkout (one page):** phone + OTP or guest, address with pincode autofill of city/state, delivery option (local Udaipur vs courier), payment (UPI first, then cards/netbanking, then COD with fee shown), WhatsApp opt-in checkbox (unticked by default), order summary with GST breakup.
7. **Order confirmation and tracking page** (by order number + phone).
8. **Account:** order history, one-tap reorder, addresses, subscriptions (pause/skip/cancel), invoices download.
9. **Recipes:** list and detail, each linking to products with add-to-cart; Recipe JSON-LD.
10. **Our Story, Quality, Bulk Orders (enquiry form → DB + WhatsApp/email alert to owner), Contact, FAQ.**
11. **Policies (from DB):** Shipping, Returns & Refunds, Privacy, Terms, Grievance Redressal.

---

## 6. Data model (Prisma; extend as needed, explain changes in PLAN.md)

- `User` (phone unique, name, email?, role, createdAt) · `Address` · `OtpRequest` (rate-limited)
- `Category` (slug, name_en, name_hi, sortOrder, tint)
- `Product` (slug, name_en, name_hi, description_en/hi, howToUse, ingredients, storage, bestBeforeText, hsnCode, gstRate, countryOfOrigin, isActive, deletedAt)
- `Variant` (productId, sku, label e.g. "500 g", weightGrams, mrpPaise, pricePaise, stock, isActive)
- `ProductImage` (productId, url, alt, kind: FRONT | BACK_LABEL | TEXTURE | IN_USE | IN_HAND, sortOrder)
- `Combo` + `ComboItem` (variantId, qty), pricePaise, compareAtPaise, badge, isGiftBox
- `Cart`, `CartItem` (variant or combo), guest cart by cookie, merged on login
- `Order` (number like VN-2027-000123, status enum, channel, subtotal, deliveryFee, codFee, discount, taxTotal, grandTotal, paymentMethod, giftMessage?, address snapshot JSON)
- `OrderItem` (snapshot of name, sku, hsn, gstRate, unit price, qty, line tax)
- `Payment` (Razorpay ids, status, raw webhook JSON) · `Shipment` (Shiprocket ids, AWB, courier, status, tracking events)
- `Invoice` (number series, PDF url, issuedAt)
- `Coupon` (code, type FLAT|PERCENT, value, minOrder, startsAt, endsAt, usageLimit, perUserLimit)
- `Subscription` (userId, variantId, intervalDays 30|45|60, nextRunAt, status)
- `Review` (productId, userId, rating, text, photoUrl, status PENDING|APPROVED|REJECTED)
- `Recipe`, `RecipeProduct` · `Banner`, `HomeSection` · `Page` (policies, slug, body_en/hi)
- `BulkEnquiry` · `WhatsAppOptIn` (consent timestamp, source) · `Setting` (key, JSON value) · `AuditLog` (actorId, action, entity, entityId, before, after, at)

Store all money as **integer paise**. Prices are **GST-inclusive** (MRP rule in India).

---

## 7. Business rules (put these in `src/server/rules` with unit tests)

**Seed catalogue (website price, MRP, GST, HSN):**

| SKU | Product | Size | MRP ₹ | Website ₹ | GST | HSN |
|---|---|---|---|---|---|---|
| JP-1KG | Jaggery Powder (गुड़ पाउडर) | 1 kg | 199 | 185 | 5% | 1701 |
| DG-500G | Desi Gud, Jaggery Cubes (देसी गुड़) | 500 g | 99 | 95 | 5% | 1701 |
| DG-1KG | Desi Gud, Jaggery Cubes | 1 kg | 180 | 169 | 5% | 1701 |
| BS-1KG | Premium Brown Sugar (ब्राउन शुगर) | 1 kg | 190 | 175 | 5% | 1701 |
| DK-1KG | Desi Khand (देसी खांड) | 1 kg | 199 | 185 | 5% | 1701 |
| PS-1KG | Himalayan Pink Salt, sendha namak (सेंधा नमक) | 1 kg | 130 | 119 | 0% | 2501 |
| MO-TBD | Kachi Ghani Mustard Oil | TBD | TBD | TBD | 5% | 1514 |

Mustard oil: seed as inactive ("Coming soon") until price and pack size are confirmed. Have the CA confirm HSN codes and GST rates; keep them editable per product.

**Seed combos:**

| Combo | Contents | Price ₹ | Compare at ₹ | Delivery |
|---|---|---|---|---|
| Family Monthly Pack / Festival Gift Box | 1 each of DG-1KG, JP-1KG, DK-1KG, BS-1KG, PS-1KG | 789 | 833 | Free |
| Healthy Kitchen Starter Kit | JP-1KG + BS-1KG + PS-1KG | 449 | 479 | Normal rules |
| Chai Swap Kit | JP-1KG + DG-500G | 269 | 280 | Normal rules |
| Uttarayan Gud Pack | DG-1KG × 2 + recipe card | 329 | 338 | Normal rules |

**Delivery and fees (all from `Setting`, defaults below):**
- Courier: ₹59 delivery if cart subtotal (after discounts) < ₹699; free at ₹699 and above.
- Local Udaipur delivery (pincodes in a configurable list, seed 313001–313004 and ask me for the full list): ₹30, free above ₹299.
- COD fee ₹49; COD allowed only when Shiprocket says the pincode supports COD and order total ≤ a configurable limit (default ₹3,000).
- Prepaid (UPI/card/netbanking) has no fee. No percentage discount for prepaid.
- Subscribe and save: 5% off the variant price, applied on each subscription order.
- Referral ("Give ₹30, get ₹30" on orders ≥ ₹699): model the data now, feature flag OFF in Phase 1.

**Tax and invoice:**
- Prices include GST. Per line: taxable value = price ÷ (1 + rate); tax = price − taxable value. Seller is in Rajasthan (state code 08): intra-state = CGST + SGST split, inter-state = IGST. Delivery and COD fee tax treatment: make the rate a setting and flag it for the CA.
- Generate a PDF tax invoice per order with: seller name, address, GSTIN 08AXRPJ6677Q2Z5, FSSAI Lic. 12222042000293, invoice number series, HSN per line, tax breakup, customer address, and the FSSAI number prominently.

**Seller details (Setting `store`):**
Ankita Enterprises, H.No. 105, Prashantam, Behind Miraj Morning, Adinath Nagar, Sector 14, Udaipur 313001, Rajasthan · GSTIN 08AXRPJ6677Q2Z5 · FSSAI 12222042000293 · Customer care phone/email and Grievance officer: placeholders, ask me.

**Order statuses:** PENDING_PAYMENT → PLACED → CONFIRMED (COD orders need WhatsApp confirmation first) → PACKED → SHIPPED → OUT_FOR_DELIVERY → DELIVERED; plus CANCELLED, RTO, REFUNDED. All transitions through one `orderService.transition()` with audit log.

---

## 8. Compliance (must be built in, not optional)

- **FSSAI licence number** in the footer, on every product page and on every invoice.
- **Product page must show:** front-of-pack photo, back-label photo, ingredients, net quantity, MRP incl. of all taxes, best before, storage, name and address of manufacturer/packer/marketer, country of origin, customer care details. Make these required fields when publishing a product (validation in the product service).
- **Claims:** the word "organic" must not appear anywhere (none of the products are certified). Do not use "cures", "diabetic-friendly", "sugar-free", "weight loss", "chemical-free". Add a test that scans seed data and message files for these words.
- Consumer Protection (E-Commerce) Rules: seller details, grievance officer, return/refund policy, delivery timelines visible.
- DPDP Act: privacy policy, explicit opt-in for WhatsApp/SMS marketing (stored in `WhatsAppOptIn`), cookie notice for analytics, and a "delete my account" request flow.
- Store and send nothing sensitive in URLs.

---

## 9. Integrations (each behind an interface with a mock for dev)

- **Razorpay:** create order server-side, verify signature, handle `payment.captured`, `payment.failed`, `refund.processed` webhooks idempotently.
- **Shiprocket:** serviceability + COD check by pincode, create order on CONFIRMED, store AWB, tracking webhook → status updates.
- **WhatsApp (BSP):** template messages for order placed, COD confirmation (Yes/No reply), shipped with tracking link, delivered, review request (7 days after delivery), abandoned cart (1 h and 24 h), reorder reminder (25 days after delivery). Only to opted-in users. Queue sends via a job table + cron worker so they retry.
- **OTP SMS:** rate limiting (max 5 per phone per hour), 6-digit codes, 5-minute expiry.
- **Analytics:** GA4 e-commerce events, Meta Pixel + Conversions API (server-side purchase event), Microsoft Clarity. Load after consent.
- **Feeds:** Google Merchant Center product feed (`/feeds/google.xml`) and Meta catalogue feed.

---

## 10. SEO and performance

- Server-rendered pages, `generateMetadata` per page in EN and HI, `hreflang`, canonical URLs, XML sitemap, robots.txt.
- JSON-LD: Organization, Product (with Offer and price), BreadcrumbList, Recipe, FAQPage.
- Clean URLs: `/products/jaggery-powder`, `/hi/products/jaggery-powder`, `/combos/family-monthly-pack`, `/recipes/til-gud-chikki`.
- Targets on a mid-range Android over 4G: LCP < 2.5 s, CLS < 0.1, INP < 200 ms; product page JS budget < 170 KB gzipped. Add Lighthouse CI.

---

## 11. Security

- Zod validation on every input, CSRF protection on mutations, rate limits on OTP, login, coupon and enquiry endpoints.
- Webhook signature checks; idempotency keys on payment and order creation.
- Role checks in services, not only in pages. Security headers (CSP, HSTS) and Postgres backups documented.

---

## 12. Milestones (Phase 1)

1. **Foundation:** repo setup, Tailwind tokens, fonts, layout, i18n, Prisma schema + migrations, seed script with the catalogue above, auth (OTP + roles), service layer skeleton, audit log, settings, `/admin` placeholder.
2. **Storefront:** home, shop, category, product, combos, recipes, static/CMS pages, search, SEO basics.
3. **Cart and checkout:** cart rules, delivery/COD/fee engine with tests, coupons, Razorpay, COD flow, order creation, confirmation page, invoice PDF.
4. **Post-purchase:** Shiprocket integration, tracking page, account pages, reorder, subscriptions (create/pause/cancel + scheduled order job), reviews submission (moderated).
5. **Messaging and growth:** WhatsApp templates + job queue, abandoned cart, reorder reminder, analytics, feeds, bulk enquiry alerts.
6. **Hardening:** Playwright tests for browse → cart → UPI checkout, browse → COD checkout, OTP login, reorder; accessibility pass; Lighthouse; Docker deploy docs; `docs/ADMIN-PHASE-2.md` listing the services and APIs the admin panel will call.

**Done means:** all tests pass, no TypeScript errors, seed data loads, a test-mode order can be placed end to end with UPI and with COD, the invoice PDF is correct for an intra-state and an inter-state order, and `docs/ADMIN-PHASE-2.md` is complete.

---

## 13. Open items to ask me about (do not block on these; use placeholders)

- Customer care phone, email and grievance officer name
- Full list of Udaipur local-delivery pincodes
- Mustard oil cost, pack size and bottle type
- Real swap ratios, founder story text, recipe photos
- Domain name (candidates: varidhinaturals.com, varidhinaturals.in, varidhi.in)
- Whether Desi Gud is the same product as the Jaggery Cubes pack
