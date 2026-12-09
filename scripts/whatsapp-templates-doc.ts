/** Regenerates docs/WHATSAPP-TEMPLATES.md from src/server/messaging/templates.ts.  Run: pnpm docs:templates */
import { writeFileSync } from 'node:fs';
import { TEMPLATES, type TemplateDef } from '../src/server/messaging/templates';

const site = 'https://<your-domain>';
const out: string[] = [
  '# WhatsApp message templates',
  '',
  '_Generated from `src/server/messaging/templates.ts` by `pnpm docs:templates`. Do not edit by hand._',
  '',
  'Submit each template to Meta through the WhatsApp BSP with **exactly** the name, category, language, body and buttons below.',
  'Create every template twice: language **English (en)** and **Hindi (hi)**, same name. `{{n}}` are body variables;',
  'Meta asks for a sample value for each one when you submit.',
  '',
  'Messages are only sent to customers who ticked the WhatsApp opt-in at checkout. Marketing templates end with an',
  'opt-out line; replying STOP turns all WhatsApp messages off for that number (START turns them back on).',
  '',
  '| Template | Category | Variables |',
  '|---|---|---|',
  ...Object.values(TEMPLATES as Record<string, TemplateDef>).map((t) => `| \`${t.name}\` | ${t.category} | ${t.params.length} |`),
  '',
];
for (const t of Object.values(TEMPLATES as Record<string, TemplateDef>)) {
  out.push(`## \`${t.name}\``, '', `**Category:** ${t.category}`, '', '**Variables:**', '');
  t.params.forEach((p, i) => out.push(`- \`{{${i + 1}}}\`: ${p}`));
  out.push('');
  for (const lang of ['en', 'hi'] as const) {
    out.push(`**Body (${lang}):**`, '', '```text', t.body[lang], '```', '');
    if (t.quickReplies) out.push(`**Quick-reply buttons (${lang}):** ${t.quickReplies[lang].map((b) => `"${b}"`).join(', ')}`, '');
    if (t.urlButton) {
      const dynamic = t.urlButton.path.includes('{{1}}');
      out.push(`**URL button (${lang}):** "${t.urlButton[lang]}" → ${dynamic ? 'dynamic' : 'static'} URL \`${site}${lang === 'hi' ? '/hi' : ''}${t.urlButton.path}\``, '');
    }
  }
}
writeFileSync('docs/WHATSAPP-TEMPLATES.md', out.join('\n'));
console.log(`Wrote docs/WHATSAPP-TEMPLATES.md (${Object.keys(TEMPLATES).length} templates)`);
