'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/components/ui/cn';
import { submitBulkEnquiry, type BulkState } from './actions';

const input = 'mt-1.5 block w-full rounded-xl border bg-paper px-4 text-base focus:border-leaf-900 focus:outline-none';

export function BulkForm() {
  const t = useTranslations('bulk');
  const te = useTranslations('errors');
  const [state, action, pending] = useActionState<BulkState, FormData>(submitBulkEnquiry, { status: 'idle' });

  if (state.status === 'ok') {
    return (
      <p role="status" className="mt-8 flex gap-3 rounded-card bg-lime-500/25 p-5 text-lead text-leaf-950">
        <Icon name="check" className="mt-1 shrink-0" />
        {t('success')}
      </p>
    );
  }

  const bad = (f: string) => state.fields?.includes(f);
  const v = (f: string) => state.values?.[f] ?? '';
  const field = (name: string, opts: { required?: boolean; type?: string; inputMode?: 'numeric' | 'email' | 'text'; autoComplete?: string; hint?: string; textarea?: boolean }) => (
    <label className="block">
      <span className="font-semibold">{t(name as 'name')}</span>
      {opts.textarea ? (
        <textarea name={name} defaultValue={v(name)} rows={4} aria-invalid={bad(name) || undefined} className={cn(input, 'py-3', bad(name) ? 'border-[#b34700]' : 'border-line')} />
      ) : (
        <input
          name={name}
          type={opts.type ?? 'text'}
          inputMode={opts.inputMode}
          autoComplete={opts.autoComplete}
          required={opts.required}
          defaultValue={v(name)}
          aria-invalid={bad(name) || undefined}
          aria-describedby={opts.hint ? `${name}-hint` : undefined}
          className={cn(input, 'h-12', bad(name) ? 'border-[#b34700]' : 'border-line')}
        />
      )}
      {opts.hint ? <span id={`${name}-hint`} className="mt-1 block text-sm text-ink-muted">{opts.hint}</span> : null}
    </label>
  );

  return (
    <form action={action} className="mt-8 grid gap-5 sm:grid-cols-2" noValidate>
      {field('name', { required: true, autoComplete: 'name' })}
      {field('phone', { required: true, type: 'tel', inputMode: 'numeric', autoComplete: 'tel-national' })}
      {field('email', { type: 'email', autoComplete: 'email' })}
      {field('business', { autoComplete: 'organization' })}
      {field('city', { required: true, autoComplete: 'address-level2' })}
      {field('quantity', { required: true, hint: t('quantityHint') })}
      <div className="sm:col-span-2">{field('products', { required: true })}</div>
      <div className="sm:col-span-2">{field('message', { textarea: true })}</div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      {state.status === 'error' ? (
        <p role="alert" className="rounded-xl bg-saffron-500/12 px-4 py-3 font-semibold text-[#8a3b00] sm:col-span-2">
          {state.error === 'enquiry.invalid' ? t('errorFields') : state.error === 'rateLimited' ? t('rateLimited') : te('generic')}
        </p>
      ) : null}
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" disabled={pending}>{pending ? '…' : t('submit')}</Button>
      </div>
    </form>
  );
}
