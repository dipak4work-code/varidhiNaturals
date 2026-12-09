import 'server-only';

/** Sends a one-time code by SMS. Implementations: console (dev), msg91 (prod). */
export interface OtpProvider {
  readonly name: string;
  send(phoneE164: string, code: string): Promise<void>;
}

class ConsoleOtpProvider implements OtpProvider {
  readonly name = 'console';
  async send(phoneE164: string, code: string): Promise<void> {
    console.info(`[otp:console] ${phoneE164} → ${code}`);
  }
}

class Msg91OtpProvider implements OtpProvider {
  readonly name = 'msg91';
  async send(phoneE164: string, code: string): Promise<void> {
    const authkey = process.env.MSG91_AUTH_KEY;
    const templateId = process.env.MSG91_TEMPLATE_ID;
    if (!authkey || !templateId) throw new Error('MSG91 is not configured');
    const res = await fetch('https://control.msg91.com/api/v5/flow', {
      method: 'POST',
      headers: { authkey, 'content-type': 'application/json' },
      body: JSON.stringify({ template_id: templateId, recipients: [{ mobiles: phoneE164.replace('+', ''), otp: code }] }),
    });
    if (!res.ok) throw new Error(`MSG91 send failed: ${res.status}`);
  }
}

let instance: OtpProvider | undefined;
export function getOtpProvider(): OtpProvider {
  if (!instance) instance = process.env.OTP_PROVIDER === 'msg91' ? new Msg91OtpProvider() : new ConsoleOtpProvider();
  return instance;
}

/** Tests can swap the provider. */
export function setOtpProvider(p: OtpProvider): void {
  instance = p;
}
