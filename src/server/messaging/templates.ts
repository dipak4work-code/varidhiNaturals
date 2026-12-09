/**
 * WhatsApp message templates. These must be submitted to Meta (through the BSP) with EXACTLY these names,
 * categories, bodies and buttons; docs/WHATSAPP-TEMPLATES.md is generated from this list for that purpose.
 * {{n}} are body parameters in order. Pure data (no I/O) so tests can check placeholders and banned claims.
 */
export type TemplateCategory = 'UTILITY' | 'MARKETING';

export interface TemplateDef {
  name: string;
  category: TemplateCategory;
  params: string[]; // what each {{n}} is, for reviewers
  body: { en: string; hi: string };
  quickReplies?: { en: string[]; hi: string[] };
  /** URL button: label + path on our site; a dynamic suffix is appended where the path ends with "{{1}}". */
  urlButton?: { en: string; hi: string; path: string };
}

export const TEMPLATES = {
  order_placed: {
    name: 'order_placed',
    category: 'UTILITY',
    params: ['customer first name', 'order number', 'order total (e.g. ₹480)'],
    body: {
      en: 'Hi {{1}}, thank you for your order {{2}} of {{3}} with Varidhi Naturals. We will pack it soon and send you the tracking details.',
      hi: 'नमस्ते {{1}}, वारिधि नैचुरल्स से ऑर्डर {{2}} ({{3}}) के लिए धन्यवाद। हम जल्द ही इसे पैक करके ट्रैकिंग की जानकारी भेजेंगे।',
    },
    urlButton: { en: 'View order', hi: 'ऑर्डर देखें', path: '/track' },
  },
  cod_confirm: {
    name: 'cod_confirm',
    category: 'UTILITY',
    params: ['customer first name', 'order number', 'amount to pay on delivery'],
    body: {
      en: 'Hi {{1}}, please confirm your cash on delivery order {{2}}. You will pay {{3}} on delivery. Tap a button below.',
      hi: 'नमस्ते {{1}}, कृपया अपने कैश ऑन डिलीवरी ऑर्डर {{2}} की पुष्टि करें। डिलीवरी पर {{3}} देने होंगे। नीचे बटन दबाएँ।',
    },
    quickReplies: { en: ['Yes, confirm', 'No, cancel'], hi: ['हाँ, पुष्टि करें', 'नहीं, रद्द करें'] },
  },
  cod_confirmed: {
    name: 'cod_confirmed',
    category: 'UTILITY',
    params: ['order number'],
    body: {
      en: 'Thank you! Your order {{1}} is confirmed. We will share tracking details once it ships.',
      hi: 'धन्यवाद! आपका ऑर्डर {{1}} पुष्ट हो गया है। भेजने पर हम ट्रैकिंग की जानकारी देंगे।',
    },
  },
  order_shipped: {
    name: 'order_shipped',
    category: 'UTILITY',
    params: ['customer first name', 'order number', 'courier name', 'tracking number'],
    body: {
      en: 'Hi {{1}}, your order {{2}} is on its way with {{3}}. Tracking number: {{4}}.',
      hi: 'नमस्ते {{1}}, आपका ऑर्डर {{2}} {{3}} से रवाना हो गया है। ट्रैकिंग नंबर: {{4}}।',
    },
    urlButton: { en: 'Track order', hi: 'ऑर्डर ट्रैक करें', path: '/track' },
  },
  order_delivered: {
    name: 'order_delivered',
    category: 'UTILITY',
    params: ['order number'],
    body: {
      en: 'Your order {{1}} has been delivered. Thank you for choosing Varidhi Naturals!',
      hi: 'आपका ऑर्डर {{1}} डिलीवर हो गया है। वारिधि नैचुरल्स चुनने के लिए धन्यवाद!',
    },
  },
  order_cancelled: {
    name: 'order_cancelled',
    category: 'UTILITY',
    params: ['order number'],
    body: {
      en: 'Your order {{1}} has been cancelled. If you paid online, the refund will reach your account in 5 to 7 working days.',
      hi: 'आपका ऑर्डर {{1}} रद्द कर दिया गया है। अगर आपने ऑनलाइन भुगतान किया था, तो पैसे 5 से 7 कार्य दिवस में वापस आ जाएँगे।',
    },
  },
  review_request: {
    name: 'review_request',
    category: 'MARKETING',
    params: ['customer first name', 'product name'],
    body: {
      en: 'Hi {{1}}, how are you finding {{2}}? A short review helps other families choose. Reply STOP to opt out.',
      hi: 'नमस्ते {{1}}, {{2}} आपको कैसा लगा? एक छोटा रिव्यू दूसरे परिवारों को चुनने में मदद करता है। बंद करने के लिए STOP लिखें।',
    },
    urlButton: { en: 'Write a review', hi: 'रिव्यू लिखें', path: '/account/reviews/{{1}}' },
  },
  reorder_reminder: {
    name: 'reorder_reminder',
    category: 'MARKETING',
    params: ['customer first name', 'product name'],
    body: {
      en: 'Hi {{1}}, running low on {{2}}? Order again in one tap from your account. Reply STOP to opt out.',
      hi: 'नमस्ते {{1}}, क्या {{2}} ख़त्म होने वाला है? अपने अकाउंट से एक टैप में फिर से ऑर्डर करें। बंद करने के लिए STOP लिखें।',
    },
    urlButton: { en: 'Order again', hi: 'फिर से ऑर्डर करें', path: '/account/orders' },
  },
  abandoned_cart: {
    name: 'abandoned_cart',
    category: 'MARKETING',
    params: ['customer first name', 'item summary, e.g. "Jaggery Powder and 2 more"'],
    body: {
      en: 'Hi {{1}}, you left {{2}} in your cart. It is saved for you whenever you are ready. Reply STOP to opt out.',
      hi: 'नमस्ते {{1}}, आपके कार्ट में {{2}} रखा है। जब चाहें ऑर्डर पूरा करें, यह आपके लिए सेव है। बंद करने के लिए STOP लिखें।',
    },
    urlButton: { en: 'View cart', hi: 'कार्ट देखें', path: '/cart' },
  },
} as const satisfies Record<string, TemplateDef>;

export type TemplateName = keyof typeof TEMPLATES;

/** Quick-reply payloads for COD confirmation; the inbound webhook parses these. */
export const codPayload = (answer: 'YES' | 'NO', orderId: string) => `COD_${answer}:${orderId}`;
export function parseCodPayload(p: string | null): { answer: 'YES' | 'NO'; orderId: string } | null {
  const m = p?.match(/^COD_(YES|NO):([\w-]+)$/);
  return m ? { answer: m[1] as 'YES' | 'NO', orderId: m[2]! } : null;
}

/** Fill {{n}} placeholders (used for logs, email fallbacks and tests). */
export const renderTemplate = (body: string, params: string[]) => body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params[Number(n) - 1] ?? '');
