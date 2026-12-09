import 'server-only';
import { db } from '../db';
import { DomainError, type Actor } from '../actor';
import { audit } from '../audit';
import { getEmail } from '../providers/email';
import { getWhatsApp, type TemplateLanguage } from '../providers/messaging';
import { codPayload, parseCodPayload, TEMPLATES, type TemplateName } from '../messaging/templates';
import { applyTransition } from './order.service';
import { enqueueJob } from './job-queue';

/** Active WhatsApp consent for this phone (latest opt-in not revoked). */
export async function hasWhatsAppOptIn(phone: string): Promise<boolean> {
  return (await db.whatsAppOptIn.count({ where: { phone, revokedAt: null } })) > 0;
}

export async function setWhatsAppOptIn(phone: string, optedIn: boolean, source: string, userId?: string | null) {
  if (optedIn) {
    if (!(await hasWhatsAppOptIn(phone))) await db.whatsAppOptIn.create({ data: { phone, userId: userId ?? null, source } });
  } else {
    await db.whatsAppOptIn.updateMany({ where: { phone, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}

const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/**
 * Send a WhatsApp template to a customer — only with active opt-in (spec), at most once per (order, template):
 * a job retry after a partial failure never double-sends. Every attempt is written to MessageLog.
 * Throws on provider failure so the job retries.
 */
export async function sendWhatsApp(input: {
  to: string;
  template: TemplateName;
  locale: string;
  params: string[];
  orderId?: string | null;
  quickReplyPayloads?: string[];
  urlButtonParam?: string;
  /** Extra key for dedupe when one order legitimately gets the same template twice (not used yet). */
  once?: boolean;
}): Promise<'SENT' | 'SKIPPED_NO_OPTIN' | 'ALREADY_SENT'> {
  const once = input.once ?? true;
  if (once && input.orderId) {
    const prior = await db.messageLog.count({ where: { orderId: input.orderId, template: input.template, channel: 'WHATSAPP', status: 'SENT' } });
    if (prior) return 'ALREADY_SENT';
  }
  if (!(await hasWhatsAppOptIn(input.to))) {
    await db.messageLog.create({ data: { channel: 'WHATSAPP', to: input.to, template: input.template, orderId: input.orderId ?? null, status: 'SKIPPED_NO_OPTIN' } });
    return 'SKIPPED_NO_OPTIN';
  }
  const language: TemplateLanguage = input.locale === 'hi' ? 'hi' : 'en';
  try {
    const { providerMessageId } = await getWhatsApp().sendTemplate({
      to: input.to, template: TEMPLATES[input.template].name, language, bodyParams: input.params,
      quickReplyPayloads: input.quickReplyPayloads, urlButtonParam: input.urlButtonParam,
    });
    await db.messageLog.create({ data: { channel: 'WHATSAPP', to: input.to, template: input.template, orderId: input.orderId ?? null, status: 'SENT', providerMessageId } });
    return 'SENT';
  } catch (e) {
    await db.messageLog.create({ data: { channel: 'WHATSAPP', to: input.to, template: input.template, orderId: input.orderId ?? null, status: 'FAILED', error: String(e).slice(0, 500) } });
    throw e;
  }
}

/** Email, also logged and at most once per (order, template). */
export async function sendEmail(input: { to: string; template: string; subject: string; text: string; orderId?: string | null }) {
  if (input.orderId) {
    const prior = await db.messageLog.count({ where: { orderId: input.orderId, template: input.template, channel: 'EMAIL', status: 'SENT' } });
    if (prior) return 'ALREADY_SENT' as const;
  }
  try {
    const { id } = await getEmail().send({ to: input.to, subject: input.subject, text: input.text });
    await db.messageLog.create({ data: { channel: 'EMAIL', to: input.to, template: input.template, orderId: input.orderId ?? null, status: 'SENT', providerMessageId: id } });
    return 'SENT' as const;
  } catch (e) {
    await db.messageLog.create({ data: { channel: 'EMAIL', to: input.to, template: input.template, orderId: input.orderId ?? null, status: 'FAILED', error: String(e).slice(0, 500) } });
    throw e;
  }
}

/** Alert the owner (OWNER_ALERT_EMAIL). Without an address the alert is logged to the console only. */
export async function sendOwnerAlert(template: string, subject: string, lines: string[], orderId?: string | null) {
  const to = process.env.OWNER_ALERT_EMAIL;
  const text = [...lines, '', `— ${siteUrl()}`].join('\n');
  if (!to) {
    if (process.env.NODE_ENV !== 'test') console.warn(`[owner-alert] OWNER_ALERT_EMAIL not set. ${subject}\n${text}`);
    return 'SKIPPED' as const;
  }
  return sendEmail({ to, template, subject: `[Varidhi] ${subject}`, text, orderId });
}

const firstName = (name: string | undefined | null) => (name ?? '').trim().split(/\s+/)[0] || 'there';
export { codPayload, firstName, siteUrl };

// `` does not work after Devanagari letters, so a reply word must be followed by end, space or punctuation.
const END = String.raw`(?=$|[\s.,!?।])`;
const YES = new RegExp(`^(yes|y|haan|haa|han|ha|ji|confirm|हाँ|हां|हा|जी)${END}`, 'i');
const NO = new RegExp(`^(no|n|nahi|nahin|cancel|नहीं|नही|ना)${END}`, 'i');
const STOP = new RegExp(`^(stop|unsubscribe|बंद)${END}`, 'i');
const START = new RegExp(`^(start|subscribe)${END}`, 'i');

/**
 * Inbound WhatsApp webhook: COD confirmation (button payload, or a plain "yes"/"no" for the customer's latest
 * unconfirmed COD order), STOP/START opt-out handling. De-duplicated by provider message id.
 */
export async function handleInboundWhatsApp(rawBody: string, headers: Headers): Promise<{ handled: number }> {
  const messages = getWhatsApp().parseInbound(rawBody, headers);
  if (!messages) throw new DomainError('webhook.badSignature');
  const actor: Actor = { kind: 'WEBHOOK', provider: 'whatsapp' };
  let handled = 0;
  for (const m of messages) {
    const inserted = await db.webhookEvent.createMany({
      data: [{ provider: 'whatsapp', eventId: m.providerMessageId, type: m.buttonPayload ? 'button' : 'text', payload: { from: m.from, text: m.text, payload: m.buttonPayload } }],
      skipDuplicates: true,
    });
    if (inserted.count === 0) continue;
    const text = (m.text ?? '').trim();

    if (STOP.test(text)) {
      await setWhatsAppOptIn(m.from, false, 'whatsapp_reply');
      await audit(actor, 'whatsapp.optOut', 'WhatsAppOptIn', m.from);
    } else if (START.test(text)) {
      await setWhatsAppOptIn(m.from, true, 'whatsapp_reply');
      await audit(actor, 'whatsapp.optIn', 'WhatsAppOptIn', m.from);
    } else {
      const fromButton = parseCodPayload(m.buttonPayload);
      const answer = fromButton?.answer ?? (YES.test(text) ? 'YES' : NO.test(text) ? 'NO' : null);
      if (answer) await answerCodConfirmation(actor, m.from, answer, fromButton?.orderId ?? null);
    }
    await db.webhookEvent.updateMany({ where: { provider: 'whatsapp', eventId: m.providerMessageId }, data: { processedAt: new Date() } });
    handled++;
  }
  return { handled };
}

/** Customer's YES confirms (PLACED → CONFIRMED), NO cancels. Only their own PLACED, unconfirmed COD order. */
async function answerCodConfirmation(actor: Actor, phone: string, answer: 'YES' | 'NO', orderId: string | null) {
  const order = await db.order.findFirst({
    where: { phone, paymentMethod: 'COD', status: 'PLACED', codConfirmedAt: null, ...(orderId ? { id: orderId } : {}) },
    orderBy: { createdAt: 'desc' },
  });
  if (!order) return;
  await db.$transaction(async (tx) => {
    if (answer === 'YES') {
      await tx.order.update({ where: { id: order.id }, data: { codConfirmedAt: new Date() } });
      await applyTransition(tx, actor, order.id, 'CONFIRMED', { note: 'Customer confirmed on WhatsApp' });
      await enqueueJob('whatsapp.codConfirmed', { orderId: order.id }, { dedupeKey: `cod.confirmed:${order.id}` }, tx);
    } else {
      await applyTransition(tx, actor, order.id, 'CANCELLED', { note: 'Customer declined on WhatsApp' });
    }
  });
}
