'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition, type ReactNode } from 'react';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useCart } from '@/components/storefront/CartContext';
import { buttonClass } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { Icon } from '@/components/ui/Icon';
import {
  deleteAddressAction, reorderAction, requestDeletionAction, saveAddressAction, setDefaultAddressAction,
  submitReviewAction, subscriptionAction, updateProfileAction,
} from './actions';

type Result = { ok: true } | { ok: false; error: string; details?: Record<string, unknown> };

function useErrors() {
  const te = useTranslations('errors');
  return (r: Result) => (r.ok ? null : te.has(r.error) ? te(r.error, (r.details ?? {}) as Record<string, string | number>) : te('generic'));
}

const inputCls = 'h-12 w-full rounded-xl border border-line bg-paper px-4 text-base focus:border-leaf-900 focus:outline-none';

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children}
      {hint ? <p className="text-sm text-ink-muted">{hint}</p> : null}
    </div>
  );
}

function Status({ error, ok }: { error: string | null; ok?: string | null }) {
  if (error) return <p role="alert" className="text-sm font-semibold text-[#B00020]">{error}</p>;
  if (ok) return <p role="status" className="text-sm font-semibold text-leaf-900">{ok}</p>;
  return null;
}

export function AccountNav({ items }: { items: Array<{ href: string; label: string }> }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Account" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-2">
        {items.map((i) => {
          const active = i.href === '/account' ? pathname === '/account' : pathname.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? 'page' : undefined} className={cn('inline-flex min-h-11 items-center whitespace-nowrap rounded-pill border px-4 font-semibold', active ? 'border-leaf-900 bg-leaf-900 text-paper' : 'border-line text-ink hover:border-leaf-900')}>
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const t = useTranslations('account');
  const err = useErrors();
  const [f, setF] = useState({ name, email });
  const [msg, setMsg] = useState<{ error: string | null; ok: string | null }>({ error: null, ok: null });
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateProfileAction(f);
          setMsg({ error: err(r), ok: r.ok ? t('saved') : null });
        });
      }}
    >
      <Field id="p-name" label={t('name')}><input id="p-name" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} /></Field>
      <Field id="p-email" label={t('email')}><input id="p-email" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={inputCls} /></Field>
      <button type="submit" disabled={pending} className={buttonClass('primary', 'md')}>{t('save')}</button>
      <Status {...msg} />
    </form>
  );
}

export function ReorderButton({ orderNumber }: { orderNumber: string }) {
  const t = useTranslations('account');
  const err = useErrors();
  const router = useRouter();
  const { setCount } = useCart();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        className={buttonClass('add', 'sm')}
        onClick={() =>
          start(async () => {
            const r = await reorderAction(orderNumber);
            if (!r.ok) return setMsg(err(r));
            setCount(r.data.count);
            if (r.data.skipped.length) setMsg(t('reorderSkipped', { items: r.data.skipped.map((s) => s.nameEn).join(', ') }));
            if (r.data.added) router.push('/cart');
          })
        }
      >
        <Icon name="cart" size={18} /> {t('reorder')}
      </button>
      {msg ? <p role="status" className="mt-1 text-sm text-earth-600">{msg}</p> : null}
    </div>
  );
}

export interface AddressRow {
  id: string; name: string; phone: string; line1: string; line2: string | null; landmark: string | null;
  pincode: string; city: string; state: string; stateCode: string; isDefault: boolean;
}

function AddressForm({ initial, states, onDone }: { initial: Partial<AddressRow> | null; states: Array<{ code: string; name: string }>; onDone: () => void }) {
  const t = useTranslations('account');
  const tc = useTranslations('checkout');
  const err = useErrors();
  const router = useRouter();
  const [f, setF] = useState({
    name: initial?.name ?? '', phone: initial?.phone?.replace(/^\+91/, '') ?? '', line1: initial?.line1 ?? '', line2: initial?.line2 ?? '',
    landmark: initial?.landmark ?? '', pincode: initial?.pincode ?? '', city: initial?.city ?? '', stateCode: initial?.stateCode ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="space-y-4 rounded-card border border-line bg-paper p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveAddressAction({ ...f, id: initial?.id });
          if (!r.ok) return setError(err(r));
          onDone();
          router.refresh();
        });
      }}
    >
      <Field id="a-name" label={tc('name')}><input id="a-name" required autoComplete="name" value={f.name} onChange={set('name')} className={inputCls} /></Field>
      <Field id="a-phone" label={tc('phone')}><input id="a-phone" required type="tel" inputMode="numeric" value={f.phone} onChange={set('phone')} className={inputCls} /></Field>
      <Field id="a-pin" label={tc('pincode')}><input id="a-pin" required inputMode="numeric" maxLength={6} value={f.pincode} onChange={set('pincode')} className={cn(inputCls, 'max-w-48')} /></Field>
      <Field id="a-line1" label={tc('line1')}><input id="a-line1" required value={f.line1} onChange={set('line1')} className={inputCls} /></Field>
      <Field id="a-line2" label={tc('line2')}><input id="a-line2" value={f.line2} onChange={set('line2')} className={inputCls} /></Field>
      <Field id="a-landmark" label={tc('landmark')}><input id="a-landmark" value={f.landmark} onChange={set('landmark')} className={inputCls} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="a-city" label={tc('city')}><input id="a-city" required value={f.city} onChange={set('city')} className={inputCls} /></Field>
        <Field id="a-state" label={tc('state')}>
          <select id="a-state" required value={f.stateCode} onChange={set('stateCode')} className={inputCls}>
            <option value="">{tc('chooseState')}</option>
            {states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
        </Field>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass('primary', 'md')}>{t('save')}</button>
        <button type="button" onClick={onDone} className={buttonClass('ghost', 'md')}>{t('cancel')}</button>
      </div>
      <Status error={error} />
    </form>
  );
}

export function AddressManager({ addresses, states }: { addresses: AddressRow[]; states: Array<{ code: string; name: string }> }) {
  const t = useTranslations('account');
  const err = useErrors();
  const router = useRouter();
  const [editing, setEditing] = useState<AddressRow | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<Result>) => start(async () => { const r = await fn(); setError(err(r)); if (r.ok) router.refresh(); });

  return (
    <div className="space-y-4">
      {addresses.length === 0 ? <p className="text-ink-muted">{t('noAddresses')}</p> : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {addresses.map((a) => (
          <li key={a.id} className="rounded-card border border-line bg-paper p-5">
            {editing !== 'new' && editing?.id === a.id ? (
              <AddressForm initial={a} states={states} onDone={() => setEditing(null)} />
            ) : (
              <>
                {a.isDefault ? <span className="mb-2 inline-block rounded-pill bg-lime-500/30 px-3 py-0.5 text-sm font-semibold text-leaf-950">{t('defaultAddress')}</span> : null}
                <address className="not-italic leading-relaxed">
                  <strong>{a.name}</strong><br />{a.line1}<br />{a.line2 ? <>{a.line2}<br /></> : null}{a.city} {a.pincode}, {a.state}<br />{a.phone}
                </address>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={buttonClass('outline', 'sm')} onClick={() => setEditing(a)}>{t('editAddress')}</button>
                  {!a.isDefault ? <button type="button" disabled={pending} className={buttonClass('ghost', 'sm')} onClick={() => act(() => setDefaultAddressAction(a.id))}>{t('makeDefault')}</button> : null}
                  <button type="button" disabled={pending} className={buttonClass('ghost', 'sm', 'text-earth-600')} onClick={() => { if (confirm(t('confirmDelete'))) act(() => deleteAddressAction(a.id)); }}>{t('deleteAddress')}</button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <Status error={error} />
      {editing === 'new' ? (
        <AddressForm initial={null} states={states} onDone={() => setEditing(null)} />
      ) : (
        <button type="button" className={buttonClass('primary', 'md')} onClick={() => setEditing('new')}><Icon name="plus" size={18} /> {t('addAddress')}</button>
      )}
    </div>
  );
}

export function ReviewForm({ productSlug, defaultName }: { productSlug: string; defaultName: string }) {
  const t = useTranslations('account');
  const err = useErrors();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [name, setName] = useState(defaultName);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (done) return <p role="status" className="rounded-card bg-lime-500/15 p-4 font-semibold text-leaf-900">{t('reviewThanks')}</p>;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await submitReviewAction({ productSlug, rating, text, authorName: name });
          if (r.ok) setDone(true);
          else setError(err(r));
        });
      }}
    >
      <fieldset>
        <legend className="font-semibold">{t('rating')}</legend>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="peer sr-only" required />
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-pill peer-focus-visible:ring-2 peer-focus-visible:ring-leaf-900">
                <Icon name="star" size={30} className={n <= rating ? 'fill-saffron-500 text-saffron-500' : 'text-line'} />
              </span>
              <span className="sr-only">{t('stars', { count: n })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field id="r-text" label={t('reviewText')} hint={t('reviewTextHint')}>
        <textarea id="r-text" required minLength={10} maxLength={1500} rows={5} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-xl border border-line bg-paper p-3 text-base focus:border-leaf-900 focus:outline-none" />
      </Field>
      <Field id="r-name" label={t('authorName')}><input id="r-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
      <button type="submit" disabled={pending || rating === 0} className={buttonClass('primary', 'md')}>{t('submitReview')}</button>
      <Status error={error} />
    </form>
  );
}

export function SubscriptionControls({ id, status }: { id: string; status: string }) {
  const t = useTranslations('account');
  const err = useErrors();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (a: 'pause' | 'resume' | 'skip' | 'cancel') => start(async () => { const r = await subscriptionAction(id, a); setError(err(r)); if (r.ok) router.refresh(); });
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {status === 'PAUSED'
        ? <button type="button" disabled={pending} className={buttonClass('outline', 'sm')} onClick={() => act('resume')}>{t('resume')}</button>
        : <><button type="button" disabled={pending} className={buttonClass('outline', 'sm')} onClick={() => act('skip')}>{t('skip')}</button>
            <button type="button" disabled={pending} className={buttonClass('outline', 'sm')} onClick={() => act('pause')}>{t('pause')}</button></>}
      <button type="button" disabled={pending} className={buttonClass('ghost', 'sm', 'text-earth-600')} onClick={() => act('cancel')}>{t('cancelSub')}</button>
      <Status error={error} />
    </div>
  );
}

export function DeleteRequestForm() {
  const t = useTranslations('account');
  const err = useErrors();
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await requestDeletionAction(reason);
          setError(err(r));
          if (r.ok) router.refresh();
        });
      }}
    >
      <Field id="d-reason" label={t('deleteReason')}>
        <textarea id="d-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-xl border border-line bg-paper p-3 text-base focus:border-leaf-900 focus:outline-none" />
      </Field>
      <button type="submit" disabled={pending} className={buttonClass('outline', 'md', 'border-[#B00020] text-[#B00020]')}>{t('deleteSubmit')}</button>
      <Status error={error} />
    </form>
  );
}
