/**
 * Seed catalogue (spec §7). Prices in paise, GST-inclusive.
 * VERIFY: best-before, storage, ingredients and manufacturer text must be checked against each pack's back label
 * before launch (listed in docs/COMPLIANCE.md). HSN/GST rates to be confirmed by the CA.
 */
export const PACKER =
  'Packed & marketed by: Ankita Enterprises, H.No. 105, Prashantam, Behind Miraj Morning, Adinath Nagar, Sector 14, Udaipur 313001, Rajasthan, India';

export const categories = [
  { slug: 'jaggery', nameEn: 'Jaggery', nameHi: 'गुड़', tint: 'lime-500', sortOrder: 1 },
  { slug: 'khand-and-sugar', nameEn: 'Khand & Brown Sugar', nameHi: 'खांड और ब्राउन शुगर', tint: 'saffron-500', sortOrder: 2 },
  { slug: 'salt', nameEn: 'Salt', nameHi: 'नमक', tint: 'salt-pink', sortOrder: 3 },
  { slug: 'oils', nameEn: 'Oils', nameHi: 'तेल', tint: 'earth-600', sortOrder: 4 },
] as const;

type Faq = { qEn: string; qHi: string; aEn: string; aHi: string };

export interface SeedProduct {
  slug: string;
  category: (typeof categories)[number]['slug'];
  status: 'ACTIVE' | 'COMING_SOON';
  sortOrder: number;
  nameEn: string;
  nameHi: string;
  shortEn: string;
  shortHi: string;
  descriptionEn: string;
  descriptionHi: string;
  howToUseEn: string;
  howToUseHi: string;
  ingredientsEn: string;
  ingredientsHi: string;
  storageEn: string;
  storageHi: string;
  bestBeforeText: string;
  netQuantityText: string;
  hsnCode: string;
  gstRate: number;
  faqs: Faq[];
  variants: Array<{ sku: string; label: string; weightGrams: number; mrp: number; price: number; stock: number }>;
  /**
   * Real pack photos, one per pack size, from assets-input/<file>.png (→ /images/products/<file>-front-*.webp).
   * When processed, they replace the seed's FRONT image(s); `label` is shown under the gallery thumbnail.
   */
  packImages?: Array<{ file: string; label: string }>;
}

const storeOil = {
  storageEn: 'Store in a cool, dry place away from direct sunlight. Close the cap tightly after use.',
  storageHi: 'ठंडी, सूखी जगह पर सीधी धूप से दूर रखें। इस्तेमाल के बाद ढक्कन कसकर बंद करें।',
};

const storeDry = {
  storageEn: 'Store in a cool, dry place in an airtight container. Use a dry spoon.',
  storageHi: 'ठंडी, सूखी जगह पर हवाबंद डिब्बे में रखें। सूखे चम्मच का प्रयोग करें।',
};

/**
 * Prices: MRP = printed pack MRP (supplier invoice, Dec 2026); price = owner's launch offer (2026-12-22).
 * The site must never show a price above the printed MRP (Legal Metrology).
 */
export const products: SeedProduct[] = [
  {
    slug: 'jaggery-powder',
    category: 'jaggery',
    status: 'ACTIVE',
    sortOrder: 1,
    nameEn: 'Jaggery Powder',
    nameHi: 'गुड़ पाउडर',
    shortEn: 'Free-flowing gud for tea, milk and baking',
    shortHi: 'चाय, दूध और बेकिंग के लिए दानेदार गुड़',
    descriptionEn:
      'Jaggery powder made from sugarcane juice, slow-boiled and ground to a free-flowing texture. It dissolves quickly in hot drinks and mixes evenly into batters, so you can swap it for white sugar in everyday cooking.',
    descriptionHi:
      'गन्ने के रस को धीमी आँच पर पकाकर बनाया गया दानेदार गुड़ पाउडर। गरम पेय में जल्दी घुलता है और बैटर में आसानी से मिल जाता है, इसलिए रोज़ के खाने में सफ़ेद चीनी की जगह इस्तेमाल करें।',
    howToUseEn: 'Use about the same quantity as white sugar in tea, milk, halwa, laddoo and baking. Add to tea after turning off the flame to avoid curdling.',
    howToUseHi: 'चाय, दूध, हलवा, लड्डू और बेकिंग में सफ़ेद चीनी जितनी मात्रा में डालें। चाय फटने से बचाने के लिए गैस बंद करने के बाद गुड़ डालें।',
    ingredientsEn: 'Jaggery (sugarcane)',
    ingredientsHi: 'गुड़ (गन्ना)',
    ...storeDry,
    bestBeforeText: '12 months from the date of packaging',
    netQuantityText: '1 kg',
    hsnCode: '1701',
    gstRate: 5,
    faqs: [
      {
        qEn: 'Will jaggery powder curdle my tea?',
        qHi: 'क्या गुड़ पाउडर से चाय फट जाएगी?',
        aEn: 'Add it after you switch off the flame and stir. This keeps the milk from splitting.',
        aHi: 'गैस बंद करने के बाद डालें और चलाएँ। इससे दूध नहीं फटता।',
      },
    ],
    variants: [{ sku: 'JP-1KG', label: '1 kg', weightGrams: 1000, mrp: 130, price: 95, stock: 100 }],
  },
  {
    slug: 'desi-gud',
    category: 'jaggery',
    status: 'ACTIVE',
    sortOrder: 2,
    nameEn: 'Desi Gud, Jaggery Cubes',
    nameHi: 'देसी गुड़',
    shortEn: 'Bite-sized cubes for after meals and sweets',
    shortHi: 'खाने के बाद और मिठाइयों के लिए छोटे टुकड़े',
    descriptionEn:
      'Desi gud set into easy cubes. Keep a few on the dining table, break one into tea, or melt them for chikki, laddoo and gud wali roti.',
    descriptionHi:
      'आसानी से इस्तेमाल होने वाले टुकड़ों में देसी गुड़। खाने के बाद, चाय में, या चिक्की, लड्डू और गुड़ वाली रोटी के लिए पिघलाकर इस्तेमाल करें।',
    howToUseEn: 'Enjoy a cube after meals, or melt over low heat with a splash of water for chikki and sweets.',
    howToUseHi: 'खाने के बाद एक टुकड़ा लें, या चिक्की और मिठाई के लिए थोड़े पानी के साथ धीमी आँच पर पिघलाएँ।',
    ingredientsEn: 'Jaggery (sugarcane)',
    ingredientsHi: 'गुड़ (गन्ना)',
    ...storeDry,
    bestBeforeText: '9 months from the date of packaging',
    netQuantityText: '1 kg',
    hsnCode: '1701',
    gstRate: 5,
    faqs: [],
    variants: [{ sku: 'DG-1KG', label: '1 kg', weightGrams: 1000, mrp: 150, price: 110, stock: 100 }], // 500 g dropped (owner, 2026-12-22)
  },
  {
    slug: 'premium-brown-sugar',
    category: 'khand-and-sugar',
    status: 'ACTIVE',
    sortOrder: 3,
    nameEn: 'Premium Brown Sugar',
    nameHi: 'ब्राउन शुगर',
    shortEn: 'Soft, caramel-toned sugar for coffee and baking',
    shortHi: 'कॉफ़ी और बेकिंग के लिए नरम, कैरामेल जैसी शक्कर',
    descriptionEn:
      'Brown sugar with a soft, moist grain and a gentle caramel note. Good for coffee, cookies, cakes and glazes where you want more flavour than white sugar gives.',
    descriptionHi: 'नरम दानों वाली ब्राउन शुगर, हल्के कैरामेल स्वाद के साथ। कॉफ़ी, कुकीज़, केक और ग्लेज़ के लिए अच्छी।',
    howToUseEn: 'Replace white sugar one-for-one. Pack it firmly when measuring by the cup.',
    howToUseHi: 'सफ़ेद चीनी की जगह बराबर मात्रा में इस्तेमाल करें। कप से नापते समय दबाकर भरें।',
    ingredientsEn: 'Brown sugar (sugarcane)',
    ingredientsHi: 'ब्राउन शुगर (गन्ना)',
    ...storeDry,
    bestBeforeText: '12 months from the date of packaging',
    netQuantityText: '1 kg',
    hsnCode: '1701',
    gstRate: 5,
    faqs: [],
    variants: [{ sku: 'BS-1KG', label: '1 kg', weightGrams: 1000, mrp: 150, price: 110, stock: 100 }],
  },
  {
    slug: 'desi-khand',
    category: 'khand-and-sugar',
    status: 'ACTIVE',
    sortOrder: 4,
    nameEn: 'Desi Khand',
    nameHi: 'देसी खांड',
    shortEn: 'Traditional khand for sweets, sherbet and prasad',
    shortHi: 'मिठाई, शरबत और प्रसाद के लिए खांड',
    descriptionEn:
      'Desi khand with a light golden colour and fine grain. It dissolves easily in sherbet and milk and works well in kheer, halwa and festival sweets.',
    descriptionHi: 'हल्के सुनहरे रंग और बारीक दानों वाली देसी खांड। शरबत और दूध में आसानी से घुलती है, खीर, हलवा और त्योहार की मिठाइयों के लिए अच्छी।',
    howToUseEn: 'Use in place of white sugar in kheer, halwa, sherbet and milk.',
    howToUseHi: 'खीर, हलवा, शरबत और दूध में सफ़ेद चीनी की जगह इस्तेमाल करें।',
    ingredientsEn: 'Khand (sugarcane)',
    ingredientsHi: 'खांड (गन्ना)',
    ...storeDry,
    bestBeforeText: '12 months from the date of packaging',
    netQuantityText: '1 kg',
    hsnCode: '1701',
    gstRate: 5,
    faqs: [],
    variants: [{ sku: 'DK-1KG', label: '1 kg', weightGrams: 1000, mrp: 150, price: 110, stock: 100 }],
  },
  {
    slug: 'himalayan-pink-salt',
    category: 'salt',
    status: 'ACTIVE',
    sortOrder: 5,
    nameEn: 'Himalayan Pink Salt, Sendha Namak',
    nameHi: 'सेंधा नमक',
    shortEn: 'Rock salt for vrat cooking and everyday use',
    shortHi: 'व्रत और रोज़ के खाने के लिए सेंधा नमक',
    descriptionEn:
      'Pink rock salt (sendha namak), crushed for easy use. The usual choice for vrat and upvas cooking, and handy for chaas, salads and fruit chaat.',
    descriptionHi: 'पिसा हुआ गुलाबी सेंधा नमक। व्रत और उपवास के खाने के लिए, और छाछ, सलाद व फ्रूट चाट के लिए उपयोगी।',
    howToUseEn: 'Use as you would regular salt. Sendha namak is not iodised; use iodised salt for daily cooking as advised by your doctor.',
    howToUseHi: 'सामान्य नमक की तरह इस्तेमाल करें। सेंधा नमक आयोडीन युक्त नहीं है; रोज़ के खाने के लिए डॉक्टर की सलाह अनुसार आयोडीन युक्त नमक लें।',
    ingredientsEn: 'Rock salt',
    ingredientsHi: 'सेंधा नमक',
    storageEn: 'Store in a dry place in an airtight container. Salt can absorb moisture in humid weather.',
    storageHi: 'सूखी जगह पर हवाबंद डिब्बे में रखें। नमी वाले मौसम में नमक नमी सोख सकता है।',
    bestBeforeText: '24 months from the date of packaging',
    netQuantityText: '1 kg',
    hsnCode: '2501',
    gstRate: 0,
    faqs: [
      {
        qEn: 'Is sendha namak iodised?',
        qHi: 'क्या सेंधा नमक में आयोडीन है?',
        aEn: 'No. It is rock salt without added iodine.',
        aHi: 'नहीं। यह बिना अतिरिक्त आयोडीन वाला सेंधा नमक है।',
      },
    ],
    variants: [{ sku: 'PS-1KG', label: '1 kg', weightGrams: 1000, mrp: 95, price: 70, stock: 100 }],
  },
  {
    slug: 'kachi-ghani-mustard-oil',
    category: 'oils',
    status: 'COMING_SOON',
    sortOrder: 6,
    nameEn: 'Kachi Ghani Mustard Oil',
    nameHi: 'कच्ची घानी सरसों तेल',
    shortEn: 'Cold-pressed mustard oil in 500 ml, 1 L and 5 L',
    shortHi: 'कच्ची घानी सरसों तेल, 500 ml, 1 लीटर और 5 लीटर में',
    descriptionEn:
      'Kachi ghani (cold-pressed) mustard oil with the sharp aroma mustard oil is known for. Coming in 500 ml and 1 L bottles and a 5 L can. Prices will be announced soon.',
    descriptionHi: 'कच्ची घानी सरसों का तेल, सरसों की तीखी खुशबू के साथ। 500 ml और 1 लीटर बोतल और 5 लीटर कैन में आ रहा है। कीमत जल्द घोषित होगी।',
    howToUseEn: 'For tadka, pickles, parathas and everyday cooking.',
    howToUseHi: 'तड़के, अचार, पराठे और रोज़ के खाने के लिए।',
    ingredientsEn: 'Mustard oil',
    ingredientsHi: 'सरसों का तेल',
    ...storeOil,
    bestBeforeText: 'To be confirmed',
    netQuantityText: '500 ml, 1 L, 5 L',
    hsnCode: '1514',
    gstRate: 5,
    faqs: [],
    variants: [],
    packImages: [
      { file: 'kachi-ghani-mustard-oil-1l', label: '1 L' },
      { file: 'kachi-ghani-mustard-oil-500ml', label: '500 ml' },
      { file: 'kachi-ghani-mustard-oil-5l', label: '5 L' },
    ],
  },
  {
    slug: 'cold-pressed-sesame-oil',
    category: 'oils',
    status: 'COMING_SOON',
    sortOrder: 7,
    nameEn: 'Cold Pressed Sesame Oil',
    nameHi: 'कोल्ड प्रेस्ड तिल का तेल',
    shortEn: 'Til oil in 250 ml, 500 ml and 1 L',
    shortHi: 'तिल का तेल, 250 ml, 500 ml और 1 लीटर में',
    descriptionEn:
      'Cold-pressed sesame (til) oil with a nutty aroma. Coming in 250 ml, 500 ml and 1 L bottles. Prices will be announced soon.',
    descriptionHi: 'सौंधी खुशबू वाला कोल्ड प्रेस्ड तिल का तेल। 250 ml, 500 ml और 1 लीटर बोतल में आ रहा है। कीमत जल्द घोषित होगी।',
    howToUseEn: 'For tadka, chutneys, sweets and everyday cooking.',
    howToUseHi: 'तड़के, चटनी, मिठाई और रोज़ के खाने के लिए।',
    ingredientsEn: 'Sesame oil. Allergen: contains sesame.',
    ingredientsHi: 'तिल का तेल। एलर्जन: इसमें तिल है।',
    ...storeOil,
    bestBeforeText: 'To be confirmed',
    netQuantityText: '250 ml, 500 ml, 1 L',
    hsnCode: '1515',
    gstRate: 5,
    faqs: [],
    variants: [],
    packImages: [
      { file: 'cold-pressed-sesame-oil-1l', label: '1 L' },
      { file: 'cold-pressed-sesame-oil-500ml', label: '500 ml' },
      { file: 'cold-pressed-sesame-oil-250ml', label: '250 ml' },
    ],
  },
  {
    slug: 'wood-pressed-groundnut-oil',
    category: 'oils',
    status: 'COMING_SOON',
    sortOrder: 8,
    nameEn: 'Wood Pressed Groundnut Oil',
    nameHi: 'लकड़ी घानी मूंगफली तेल',
    shortEn: 'Groundnut oil in 500 ml, 1 L, 5 L and 15 L',
    shortHi: 'मूंगफली का तेल, 500 ml, 1 लीटर, 5 लीटर और 15 लीटर में',
    descriptionEn:
      'Groundnut (peanut) oil pressed in a wooden ghani. Coming in 500 ml and 1 L bottles, a 5 L can and a 15 L tin. Prices will be announced soon.',
    descriptionHi: 'लकड़ी की घानी में निकाला गया मूंगफली का तेल। 500 ml और 1 लीटर बोतल, 5 लीटर कैन और 15 लीटर टिन में आ रहा है। कीमत जल्द घोषित होगी।',
    howToUseEn: 'For frying, sabzi, farsan and everyday cooking.',
    howToUseHi: 'तलने, सब्ज़ी, फरसाण और रोज़ के खाने के लिए।',
    ingredientsEn: 'Groundnut oil. Allergen: contains peanut.',
    ingredientsHi: 'मूंगफली का तेल। एलर्जन: इसमें मूंगफली है।',
    ...storeOil,
    bestBeforeText: 'To be confirmed',
    netQuantityText: '500 ml, 1 L, 5 L, 15 L',
    hsnCode: '1508',
    gstRate: 5,
    faqs: [],
    variants: [],
    packImages: [
      { file: 'wood-pressed-groundnut-oil-1l', label: '1 L' },
      { file: 'wood-pressed-groundnut-oil-500ml', label: '500 ml' },
      { file: 'wood-pressed-groundnut-oil-5l', label: '5 L' },
      { file: 'wood-pressed-groundnut-oil-15l', label: '15 L' },
    ],
  },
];

export const combos = [
  {
    slug: 'family-monthly-pack',
    nameEn: 'Family Monthly Pack / Festival Gift Box',
    nameHi: 'फैमिली मंथली पैक / त्योहार गिफ्ट बॉक्स',
    descriptionEn: 'One of each: Desi Gud 1 kg, Jaggery Powder 1 kg, Desi Khand 1 kg, Brown Sugar 1 kg and Pink Salt 1 kg. Free delivery. Add a gift message when you order.',
    descriptionHi: 'हर एक का 1 पैक: देसी गुड़, गुड़ पाउडर, देसी खांड, ब्राउन शुगर और सेंधा नमक (1 किग्रा)। मुफ़्त डिलीवरी। ऑर्डर करते समय गिफ्ट मैसेज जोड़ें।',
    price: 495, // = sum of launch prices; no extra combo discount (owner, 2026-12-22)
    compareAt: 495,
    badge: null, // was 'bestValue'; dropped while combos carry no extra discount (owner, 2026-12-22)
    isGiftBox: true,
    freeDelivery: true,
    sortOrder: 1,
    items: [['DG-1KG', 1], ['JP-1KG', 1], ['DK-1KG', 1], ['BS-1KG', 1], ['PS-1KG', 1]] as const,
  },
  {
    slug: 'healthy-kitchen-starter-kit',
    nameEn: 'Healthy Kitchen Starter Kit',
    nameHi: 'हेल्दी किचन स्टार्टर किट',
    descriptionEn: 'Jaggery Powder 1 kg, Brown Sugar 1 kg and Pink Salt 1 kg: the three swaps most kitchens start with.',
    descriptionHi: 'गुड़ पाउडर, ब्राउन शुगर और सेंधा नमक (1 किग्रा प्रत्येक): ज़्यादातर रसोई की पहली तीन अदला-बदली।',
    price: 275,
    compareAt: 275,
    badge: null,
    isGiftBox: false,
    freeDelivery: false,
    sortOrder: 2,
    items: [['JP-1KG', 1], ['BS-1KG', 1], ['PS-1KG', 1]] as const,
  },
  {
    slug: 'chai-swap-kit',
    nameEn: 'Chai Swap Kit',
    nameHi: 'चाय स्वैप किट',
    descriptionEn: 'Jaggery Powder 1 kg and Desi Gud 1 kg for gud wali chai every morning.',
    descriptionHi: 'रोज़ सुबह गुड़ वाली चाय के लिए गुड़ पाउडर 1 किग्रा और देसी गुड़ 1 किग्रा।',
    price: 205,
    compareAt: 205,
    badge: null,
    isGiftBox: false,
    freeDelivery: false,
    sortOrder: 3,
    items: [['JP-1KG', 1], ['DG-1KG', 1]] as const,
  },
  {
    slug: 'uttarayan-gud-pack',
    nameEn: 'Uttarayan Gud Pack',
    nameHi: 'उत्तरायण गुड़ पैक',
    descriptionEn: 'Two packs of Desi Gud 1 kg for til-gud chikki and laddoo, with our recipe card.',
    descriptionHi: 'तिल-गुड़ चिक्की और लड्डू के लिए देसी गुड़ 1 किग्रा के दो पैक, रेसिपी कार्ड के साथ।',
    extraItemsEn: '+ recipe card',
    extraItemsHi: '+ रेसिपी कार्ड',
    price: 220,
    compareAt: 220,
    badge: 'seasonal',
    isGiftBox: false,
    freeDelivery: false,
    sortOrder: 4,
    items: [['DG-1KG', 2]] as const,
  },
];

/** Frequently bought together (product slug → related slugs). */
export const fbt: Record<string, string[]> = {
  'jaggery-powder': ['desi-gud', 'himalayan-pink-salt'],
  'desi-gud': ['jaggery-powder', 'desi-khand'],
  'premium-brown-sugar': ['jaggery-powder', 'desi-khand'],
  'desi-khand': ['desi-gud', 'premium-brown-sugar'],
  'himalayan-pink-salt': ['jaggery-powder', 'premium-brown-sugar'],
};
