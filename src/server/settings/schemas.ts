import { z } from 'zod';

/**
 * Every configurable number/text lives in the `settings` table under one of these keys.
 * Each value is validated by its schema on read AND write; defaults below match the spec.
 * Phase 2 admin "Settings" screens edit these via settingsService.update().
 */
const paise = z.number().int().nonnegative();
const bilingual = z.object({ en: z.string().min(1), hi: z.string().min(1) });

export const storeSchema = z.object({
  brandName: z.string(),
  legalName: z.string(),
  addressLines: z.array(z.string()).min(1),
  city: z.string(),
  pincode: z.string(),
  state: z.string(),
  stateCode: z.string().length(2),
  gstin: z.string().length(15),
  fssaiLicence: z.string().length(14),
});

export const contactSchema = z.object({
  customerCarePhone: z.string(),
  customerCareEmail: z.string(),
  whatsappNumber: z.string(), // E.164 without "+", used for wa.me links
  supportHours: bilingual,
  grievanceOfficer: z.object({
    name: z.string(),
    designation: z.string(),
    phone: z.string(),
    email: z.string(),
  }),
  isPlaceholder: z.boolean().default(false),
  /** Other offices shown on the contact page and footer (the legal seller address stays in `store`). */
  offices: z
    .array(z.object({ label: bilingual, addressLines: z.array(z.string()).min(1), city: z.string(), pincode: z.string(), state: z.string() }))
    .default([]),
});

export const deliverySchema = z.object({
  courierFeePaise: paise,
  courierFreeFromPaise: paise, // free AT or above
  localFeePaise: paise,
  localFreeAbovePaise: paise, // free strictly ABOVE
  localPincodes: z.array(z.string().regex(/^\d{6}$/)), // exact pincodes (Udaipur)
  localPincodePrefixes: z.array(z.string().regex(/^\d{1,6}$/)).default([]), // whole areas (Ahmedabad 380/382)
  localTimeline: bilingual,
  courierTimeline: bilingual,
});

export const codSchema = z.object({
  enabled: z.boolean(),
  feePaise: paise,
  maxOrderPaise: paise,
  allowedPincodePrefixes: z.array(z.string().regex(/^\d{1,6}$/)),
});

export const taxSchema = z.object({
  /** GST rate applied to delivery and COD fees. Default 5% — TO BE CONFIRMED BY CA. */
  feeGstRate: z.number().int().min(0).max(28),
  feeSacCode: z.string(),
});

export const subscriptionSchema = z.object({
  discountPercent: z.number().int().min(0).max(50),
  intervalsDays: z.array(z.number().int().positive()),
});

export const offerStripSchema = z.object({
  isActive: z.boolean(),
  messages: z.array(bilingual),
});

export const featuresSchema = z.object({
  subscriptions: z.boolean(),
  referral: z.boolean(),
  reviews: z.boolean(),
  guestCheckout: z.boolean(),
  /** false = no online checkout/payment: the cart sends the order to WhatsApp and payment is taken offline. */
  onlineCheckout: z.boolean().default(false),
  /** Labels prices below MRP as a "Special introductory price" (owner, 2026-12-22, launch offer). */
  introductoryPrice: z.boolean().default(true),
});

export const referralSchema = z.object({
  rewardPaise: paise,
  minOrderPaise: paise,
});

export const checkoutSchema = z.object({
  /** Unpaid prepaid orders are cancelled (stock released) after this many minutes. */
  pendingPaymentMinutes: z.number().int().min(10).max(24 * 60),
  maxQtyPerLine: z.number().int().min(1).max(100),
  giftMessageMaxLength: z.number().int().min(0).max(500),
});

export const shippingSchema = z.object({
  /** Prepaid orders move PLACED → CONFIRMED as soon as payment is captured. COD waits for the customer's confirmation. */
  autoConfirmPrepaid: z.boolean(),
  /** Create the courier shipment automatically when an order is CONFIRMED (courier orders only). */
  autoCreateShipment: z.boolean(),
  pickupPincode: z.string().regex(/^\d{6}$/),
  /** Default parcel used for courier bookings; weight = items + packaging. */
  parcel: z.object({ lengthCm: z.number().positive(), breadthCm: z.number().positive(), heightCm: z.number().positive(), packagingGrams: z.number().int().nonnegative() }),
});

export const SETTING_SCHEMAS = {
  store: storeSchema,
  contact: contactSchema,
  delivery: deliverySchema,
  cod: codSchema,
  tax: taxSchema,
  subscription: subscriptionSchema,
  offerStrip: offerStripSchema,
  features: featuresSchema,
  referral: referralSchema,
  checkout: checkoutSchema,
  shipping: shippingSchema,
} as const;

export type SettingKey = keyof typeof SETTING_SCHEMAS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTING_SCHEMAS)[K]>;

export type StoreSettings = SettingValue<'store'>;
export type ContactSettings = SettingValue<'contact'>;
export type DeliverySettings = SettingValue<'delivery'>;
export type CodSettings = SettingValue<'cod'>;
export type TaxSettings = SettingValue<'tax'>;
export type SubscriptionSettings = SettingValue<'subscription'>;
export type OfferStripSettings = SettingValue<'offerStrip'>;
export type FeatureSettings = SettingValue<'features'>;
export type CheckoutSettings = SettingValue<'checkout'>;
export type ShippingSettings = SettingValue<'shipping'>;

export const SETTING_DEFAULTS: { [K in SettingKey]: SettingValue<K> } = {
  store: {
    brandName: 'Varidhi Naturals',
    legalName: 'Ankita Enterprises',
    addressLines: ['H.No. 105, Prashantam, Behind Miraj Morning', 'Adinath Nagar, Sector 14'],
    city: 'Udaipur',
    pincode: '313001',
    state: 'Rajasthan',
    stateCode: '08',
    gstin: '08AXRPJ6677Q2Z5',
    fssaiLicence: '12222042000293',
  },
  contact: {
    customerCarePhone: '+91 00000 00000',
    customerCareEmail: 'care@example.com',
    whatsappNumber: '919054305377',
    supportHours: { en: 'Mon–Sat, 10 am – 6 pm', hi: 'सोम–शनि, सुबह 10 – शाम 6' },
    grievanceOfficer: {
      name: 'To be updated',
      designation: 'Grievance Officer',
      phone: '+91 00000 00000',
      email: 'grievance@example.com',
    },
    isPlaceholder: true,
    offices: [
      {
        label: { en: 'Ahmedabad office', hi: 'अहमदाबाद कार्यालय' },
        addressLines: ['G-405, Swaminarayan Castle-1', 'Nirnay Nagar'],
        city: 'Ahmedabad',
        pincode: '382481',
        state: 'Gujarat',
      },
    ],
  },
  delivery: {
    courierFeePaise: 5900,
    courierFreeFromPaise: 99900,
    localFeePaise: 3000,
    localFreeAbovePaise: 59900,
    localPincodes: ['313001', '313002', '313003', '313004'],
    // Ahmedabad (same prefixes as COD; 382 also covers Gandhinagar, see PLAN Questions).
    localPincodePrefixes: ['380', '382'],
    localTimeline: { en: 'Same or next day in Udaipur and Ahmedabad', hi: 'उदयपुर और अहमदाबाद में उसी दिन या अगले दिन' },
    courierTimeline: { en: '3–7 working days across India', hi: 'पूरे भारत में 3–7 कार्य दिवस' },
  },
  cod: {
    enabled: true,
    feePaise: 4900,
    maxOrderPaise: 300000,
    allowedPincodePrefixes: ['313', '380', '382'],
  },
  tax: { feeGstRate: 5, feeSacCode: '996812' },
  subscription: { discountPercent: 5, intervalsDays: [30, 45, 60] },
  offerStrip: {
    isActive: true,
    messages: [
      { en: 'Special introductory prices on all products', hi: 'सभी उत्पादों पर विशेष शुरुआती कीमत' },
      { en: 'Free delivery on orders of ₹999 and above', hi: '₹999 और उससे अधिक के ऑर्डर पर मुफ़्त डिलीवरी' },
      { en: 'Udaipur & Ahmedabad: free local delivery above ₹599', hi: 'उदयपुर और अहमदाबाद: ₹599 से ऊपर मुफ़्त लोकल डिलीवरी' },
    ],
  },
  features: { subscriptions: false, referral: false, reviews: true, guestCheckout: true, onlineCheckout: false, introductoryPrice: true }, // owner 2026-12-09: orders on WhatsApp, payment offline
  referral: { rewardPaise: 3000, minOrderPaise: 69900 },
  checkout: { pendingPaymentMinutes: 30, maxQtyPerLine: 10, giftMessageMaxLength: 200 },
  shipping: {
    autoConfirmPrepaid: true,
    autoCreateShipment: true,
    pickupPincode: '313001',
    parcel: { lengthCm: 25, breadthCm: 20, heightCm: 10, packagingGrams: 150 },
  },
};
