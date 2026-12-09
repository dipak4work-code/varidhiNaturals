import 'server-only';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Transactional email (owner alerts, order confirmations). `resend` in production; console in dev/test. */
export interface EmailProvider {
  readonly name: string;
  send(msg: EmailMessage): Promise<{ id: string }>;
}

export class ConsoleEmail implements EmailProvider {
  readonly name = 'console';
  readonly sent: EmailMessage[] = [];
  async send(msg: EmailMessage) {
    this.sent.push(msg);
    if (process.env.NODE_ENV !== 'test') console.info(`[email:console] → ${msg.to} "${msg.subject}"\n${msg.text}`);
    return { id: `console-${this.sent.length}` };
  }
}

class ResendEmail implements EmailProvider {
  readonly name = 'resend';
  async send(msg: EmailMessage) {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!key || !from) throw new Error('RESEND_API_KEY / EMAIL_FROM not set');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    return { id: ((await res.json()) as { id: string }).id };
  }
}

let instance: EmailProvider | undefined;
export function getEmail(): EmailProvider {
  instance ??= process.env.EMAIL_PROVIDER === 'resend' ? new ResendEmail() : new ConsoleEmail();
  return instance;
}
export function setEmail(p: EmailProvider | undefined): void {
  instance = p;
}
