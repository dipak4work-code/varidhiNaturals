# Compliance checklist (before launch)

Items marked **[OWNER]** need information or a decision from the owner. Items marked **[CA]** need the chartered accountant.

## Built in
- FSSAI licence in the footer (from Setting `store`); product pages (M2) and invoices (M3) follow.
- Seller legal name, address and GSTIN in the footer; grievance officer block in the footer.
- Banned-claims guard (`src/server/rules/claims.ts`): a test scans seed data and message files, and product publishing rejects claims.
- Product publish validation for legal metrology fields (`src/server/rules/publish.ts`).
- OTP codes and session tokens are stored only as hashes; no personal data in URLs (the login `next` param is a path only).

## Open: must fix before launch
1. **[OWNER] Real photos:** front photos of all 6 products are in (2026-12-09); back labels, combos and recipes are still SVG placeholders. A **back-label photo is legally required** on every product page.
2. **[OWNER] Desi Khand pack photo misprint:** it reads "Desi Khara". Use it as a placeholder only and reshoot it with the corrected pack.
3. **[OWNER] Verify per-product label data** in `prisma/seed-data/catalog.ts` against each physical back label: best before, storage, ingredients, net quantity. The seed values are reasonable drafts, not copied from labels.
4. **[OWNER] Manufacturer/packer text:** the seed says "Packed & marketed by Ankita Enterprises …". If a third party manufactures the products, their name and address must be added.
5. **[OWNER] Customer care phone/email and grievance officer** (name, designation, phone, email) are placeholders in Setting `contact`. Set `isPlaceholder: false` once they are filled in.
6. **[OWNER] Policy pages** (`shipping`, `returns`, `privacy`, `terms`, `grievance`, `our-story`, `quality`, `faq`) are drafts marked "Draft for review".
7. **[CA] HSN codes and GST rates** per product (1701 @5% for sugars/jaggery, 2501 @0% for salt, 1514 @5% for mustard oil).
8. **[CA] GST on delivery and COD fees:** defaulted to 5% (SAC 996812) in Setting `tax`.
9. **[CA] Invoice number series** `VN/<FY>/<00001>`.
10. **[OWNER] FSSAI advertising wording:** the combo name "Healthy Kitchen Starter Kit" (from the spec) and words like "natural" in the brand context can attract scrutiny under the FSSAI (Advertising & Claims) Regulations, 2018. Consider renaming the combo.
11. **[OWNER] Swap-guide ratios** on the home page are placeholders.
12. **[OWNER] COD pincode prefixes:** `382` also covers Gandhinagar and nearby areas. Trim `cod.allowedPincodePrefixes` to the exact Ahmedabad pincodes if needed.
13. **[CA] Invoice timing:** the tax invoice is issued when the order is PLACED (prepaid: on payment; COD: at order placement, before dispatch). Cancelled orders keep their number and the PDF is marked CANCELLED; the CA should confirm whether a credit note is needed and whether COD invoices should instead be issued at dispatch.
14. **[CA] Invoice layout:** confirm the invoice fields (HSN per line, taxable value after coupon discount, delivery/COD fee lines with SAC, place of supply, amount in words, "computer-generated" note) meet Rule 46 requirements.
15. **[OWNER] Privacy policy (DPDP Act 2023):** the placeholder privacy policy must list the cookies/trackers now in use (GA4, Microsoft Clarity, Meta Pixel and server-side Conversions API, loaded only after consent), WhatsApp messaging via the chosen BSP, and how to withdraw consent (footer "Cookie settings", reply STOP on WhatsApp).
16. **[OWNER] WhatsApp opt-in wording:** the checkout checkbox is the only consent for WhatsApp messages. Marketing templates (review request, reorder, abandoned cart) carry "Reply STOP to opt out"; keep it when editing templates.
17. **[OWNER] Claims printed on the packs** (seen in the pack photos): "100% Natural", "No Chemical", "No Pesticides", "No Preservative", "Pure. Natural. Healthy.", "Healthy Food Healthy You" (the mustard oil bottle also says "100% Natural" and "No Preservatives"). "No Chemical" is effectively the banned "chemical-free", and "No Pesticides" needs test evidence. These show on the site through the product photos even though the site text avoids them. Get them reviewed before the next print run; until then, consider photos that don't feature those lines.
18. **[OWNER] Veg mark:** the green veg symbol is missing on the Jaggery Cubes, Himalayan Pink Salt and Desi Khand packs. It is mandatory on the label under FSSAI (Labelling & Display) Regulations, 2020.
19. **[OWNER] Combo artwork** (`assets-input/combo-*.png`, added 2026-12-09) repeats the pack claims in a large banner ("100% Natural", "No Chemical", "No Pesticides", "No Preservative") and adds "A Healthier Sweetener for Your Daily Chai" (a comparative health claim), "Rich in Natural Minerals" on Pink Salt (a nutrient claim that needs data) and "Naturally Sweet & Pure". The gift-box image spells Desi Khand as "Desi Khana", and the small print on several packs is garbled ("Healthy Fiod Healthy's" and similar), which looks AI-generated. Before launch, replace them with real photos or corrected artwork without those claims.
20. **[OWNER] Oil labels** (Mustard, Sesame, Groundnut; added 2026-12-10, listed as "coming soon" until prices are set): the artwork carries "100% Natural", "No Preservatives" and "Rich Aroma"; the groundnut labels say both "Wood Pressed" and "Cold Pressed" (keep only what is true of the process). The real labels must declare the allergen (peanut, sesame) and, for mustard oil, carry the mandatory FSSAI mustard-oil statements. Best before, net quantity per pack and MRP are still "to be confirmed" in `prisma/seed-data/catalog.ts`.
