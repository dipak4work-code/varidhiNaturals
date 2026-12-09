# Admin panel (Phase 2): services and APIs

For the developer building `/admin`. Phase 1 put every business rule in `src/server/services/*`, so the admin panel is
mostly screens plus Server Actions that call these services. Until it exists, the owner edits data with
`pnpm db:studio` (Prisma Studio), which bypasses validation and the audit log, so use it carefully.

## Ground rules (already enforced, keep them)

- **Admin pages never import Prisma.** ESLint blocks `@/server/db` outside `src/server/{services,auth,jobs}` and a few
  infrastructure files. New admin logic goes into services.
- **Gate twice.** Pages call `requireRole('STAFF' | 'ADMIN')` (`src/server/auth`). Every mutating service calls
  `assertRole(actor, ...)` itself, so a forgotten page check cannot leak access. `STAFF` < `ADMIN`.
- **Pass the actor.** `getActor()` (`src/server/auth`) returns the signed-in actor; pass it to every mutating service.
- **Audit in the same transaction.** `audit(actor, action, entity, id, { before, after }, tx)` (`src/server/audit.ts`).
  An "Activity" screen can read `AuditLog` (actorType, actorId, action, entity, entityId, diff, ip, createdAt).
- **Validate with Zod inside the service.** Services take `raw: unknown` and parse it, and they throw `DomainError(code, details)`
  for business errors, `ForbiddenError`, and `NotFoundError`. Server Actions turn these into `ActionResult` with
  `toFailure(e, tag)` (`src/server/action-result.ts`). Error codes are next-intl keys under `errors`.
- **Order status changes only through `transitionOrder` / `applyTransition`** (side effects: invoice on PLACED, stock
  release on CANCELLED, jobs). Never update `Order.status` directly.
- **Settings only through `updateSetting(actor, key, value)`** (ADMIN, validated by `src/server/settings/schemas.ts`).
- **Soft delete** (`deletedAt`) for Product, Variant, Combo, Coupon, Recipe, Banner.
- **Banned claims** (`src/server/rules/claims.ts`) must be checked on every text field an admin can save, in EN and HI.
- **Admin is English-only.** It lives at `/admin` (outside `[locale]`, skipped by the i18n proxy) and is `noindex`.
- Mutating route handlers must check `Origin`; Server Actions get Next's built-in Origin check.

## What exists today

| Area | Service function | Role | Notes |
|---|---|---|---|
| Orders | `transitionOrder(actor, { orderId, to, note?, overrideCodConfirmation? })` | STAFF | Enforces `rules/order-status.ts`. Override of COD confirmation needs a note. |
| Orders | `applyTransition(tx, actor, orderId, to, opts)` | internal | Compare-and-set on status; all side effects. |
| Orders | `cancelExpiredPendingOrders(actor)` | ADMIN/SYSTEM | Run by cron; a "release now" button can call it. |
| Orders | `getOrderForCustomer(access, number)` | n/a | Customer view. The admin needs its own list/detail queries (see "To build"). |
| Shipping | `createShipmentForOrder(actor, orderId)` | STAFF | Idempotent; books the courier (or a local shipment). "Retry booking" button. |
| Shipping | `trackOrder({ number, phone })` | public | Timeline + tracking. |
| Invoices | `buildInvoiceData(orderId)`, `getInvoicePdf(access, number)` | n/a | `canViewOrder` lets STAFF read any order, so admin download is `getInvoicePdf({ actor }, number)`. |
| Payments | `markPaid(...)`, `handleRazorpayWebhook(...)` | internal | Single success path. Refunds are not built. |
| Catalogue | `publishProduct(actor, { productId })` | STAFF | Runs `rules/publish.ts` (FRONT + BACK_LABEL images, label fields). |
| Catalogue | `softDeleteProduct(actor, { productId })` | ADMIN | |
| Reviews | `listPendingReviews(actor)`, `moderateReview(actor, { reviewId, decision })` | STAFF | Approve refuses banned claims. |
| Users | `setUserRole(actor, { userId, role })` | ADMIN | Revokes the target's sessions. |
| Settings | `getSetting(key)`, `getSettings(...keys)`, `updateSetting(actor, key, value)` | ADMIN to write | Keys: store, contact, delivery, cod, tax, subscription, offerStrip, features, referral, checkout, shipping. |
| Messaging | `sendWhatsApp`, `sendEmail`, `sendOwnerAlert`, `setWhatsAppOptIn` | internal | For a "resend message" button, delete the MessageLog row or pass `once: false`. |
| Jobs | `enqueueJob(type, payload, { dedupeKey, runAt }, tx)`; runner `runDueJobs` | internal | A "Jobs" screen can list `Job` rows (status, attempts, lastError, runAt) and requeue FAILED ones. |
| Enquiries | `createBulkEnquiry` | public | The admin needs list + status update (see below). |

## Screens and what they call

| Screen | Role | Reads | Writes |
|---|---|---|---|
| Dashboard | STAFF | Today's orders by status, COD awaiting confirmation, failed jobs, pending reviews, low stock | none |
| Orders list | STAFF | **new** `listOrdersForStaff({ status?, q?, from?, to?, paymentMethod?, cursor })` | none |
| Order detail | STAFF | **new** `getOrderForStaff(id)` (items, address snapshot, payments, shipments, status events, messages, audit) | `transitionOrder`, `createShipmentForOrder`, **new** `addOrderNote`, invoice download |
| COD queue | STAFF | PLACED + COD + `codConfirmedAt` null | `transitionOrder(to: CONFIRMED, overrideCodConfirmation, note: "called customer")` or CANCELLED |
| Products | STAFF / ADMIN | **new** `listProductsForAdmin` (incl. DRAFT, deleted) | **new** `saveProduct`, `saveVariant`, `setStock`, `uploadProductImage`; `publishProduct`; `softDeleteProduct` |
| Combos | ADMIN | Combo + items | **new** `saveCombo` (keep `compareAtPaise` = sum of component prices) |
| Coupons | ADMIN | Coupon + redemption counts | **new** `saveCoupon`, `deactivateCoupon` (rules in `rules/coupon.ts`) |
| Reviews | STAFF | `listPendingReviews` | `moderateReview` |
| Content | ADMIN | Banner, HomeSection, Page, Recipe | **new** `saveBanner`, `saveHomeSection`, `savePage` (Markdown via `lib/markdown.ts`), `saveRecipe` |
| Bulk enquiries | STAFF | **new** `listEnquiries` | **new** `setEnquiryStatus` |
| Deletion requests | ADMIN | **new** `listDeletionRequests` | **new** `processDeletionRequest` (anonymise the user, keep orders/invoices for GST record-keeping) |
| Customers | STAFF | **new** `searchCustomers(phone/name)` with orders | `setUserRole` (ADMIN) |
| Settings | ADMIN | `getSettings` | `updateSetting` (form per key from the Zod schema) |
| Jobs / messages | ADMIN | Job, MessageLog, WebhookEvent | **new** `requeueJob` |
| Activity | ADMIN | AuditLog | none |

## To build in Phase 2 (not in Phase 1)

1. **Staff order queries**: list with filters and cursor pagination, and a detail view. Customer queries scope by user or
   access cookie, so don't reuse them.
2. **Catalogue CRUD**: product, variant, stock, images, combos, categories, frequently-bought-together. Image upload goes
   through `getStorage()` (R2 in production), and `scripts/process-assets.ts` shows the resize widths (400/800/1200).
3. **Coupons, banners, home sections, pages, recipes CRUD.**
4. **Refunds**: Razorpay refund API, `Payment.status = REFUNDED`, transition to REFUNDED, and a credit note.
   A credit-note numbering series is still open with the CA (docs/COMPLIANCE.md 13).
5. **RTO handling**: on RTO, decide whether stock returns automatically (it does not today).
6. **Account deletion processing** (the request is stored in `AccountDeletionRequest`).
7. **Subscriptions scheduler**: modelled, but `features.subscriptions = false` and the scheduled-order job does not exist.
8. **Exports**: orders CSV for the accountant (GSTR-1: invoice no., date, GSTIN/state, HSN, taxable value, CGST/SGST/IGST).
9. **Staff 2FA**: phone OTP is the only factor today. Consider shorter sessions for STAFF/ADMIN.

## Data model quick reference

Money is integer paise and GST-inclusive. Bilingual text uses `xxxEn`/`xxxHi`. Main tables: `User`, `Session`,
`Address`, `Category`, `Product`, `Variant`, `ProductImage`, `Combo`, `ComboItem`, `Cart`, `CartItem`, `Order`
(+ `OrderItem`, `OrderStatusEvent`, `Payment`, `Shipment`, `Invoice`, `MessageLog`), `Coupon` (+ `CouponRedemption`),
`Review`, `Recipe`, `Banner`, `HomeSection`, `Page`, `BulkEnquiry`, `WhatsAppOptIn`, `Subscription`, `Referral`, `Job`,
`WebhookEvent`, `Setting`, `AuditLog`, `Counter`, `RateLimitHit`. Schema: `prisma/schema.prisma`; plan: `docs/PLAN.md` §4.
