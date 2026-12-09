import { describe, expect, it } from 'vitest';
import { whatsappOrderText } from '@/lib/whatsapp-order';

const labels = {
  intro: 'Hello, I would like to order:', subtotal: 'Subtotal', coupon: 'Coupon', delivery: 'Delivery', deliveryFree: 'Free',
  deliveryToConfirm: 'to be confirmed', total: 'Total', pincode: 'My pincode', outro: 'Please confirm.',
};

describe('WhatsApp order message', () => {
  it('lists lines and totals; delivery to be confirmed without a pincode', () => {
    const text = whatsappOrderText({
      lines: [{ name: 'Jaggery Powder', label: '1 kg', qty: 2, lineTotalPaise: 37000 }, { name: 'Chai Swap Kit', qty: 1, lineTotalPaise: 26900 }],
      subtotalPaise: 63900, discountPaise: 0, deliveryFeePaise: null, totalPaise: 63900, labels,
    });
    expect(text).toContain('• Jaggery Powder (1 kg) × 2 = ₹370');
    expect(text).toContain('• Chai Swap Kit × 1 = ₹269');
    expect(text).toContain('Delivery: to be confirmed');
    expect(text).toContain('Total: ₹639 + delivery');
    expect(text).not.toContain('My pincode');
    expect(text.startsWith('Hello, I would like to order:')).toBe(true);
    expect(text.endsWith('Please confirm.')).toBe(true);
  });

  it('with pincode, coupon and free delivery', () => {
    const text = whatsappOrderText({
      lines: [{ name: 'Family Monthly Pack', qty: 1, lineTotalPaise: 78900 }],
      subtotalPaise: 78900, discountPaise: 5000, couponCode: 'TEST10', deliveryFeePaise: 0, totalPaise: 73900, pincode: '313001', labels,
    });
    expect(text).toContain('Coupon TEST10: −₹50');
    expect(text).toContain('Delivery: Free');
    expect(text).toContain('Total: ₹739\n');
    expect(text).toContain('My pincode: 313001');
  });
});
