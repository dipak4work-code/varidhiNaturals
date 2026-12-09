import 'server-only';
import { randomBytes, timingSafeEqual } from 'node:crypto';

export interface Serviceability {
  serviceable: boolean;
  codAvailable: boolean;
  etaDays: { min: number; max: number } | null;
  courier?: string;
}

export interface ShipmentRequest {
  orderNumber: string;
  orderDate: Date;
  paymentMethod: 'COD' | 'Prepaid';
  pickupPincode: string;
  customer: { name: string; phone: string; email: string | null; line1: string; line2: string | null; city: string; state: string; pincode: string };
  items: Array<{ name: string; sku: string; units: number; sellingPricePaise: number; hsn: string }>;
  subTotalPaise: number; // amount the courier collects for COD (grand total)
  parcel: { lengthCm: number; breadthCm: number; heightCm: number; weightGrams: number };
}

export interface ShipmentResult {
  providerOrderId: string;
  shipmentId: string;
  awb: string | null;
  courier: string | null;
  trackingUrl: string | null;
}

/** Normalised courier status; mapped onto order statuses by shipping.service. */
export type CourierStatus = 'SHIPPED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'RTO' | 'CANCELLED' | 'OTHER';

export interface TrackingUpdate {
  awb: string;
  status: CourierStatus;
  rawStatus: string;
  at: string; // provider timestamp as sent
  eventKey: string; // stable id for de-duplication
  scans: Array<{ at: string; activity: string; location: string }>;
}

/**
 * Courier integration (Shiprocket in production; mock in dev/test).
 * NOTE: Shiprocket rejects webhook URLs containing "shiprocket", "kartrocket", "sr" or "kr", so our route is /api/webhooks/courier.
 */
export interface ShippingProvider {
  readonly name: 'shiprocket' | 'mock';
  checkServiceability(pincode: string, opts: { weightGrams: number; cod: boolean; pickupPincode?: string }): Promise<Serviceability>;
  createShipment(req: ShipmentRequest): Promise<ShipmentResult>;
  /** Verify and normalise a tracking webhook. Returns null if the request is not authentic. */
  parseWebhook(rawBody: string, headers: Headers): TrackingUpdate | null;
  trackingUrl(awb: string): string;
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Shiprocket's free-text statuses → our normalised status. */
export function normaliseCourierStatus(raw: string): CourierStatus {
  const s = raw.trim().toUpperCase().replace(/[_-]+/g, ' ');
  if (s.startsWith('RTO')) return 'RTO';
  if (s === 'DELIVERED') return 'DELIVERED';
  if (s.includes('OUT FOR DELIVERY')) return 'OUT_FOR_DELIVERY';
  if (s.includes('CANCEL')) return 'CANCELLED';
  if (s.includes('PICKUP')) return 'OTHER'; // pickup scheduled / out for pickup / pickup exception: not yet with the courier
  if (['PICKED UP', 'SHIPPED', 'IN TRANSIT', 'REACHED'].some((k) => s.includes(k))) return 'SHIPPED';
  return 'OTHER';
}

interface WebhookBody {
  awb?: string | number;
  current_status?: string;
  shipment_status?: string;
  current_timestamp?: string;
  scans?: Array<{ date?: string; activity?: string; location?: string }>;
}

function parseBody(rawBody: string): TrackingUpdate | null {
  let body: WebhookBody;
  try {
    body = JSON.parse(rawBody) as WebhookBody;
  } catch {
    return null;
  }
  const awb = body.awb !== undefined ? String(body.awb) : '';
  const rawStatus = body.current_status ?? body.shipment_status ?? '';
  if (!awb || !rawStatus) return null;
  const at = body.current_timestamp ?? '';
  return {
    awb,
    status: normaliseCourierStatus(rawStatus),
    rawStatus,
    at,
    eventKey: `${awb}:${rawStatus}:${at}`,
    scans: (body.scans ?? []).map((x) => ({ at: x.date ?? '', activity: x.activity ?? '', location: x.location ?? '' })),
  };
}

const API = 'https://apiv2.shiprocket.in/v1/external';

class ShiprocketProvider implements ShippingProvider {
  readonly name = 'shiprocket' as const;
  private token: { value: string; expires: number } | null = null;

  private env(name: string) {
    const v = process.env[name];
    if (!v) throw new Error(`${name} is not set`);
    return v;
  }

  /** Tokens are valid ~10 days; refresh after 8. */
  private async auth(): Promise<string> {
    if (this.token && this.token.expires > Date.now()) return this.token.value;
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: this.env('SHIPROCKET_EMAIL'), password: this.env('SHIPROCKET_PASSWORD') }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Shiprocket auth failed: ${res.status}`);
    const { token } = (await res.json()) as { token: string };
    this.token = { value: token, expires: Date.now() + 8 * 86_400_000 };
    return token;
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${await this.auth()}`, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 401) this.token = null;
    if (!res.ok) throw new Error(`Shiprocket ${path} failed: ${res.status} ${(await res.text()).slice(0, 500)}`);
    return (await res.json()) as T;
  }

  async checkServiceability(pincode: string, opts: { weightGrams: number; cod: boolean; pickupPincode?: string }): Promise<Serviceability> {
    const q = new URLSearchParams({
      pickup_postcode: opts.pickupPincode ?? '313001',
      delivery_postcode: pincode,
      weight: String(Math.max(0.1, opts.weightGrams / 1000)),
      cod: opts.cod ? '1' : '0',
    });
    type Resp = { data?: { available_courier_companies?: Array<{ cod: number; estimated_delivery_days?: string; courier_name?: string }> } };
    const body = await this.call<Resp>(`/courier/serviceability/?${q}`);
    const list = body.data?.available_courier_companies ?? [];
    if (!list.length) return { serviceable: false, codAvailable: false, etaDays: null };
    const days = list.map((c) => Number(c.estimated_delivery_days)).filter((n) => Number.isFinite(n) && n > 0);
    return {
      serviceable: true,
      codAvailable: list.some((c) => c.cod === 1),
      etaDays: days.length ? { min: Math.min(...days), max: Math.max(...days) } : null,
      courier: list[0]?.courier_name,
    };
  }

  async createShipment(r: ShipmentRequest): Promise<ShipmentResult> {
    const [first, ...rest] = r.customer.name.trim().split(/\s+/);
    type Created = { order_id: number; shipment_id: number; awb_code?: string; courier_name?: string };
    const created = await this.call<Created>('/orders/create/adhoc', {
      method: 'POST',
      body: JSON.stringify({
        order_id: r.orderNumber,
        order_date: r.orderDate.toISOString().slice(0, 16).replace('T', ' '),
        pickup_location: this.env('SHIPROCKET_PICKUP_LOCATION'),
        billing_customer_name: first,
        billing_last_name: rest.join(' ') || '.',
        billing_address: r.customer.line1,
        billing_address_2: r.customer.line2 ?? '',
        billing_city: r.customer.city,
        billing_pincode: r.customer.pincode,
        billing_state: r.customer.state,
        billing_country: 'India',
        billing_email: r.customer.email ?? '',
        billing_phone: r.customer.phone.replace(/^\+91/, ''),
        shipping_is_billing: true,
        order_items: r.items.map((i) => ({ name: i.name, sku: i.sku, units: i.units, selling_price: (i.sellingPricePaise / 100).toFixed(2), hsn: i.hsn })),
        payment_method: r.paymentMethod,
        sub_total: (r.subTotalPaise / 100).toFixed(2),
        length: r.parcel.lengthCm,
        breadth: r.parcel.breadthCm,
        height: r.parcel.heightCm,
        weight: Math.max(0.1, r.parcel.weightGrams / 1000),
      }),
    });
    let awb = created.awb_code || null;
    let courier = created.courier_name || null;
    if (!awb) {
      // Ask Shiprocket to assign the recommended courier. Failure is non-fatal: staff can assign later in the panel.
      try {
        type Assigned = { response?: { data?: { awb_code?: string; courier_name?: string } } };
        const a = await this.call<Assigned>('/courier/assign/awb', { method: 'POST', body: JSON.stringify({ shipment_id: created.shipment_id }) });
        awb = a.response?.data?.awb_code || null;
        courier = a.response?.data?.courier_name || courier;
      } catch (e) {
        console.warn('[shiprocket] AWB assignment failed; assign in the Shiprocket panel', e);
      }
    }
    return { providerOrderId: String(created.order_id), shipmentId: String(created.shipment_id), awb, courier, trackingUrl: awb ? this.trackingUrl(awb) : null };
  }

  parseWebhook(rawBody: string, headers: Headers): TrackingUpdate | null {
    const expected = process.env.SHIPROCKET_WEBHOOK_TOKEN;
    const got = headers.get('x-api-key');
    if (!expected || !got || !safeEqual(got, expected)) return null;
    return parseBody(rawBody);
  }

  trackingUrl(awb: string) {
    return `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
  }
}

export const MOCK_COURIER_TOKEN = 'mock-courier-token';

/** Dev/test mock: every valid pincode is serviceable with COD; ETA by distance from Rajasthan (first digit 3). */
class MockShippingProvider implements ShippingProvider {
  readonly name = 'mock' as const;
  async checkServiceability(pincode: string): Promise<Serviceability> {
    if (!/^[1-9]\d{5}$/.test(pincode) || pincode.startsWith('99')) return { serviceable: false, codAvailable: false, etaDays: null };
    const near = pincode.startsWith('3');
    return { serviceable: true, codAvailable: !pincode.startsWith('79'), etaDays: near ? { min: 2, max: 4 } : { min: 4, max: 7 }, courier: 'Mock Express' };
  }
  async createShipment(r: ShipmentRequest): Promise<ShipmentResult> {
    const awb = `MOCK${randomBytes(5).toString('hex').toUpperCase()}`;
    return { providerOrderId: `mock-${r.orderNumber}`, shipmentId: `mock-ship-${randomBytes(4).toString('hex')}`, awb, courier: 'Mock Express', trackingUrl: this.trackingUrl(awb) };
  }
  parseWebhook(rawBody: string, headers: Headers) {
    const got = headers.get('x-api-key');
    const expected = process.env.SHIPROCKET_WEBHOOK_TOKEN || MOCK_COURIER_TOKEN;
    if (!got || !safeEqual(got, expected)) return null;
    return parseBody(rawBody);
  }
  trackingUrl(awb: string) {
    return `https://example.com/track/${encodeURIComponent(awb)}`;
  }
}

let instance: ShippingProvider | undefined;
export function getShippingProvider(): ShippingProvider {
  instance ??= process.env.SHIPPING_PROVIDER === 'shiprocket' ? new ShiprocketProvider() : new MockShippingProvider();
  return instance;
}
export function setShippingProvider(p: ShippingProvider | undefined): void {
  instance = p;
}
