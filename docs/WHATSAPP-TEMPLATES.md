# WhatsApp message templates

_Generated from `src/server/messaging/templates.ts` by `pnpm docs:templates`. Do not edit by hand._

Submit each template to Meta through the WhatsApp BSP with **exactly** the name, category, language, body and buttons below.
Create every template twice: language **English (en)** and **Hindi (hi)**, same name. `{{n}}` are body variables;
Meta asks for a sample value for each one when you submit.

Messages are only sent to customers who ticked the WhatsApp opt-in at checkout. Marketing templates end with an
opt-out line; replying STOP turns all WhatsApp messages off for that number (START turns them back on).

| Template | Category | Variables |
|---|---|---|
| `order_placed` | UTILITY | 3 |
| `cod_confirm` | UTILITY | 3 |
| `cod_confirmed` | UTILITY | 1 |
| `order_shipped` | UTILITY | 4 |
| `order_delivered` | UTILITY | 1 |
| `order_cancelled` | UTILITY | 1 |
| `review_request` | MARKETING | 2 |
| `reorder_reminder` | MARKETING | 2 |
| `abandoned_cart` | MARKETING | 2 |

## `order_placed`

**Category:** UTILITY

**Variables:**

- `{{1}}`: customer first name
- `{{2}}`: order number
- `{{3}}`: order total (e.g. ₹480)

**Body (en):**

```text
Hi {{1}}, thank you for your order {{2}} of {{3}} with Varidhi Naturals. We will pack it soon and send you the tracking details.
```

**URL button (en):** "View order" → static URL `https://<your-domain>/track`

**Body (hi):**

```text
नमस्ते {{1}}, वारिधि नैचुरल्स से ऑर्डर {{2}} ({{3}}) के लिए धन्यवाद। हम जल्द ही इसे पैक करके ट्रैकिंग की जानकारी भेजेंगे।
```

**URL button (hi):** "ऑर्डर देखें" → static URL `https://<your-domain>/hi/track`

## `cod_confirm`

**Category:** UTILITY

**Variables:**

- `{{1}}`: customer first name
- `{{2}}`: order number
- `{{3}}`: amount to pay on delivery

**Body (en):**

```text
Hi {{1}}, please confirm your cash on delivery order {{2}}. You will pay {{3}} on delivery. Tap a button below.
```

**Quick-reply buttons (en):** "Yes, confirm", "No, cancel"

**Body (hi):**

```text
नमस्ते {{1}}, कृपया अपने कैश ऑन डिलीवरी ऑर्डर {{2}} की पुष्टि करें। डिलीवरी पर {{3}} देने होंगे। नीचे बटन दबाएँ।
```

**Quick-reply buttons (hi):** "हाँ, पुष्टि करें", "नहीं, रद्द करें"

## `cod_confirmed`

**Category:** UTILITY

**Variables:**

- `{{1}}`: order number

**Body (en):**

```text
Thank you! Your order {{1}} is confirmed. We will share tracking details once it ships.
```

**Body (hi):**

```text
धन्यवाद! आपका ऑर्डर {{1}} पुष्ट हो गया है। भेजने पर हम ट्रैकिंग की जानकारी देंगे।
```

## `order_shipped`

**Category:** UTILITY

**Variables:**

- `{{1}}`: customer first name
- `{{2}}`: order number
- `{{3}}`: courier name
- `{{4}}`: tracking number

**Body (en):**

```text
Hi {{1}}, your order {{2}} is on its way with {{3}}. Tracking number: {{4}}.
```

**URL button (en):** "Track order" → static URL `https://<your-domain>/track`

**Body (hi):**

```text
नमस्ते {{1}}, आपका ऑर्डर {{2}} {{3}} से रवाना हो गया है। ट्रैकिंग नंबर: {{4}}।
```

**URL button (hi):** "ऑर्डर ट्रैक करें" → static URL `https://<your-domain>/hi/track`

## `order_delivered`

**Category:** UTILITY

**Variables:**

- `{{1}}`: order number

**Body (en):**

```text
Your order {{1}} has been delivered. Thank you for choosing Varidhi Naturals!
```

**Body (hi):**

```text
आपका ऑर्डर {{1}} डिलीवर हो गया है। वारिधि नैचुरल्स चुनने के लिए धन्यवाद!
```

## `order_cancelled`

**Category:** UTILITY

**Variables:**

- `{{1}}`: order number

**Body (en):**

```text
Your order {{1}} has been cancelled. If you paid online, the refund will reach your account in 5 to 7 working days.
```

**Body (hi):**

```text
आपका ऑर्डर {{1}} रद्द कर दिया गया है। अगर आपने ऑनलाइन भुगतान किया था, तो पैसे 5 से 7 कार्य दिवस में वापस आ जाएँगे।
```

## `review_request`

**Category:** MARKETING

**Variables:**

- `{{1}}`: customer first name
- `{{2}}`: product name

**Body (en):**

```text
Hi {{1}}, how are you finding {{2}}? A short review helps other families choose. Reply STOP to opt out.
```

**URL button (en):** "Write a review" → dynamic URL `https://<your-domain>/account/reviews/{{1}}`

**Body (hi):**

```text
नमस्ते {{1}}, {{2}} आपको कैसा लगा? एक छोटा रिव्यू दूसरे परिवारों को चुनने में मदद करता है। बंद करने के लिए STOP लिखें।
```

**URL button (hi):** "रिव्यू लिखें" → dynamic URL `https://<your-domain>/hi/account/reviews/{{1}}`

## `reorder_reminder`

**Category:** MARKETING

**Variables:**

- `{{1}}`: customer first name
- `{{2}}`: product name

**Body (en):**

```text
Hi {{1}}, running low on {{2}}? Order again in one tap from your account. Reply STOP to opt out.
```

**URL button (en):** "Order again" → static URL `https://<your-domain>/account/orders`

**Body (hi):**

```text
नमस्ते {{1}}, क्या {{2}} ख़त्म होने वाला है? अपने अकाउंट से एक टैप में फिर से ऑर्डर करें। बंद करने के लिए STOP लिखें।
```

**URL button (hi):** "फिर से ऑर्डर करें" → static URL `https://<your-domain>/hi/account/orders`

## `abandoned_cart`

**Category:** MARKETING

**Variables:**

- `{{1}}`: customer first name
- `{{2}}`: item summary, e.g. "Jaggery Powder and 2 more"

**Body (en):**

```text
Hi {{1}}, you left {{2}} in your cart. It is saved for you whenever you are ready. Reply STOP to opt out.
```

**URL button (en):** "View cart" → static URL `https://<your-domain>/cart`

**Body (hi):**

```text
नमस्ते {{1}}, आपके कार्ट में {{2}} रखा है। जब चाहें ऑर्डर पूरा करें, यह आपके लिए सेव है। बंद करने के लिए STOP लिखें।
```

**URL button (hi):** "कार्ट देखें" → static URL `https://<your-domain>/hi/cart`
