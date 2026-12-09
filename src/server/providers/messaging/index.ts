import 'server-only';
import { randomBytes, timingSafeEqual } from 'node:crypto';

export type TemplateLanguage = 'en' | 'hi';

export interface TemplateMessage {
  to: string; // E.164
  template: string; // approved template name, e.g. "order_placed"
  language: TemplateLanguage;
  bodyParams: string[]; // {{1}}, {{2}}…
  /** Quick-reply button payloads, in button order (e.g. COD confirm Yes/No). */
  quickReplyPayloads?: string[];
  /** Dynamic suffix for a URL button (e.g. "VN-2026-000123" appended to the template's base URL). */
  urlButtonParam?: string;
}

export interface InboundMessage {
  from: string; // E.164
  text: string | null;
  buttonPayload: string | null;
  providerMessageId: string;
}

/**
 * WhatsApp Business (via a BSP: Interakt / WATI / AiSensy — to be chosen). Only approved templates can start a
 * conversation, so every outbound message is a template. The console provider logs instead of sending.
 */
export interface WhatsAppProvider {
  readonly name: string;
  sendTemplate(msg: TemplateMessage): Promise<{ providerMessageId: string }>;
  /** Verify + normalise an inbound webhook (customer replies). Null when the request is not authentic. */
  parseInbound(rawBody: string, headers: Headers): InboundMessage[] | null;
}

export const MOCK_WHATSAPP_SECRET = 'mock-whatsapp-secret';

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Dev/test: prints messages; keeps the last ones in memory for tests. Inbound body: {from, text?, payload?}. */
export class ConsoleWhatsApp implements WhatsAppProvider {
  readonly name = 'console';
  readonly sent: TemplateMessage[] = [];
  async sendTemplate(msg: TemplateMessage) {
    this.sent.push(msg);
    if (process.env.NODE_ENV !== 'test') console.info(`[whatsapp:console] → ${msg.to} ${msg.template}/${msg.language} ${JSON.stringify(msg.bodyParams)}${msg.quickReplyPayloads ? ` buttons=${msg.quickReplyPayloads.join('|')}` : ''}`);
    return { providerMessageId: `console-${randomBytes(6).toString('hex')}` };
  }
  parseInbound(rawBody: string, headers: Headers) {
    const expected = process.env.WHATSAPP_WEBHOOK_SECRET || MOCK_WHATSAPP_SECRET;
    const got = headers.get('x-webhook-secret');
    if (!got || !safeEqual(got, expected)) return null;
    try {
      const b = JSON.parse(rawBody) as { from?: string; text?: string; payload?: string; id?: string };
      if (!b.from) return null;
      return [{ from: b.from, text: b.text ?? null, buttonPayload: b.payload ?? null, providerMessageId: b.id ?? `in-${randomBytes(6).toString('hex')}` }];
    } catch {
      return null;
    }
  }
}

let instance: WhatsAppProvider | undefined;
export function getWhatsApp(): WhatsAppProvider {
  if (!instance) {
    const p = process.env.MESSAGING_PROVIDER || 'console';
    if (p !== 'console') throw new Error(`MESSAGING_PROVIDER=${p}: the adapter is added once the WhatsApp BSP is chosen (PLAN Questions)`);
    instance = new ConsoleWhatsApp();
  }
  return instance;
}
export function setWhatsApp(p: WhatsAppProvider | undefined): void {
  instance = p;
}
