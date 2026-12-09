/**
 * Seed content. Policy texts are DRAFTS for the owner and their advisor to review before launch
 * (docs/COMPLIANCE.md). Phase 2 admin edits these records; the seed never overwrites an edited page.
 */
const DRAFT_EN = '> Draft for review. Replace before launch.\n\n';
const DRAFT_HI = '> समीक्षा के लिए ड्राफ़्ट। लॉन्च से पहले बदलें।\n\n';

export const pages = [
  {
    slug: 'shipping',
    titleEn: 'Shipping Policy',
    titleHi: 'शिपिंग नीति',
    bodyEn: `${DRAFT_EN}## Delivery areas and timelines

- **Udaipur and Ahmedabad (local delivery):** same or next day. ₹30 delivery, free on orders above ₹599.
- **Rest of India (courier):** usually 3–7 working days after dispatch. ₹59 delivery, free on orders of ₹999 and above.
- Orders are dispatched within 1–2 working days.

## Cash on delivery

Cash on delivery is available in Udaipur and Ahmedabad for orders up to ₹3,000, with a ₹49 COD fee. COD orders are confirmed on WhatsApp before dispatch.

## Tracking

You will receive a tracking link on WhatsApp (if you opted in) and can also track your order on our website with your order number and phone number.`,
    bodyHi: `${DRAFT_HI}## डिलीवरी क्षेत्र और समय

- **उदयपुर और अहमदाबाद (लोकल डिलीवरी):** उसी दिन या अगले दिन। ₹30 डिलीवरी, ₹599 से ऊपर के ऑर्डर पर मुफ़्त।
- **बाकी भारत (कूरियर):** डिस्पैच के बाद आमतौर पर 3–7 कार्य दिवस। ₹59 डिलीवरी, ₹999 और उससे अधिक पर मुफ़्त।
- ऑर्डर 1–2 कार्य दिवस में डिस्पैच होते हैं।

## कैश ऑन डिलीवरी

उदयपुर और अहमदाबाद में ₹3,000 तक के ऑर्डर पर कैश ऑन डिलीवरी उपलब्ध है, ₹49 COD शुल्क के साथ। COD ऑर्डर डिस्पैच से पहले WhatsApp पर कन्फ़र्म किए जाते हैं।`,
  },
  {
    slug: 'returns',
    titleEn: 'Returns & Refunds',
    titleHi: 'रिटर्न और रिफ़ंड',
    bodyEn: `${DRAFT_EN}Because our products are food items, we cannot accept returns of opened or used packs.

## Damaged, wrong or missing items

Tell us within **48 hours of delivery** with photos of the pack and the outer box. We will send a replacement or refund the item.

## Refunds

Prepaid orders are refunded to the original payment method within 5–7 working days of approval. COD orders are refunded by UPI or bank transfer.

## Cancellations

You can cancel an order before it is packed. Contact customer care with your order number.`,
    bodyHi: `${DRAFT_HI}हमारे उत्पाद खाद्य पदार्थ हैं, इसलिए खुले या इस्तेमाल किए गए पैक वापस नहीं लिए जा सकते।

## टूटा, गलत या कम सामान

डिलीवरी के **48 घंटे के भीतर** पैक और बाहरी डिब्बे की फ़ोटो के साथ बताएँ। हम बदलकर भेजेंगे या रिफ़ंड करेंगे।

## रिफ़ंड

प्रीपेड ऑर्डर का रिफ़ंड स्वीकृति के 5–7 कार्य दिवस में उसी भुगतान माध्यम में। COD ऑर्डर का रिफ़ंड UPI या बैंक ट्रांसफ़र से।`,
  },
  {
    slug: 'privacy',
    titleEn: 'Privacy Policy',
    titleHi: 'गोपनीयता नीति',
    bodyEn: `${DRAFT_EN}We collect only what we need to deliver your order: your name, phone number, delivery address and, optionally, email.

- **Marketing messages:** we send WhatsApp or SMS offers only if you tick the opt-in box. You can opt out at any time by replying STOP or from your account.
- **Payments** are processed by Razorpay; we never see or store your card or UPI PIN.
- **Analytics cookies** load only after you accept them.
- **Your rights:** you can ask for a copy of your data, a correction, or deletion of your account from the Account page or by contacting our Grievance Officer.

This policy follows the Digital Personal Data Protection Act, 2023.`,
    bodyHi: `${DRAFT_HI}हम आपका ऑर्डर पहुँचाने के लिए केवल ज़रूरी जानकारी लेते हैं: नाम, फ़ोन नंबर, डिलीवरी पता और (वैकल्पिक) ईमेल।

- **मार्केटिंग संदेश:** WhatsApp या SMS ऑफ़र केवल तभी भेजे जाते हैं जब आप सहमति का बॉक्स चुनें।
- **भुगतान** Razorpay द्वारा होते हैं; हम आपका कार्ड या UPI PIN नहीं देखते।
- **एनालिटिक्स कुकीज़** आपकी अनुमति के बाद ही लोड होती हैं।
- **आपके अधिकार:** आप अपने डेटा की कॉपी, सुधार या अकाउंट हटाने का अनुरोध कर सकते हैं।`,
  },
  {
    slug: 'terms',
    titleEn: 'Terms of Use',
    titleHi: 'उपयोग की शर्तें',
    bodyEn: `${DRAFT_EN}This website is operated by Ankita Enterprises, Udaipur, Rajasthan (GSTIN 08AXRPJ6677Q2Z5). By placing an order you agree to these terms.

- Prices are in Indian rupees and include GST.
- Product images are for illustration; the pack you receive may vary slightly.
- We may cancel an order if a product is unavailable or a pricing error occurs; any payment will be refunded in full.
- Disputes are subject to the jurisdiction of courts in Udaipur, Rajasthan.`,
    bodyHi: `${DRAFT_HI}यह वेबसाइट अंकिता एंटरप्राइज़ेज़, उदयपुर, राजस्थान (GSTIN 08AXRPJ6677Q2Z5) द्वारा संचालित है। ऑर्डर करके आप इन शर्तों से सहमत होते हैं।

- कीमतें भारतीय रुपये में हैं और इनमें GST शामिल है।
- विवाद उदयपुर, राजस्थान के न्यायालयों के अधिकार क्षेत्र में होंगे।`,
  },
  {
    slug: 'grievance',
    titleEn: 'Grievance Redressal',
    titleHi: 'शिकायत निवारण',
    bodyEn: `${DRAFT_EN}As required by the Consumer Protection (E-Commerce) Rules, 2020, you can contact our Grievance Officer. We acknowledge complaints within 48 hours and resolve them within one month.

The Grievance Officer's name and contact details are shown below.`,
    bodyHi: `${DRAFT_HI}उपभोक्ता संरक्षण (ई-कॉमर्स) नियम, 2020 के अनुसार आप हमारे शिकायत अधिकारी से संपर्क कर सकते हैं। हम 48 घंटे में शिकायत स्वीकार करते हैं और एक महीने में समाधान करते हैं।`,
  },
  {
    slug: 'our-story',
    titleEn: 'Our Story',
    titleHi: 'हमारी कहानी',
    bodyEn: `${DRAFT_EN}Varidhi Naturals is a family-run brand from Udaipur, Rajasthan. We started with a simple idea: make it easy for families to swap white sugar for jaggery, khand and brown sugar without giving up the taste they love.

*Founder story to be added.*`,
    bodyHi: `${DRAFT_HI}वारिधि नैचुरल्स उदयपुर, राजस्थान का एक पारिवारिक ब्रांड है। हमारा विचार सरल है: परिवारों के लिए सफ़ेद चीनी की जगह गुड़, खांड और ब्राउन शुगर अपनाना आसान बनाना, स्वाद से समझौता किए बिना।

*संस्थापक की कहानी जल्द जोड़ी जाएगी।*`,
  },
  {
    slug: 'quality',
    titleEn: 'Quality',
    titleHi: 'गुणवत्ता',
    bodyEn: `${DRAFT_EN}Every pack carries our FSSAI licence number (12222042000293) and a full back label with ingredients, net quantity, best before date and packer details.

*Sourcing and testing details to be added.*`,
    bodyHi: `${DRAFT_HI}हर पैक पर हमारा FSSAI लाइसेंस नंबर (12222042000293) और पूरा बैक लेबल होता है, जिसमें सामग्री, शुद्ध मात्रा, बेस्ट बिफ़ोर तारीख और पैकर की जानकारी होती है।`,
  },
  {
    slug: 'faq',
    titleEn: 'Frequently Asked Questions',
    titleHi: 'अक्सर पूछे जाने वाले प्रश्न',
    bodyEn: `${DRAFT_EN}## How much does delivery cost?

₹59 across India, free on orders of ₹999 and above. In Udaipur and Ahmedabad, ₹30 local delivery, free above ₹599.

## Do you offer cash on delivery?

Yes, in Udaipur and Ahmedabad, for orders up to ₹3,000 (₹49 COD fee).

## Can I swap white sugar with jaggery powder in tea?

Yes. Add it after switching off the flame so the milk does not split.`,
    bodyHi: `${DRAFT_HI}## डिलीवरी का शुल्क कितना है?

पूरे भारत में ₹59, ₹999 और उससे अधिक पर मुफ़्त। उदयपुर और अहमदाबाद में ₹30, ₹599 से ऊपर मुफ़्त।

## क्या कैश ऑन डिलीवरी है?

हाँ, उदयपुर और अहमदाबाद में ₹3,000 तक के ऑर्डर पर (₹49 COD शुल्क)।`,
  },
];

export const recipes = [
  {
    slug: 'til-gud-chikki',
    titleEn: 'Til Gud Chikki',
    titleHi: 'तिल गुड़ चिक्की',
    summaryEn: 'Crunchy sesame and jaggery chikki for Uttarayan, ready in 25 minutes.',
    summaryHi: 'उत्तरायण के लिए कुरकुरी तिल-गुड़ चिक्की, 25 मिनट में तैयार।',
    prepMinutes: 5,
    cookMinutes: 20,
    servings: 12,
    products: ['desi-gud'],
    ingredients: [
      { en: '1 cup white sesame seeds (til)', hi: '1 कप सफ़ेद तिल' },
      { en: '1 cup Desi Gud, chopped', hi: '1 कप देसी गुड़, कटा हुआ' },
      { en: '1 tsp ghee', hi: '1 छोटा चम्मच घी' },
    ],
    steps: [
      { en: 'Dry-roast the sesame on low heat until lightly golden. Set aside.', hi: 'तिल को धीमी आँच पर हल्का सुनहरा होने तक भूनें। अलग रखें।' },
      { en: 'Melt the gud with ghee on low heat, stirring, until it turns a shade darker and a drop sets hard in water.', hi: 'घी के साथ गुड़ को धीमी आँच पर चलाते हुए पिघलाएँ, जब तक रंग थोड़ा गहरा न हो और पानी में डाली बूँद सख़्त न हो जाए।' },
      { en: 'Stir in the sesame, spread on a greased plate, roll thin and cut into pieces while warm.', hi: 'तिल मिलाएँ, चिकनी थाली में फैलाएँ, पतला बेलें और गरम रहते ही टुकड़े काटें।' },
    ],
  },
  {
    slug: 'gud-wali-chai',
    titleEn: 'Gud Wali Chai',
    titleHi: 'गुड़ वाली चाय',
    summaryEn: 'Masala chai sweetened with jaggery powder, without the milk splitting.',
    summaryHi: 'गुड़ पाउडर से बनी मसाला चाय, बिना दूध फटे।',
    prepMinutes: 2,
    cookMinutes: 8,
    servings: 2,
    products: ['jaggery-powder'],
    ingredients: [
      { en: '1 cup water', hi: '1 कप पानी' },
      { en: '1 cup milk', hi: '1 कप दूध' },
      { en: '2 tsp tea leaves', hi: '2 छोटे चम्मच चाय पत्ती' },
      { en: '2 tsp Jaggery Powder', hi: '2 छोटे चम्मच गुड़ पाउडर' },
      { en: 'Crushed ginger and elaichi', hi: 'कुटा अदरक और इलायची' },
    ],
    steps: [
      { en: 'Boil water with ginger, elaichi and tea leaves for 2 minutes.', hi: 'पानी में अदरक, इलायची और चाय पत्ती डालकर 2 मिनट उबालें।' },
      { en: 'Add milk and bring to a boil, then switch off the flame.', hi: 'दूध डालकर उबाल आने दें, फिर गैस बंद करें।' },
      { en: 'Stir in the jaggery powder, rest for 30 seconds and strain.', hi: 'गुड़ पाउडर मिलाएँ, 30 सेकंड रुकें और छान लें।' },
    ],
  },
  {
    slug: 'sendha-namak-jeera-chaas',
    titleEn: 'Sendha Namak Jeera Chaas',
    titleHi: 'सेंधा नमक जीरा छाछ',
    summaryEn: 'Cooling buttermilk with roasted jeera and pink salt, also suitable for vrat.',
    summaryHi: 'भुने जीरे और सेंधा नमक वाली ठंडी छाछ, व्रत में भी।',
    prepMinutes: 5,
    cookMinutes: 0,
    servings: 2,
    products: ['himalayan-pink-salt'],
    ingredients: [
      { en: '1 cup curd', hi: '1 कप दही' },
      { en: '2 cups cold water', hi: '2 कप ठंडा पानी' },
      { en: '½ tsp roasted jeera powder', hi: '½ छोटा चम्मच भुना जीरा पाउडर' },
      { en: '½ tsp Pink Salt', hi: '½ छोटा चम्मच सेंधा नमक' },
      { en: 'A few mint leaves', hi: 'कुछ पुदीने की पत्तियाँ' },
    ],
    steps: [
      { en: 'Whisk curd with cold water until smooth.', hi: 'दही को ठंडे पानी के साथ फेंटकर चिकना करें।' },
      { en: 'Add jeera powder, pink salt and torn mint. Whisk again and serve chilled.', hi: 'जीरा पाउडर, सेंधा नमक और पुदीना डालें। फिर फेंटें और ठंडा परोसें।' },
    ],
  },
];

export const banners = [
  {
    placement: 'home_hero',
    titleEn: 'Swap white sugar. Keep the taste.',
    titleHi: 'सफ़ेद चीनी बदलें, स्वाद वही रखें।',
    subtitleEn: 'Jaggery, khand, brown sugar and sendha namak from a family kitchen in Udaipur.',
    subtitleHi: 'उदयपुर की एक पारिवारिक रसोई से गुड़, खांड, ब्राउन शुगर और सेंधा नमक।',
    ctaLabelEn: 'Shop now',
    ctaLabelHi: 'अभी खरीदें',
    ctaHref: '/shop',
    imageUrl: '/images/products/jaggery-powder-front.svg',
    sortOrder: 1,
  },
];

export const homeSections = [
  { key: 'trust', type: 'trust', sortOrder: 1 },
  { key: 'categories', type: 'categories', titleEn: 'Shop by category', titleHi: 'श्रेणी से खरीदें', sortOrder: 2 },
  { key: 'products', type: 'productGrid', titleEn: 'Our products', titleHi: 'हमारे उत्पाद', sortOrder: 3 },
  {
    key: 'swap',
    type: 'swapGuide',
    titleEn: 'The easy swap guide',
    titleHi: 'आसान अदला-बदली गाइड',
    sortOrder: 4,
    // Ratios are PLACEHOLDERS until the owner confirms them (open item).
    config: {
      rows: [
        { fromEn: '1 tsp sugar in tea', fromHi: 'चाय में 1 चम्मच चीनी', toEn: '1 tsp Jaggery Powder', toHi: '1 चम्मच गुड़ पाउडर', product: 'jaggery-powder' },
        { fromEn: '1 cup sugar in baking', fromHi: 'बेकिंग में 1 कप चीनी', toEn: '1 cup Brown Sugar', toHi: '1 कप ब्राउन शुगर', product: 'premium-brown-sugar' },
        { fromEn: '1 cup sugar in kheer', fromHi: 'खीर में 1 कप चीनी', toEn: '1 cup Desi Khand', toHi: '1 कप देसी खांड', product: 'desi-khand' },
        { fromEn: 'Table salt on vrat days', fromHi: 'व्रत में सादा नमक', toEn: 'Sendha Namak', toHi: 'सेंधा नमक', product: 'himalayan-pink-salt' },
      ],
    },
  },
  { key: 'combos', type: 'combos', titleEn: 'Combos and gift boxes', titleHi: 'कॉम्बो और गिफ्ट बॉक्स', sortOrder: 5 },
  { key: 'story', type: 'story', titleEn: 'From our family kitchen', titleHi: 'हमारी पारिवारिक रसोई से', sortOrder: 6 },
  { key: 'reviews', type: 'reviews', titleEn: 'What customers say', titleHi: 'ग्राहक क्या कहते हैं', sortOrder: 7 },
  { key: 'recipes', type: 'recipes', titleEn: 'Recipes to try', titleHi: 'आज़माएँ ये रेसिपी', sortOrder: 8 },
  { key: 'whatsapp', type: 'whatsappBand', titleEn: 'Order on WhatsApp', titleHi: 'WhatsApp पर ऑर्डर करें', sortOrder: 9 },
];

/** Small offline pincode sample for autofill; full dataset import is a later task. */
export const pincodes = [
  ...['313001', '313002', '313003', '313004', '313011', '313024'].map((p) => ({ pincode: p, city: 'Udaipur', district: 'Udaipur', state: 'Rajasthan', stateCode: '08' })),
  ...['380001', '380006', '380009', '380015', '380054', '382481'].map((p) => ({ pincode: p, city: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat', stateCode: '24' })),
  { pincode: '302001', city: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', stateCode: '08' },
  { pincode: '400001', city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { pincode: '110001', city: 'New Delhi', district: 'New Delhi', state: 'Delhi', stateCode: '07' },
  { pincode: '560001', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', stateCode: '29' },
];
