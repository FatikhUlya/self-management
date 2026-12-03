'use client';

// The public feedback form: opened from a shared link, without an account
// and without the app frame.
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { Rating } from '@/components/ui/Rating';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/Skeleton';
import { useT } from '@/lib/i18n/context';
import type { TranslationKey } from '@/lib/i18n/id';
import {
  getPublicRequest, submitPublicFeedback, domainLabel, RATING_LEVELS, type PublicRequest, type PublicError,
} from '@/lib/data/tables/self';

const ERROR_TEXT: Record<PublicError, TranslationKey> = {
  invalid_token: 'fb_err_invalid',
  request_closed: 'fb_err_closed',
  name_required: 'fb_err_name',
  name_too_long: 'fb_err_name_long',
  invalid_payload: 'fb_err_payload',
  failed: 'fb_err_failed',
};

type Answer = { rating: number | null; strength: string; growth: string };

export default function PublicFeedbackPage() {
  const t = useT();
  const { token } = useParams() as { token: string };
  const [request, setRequest] = useState<PublicRequest | null>(null);
  const [loadError, setLoadError] = useState<PublicError | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let alive = true;
    getPublicRequest(token)
      .then((r) => {
        if (!alive) return;
        if (typeof r === 'string') setLoadError(r);
        else {
          setRequest(r);
          setAnswers(Object.fromEntries(r.domains.map((d) => [d, { rating: null, strength: '', growth: '' }])));
        }
      })
      .catch(() => alive && setLoadError('failed'));
    return () => {
      alive = false;
    };
  }, [token]);

  const patch = (key: string, p: Partial<Answer>) => {
    setAnswers((a) => ({ ...a, [key]: { ...a[key], ...p } }));
    setErrors((e) => ({ ...e, [key]: '' }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!request) return;
    const next: Record<string, string> = {};
    if (request.privacy_mode === 'required' && !name.trim()) next.name = t('ui_required');
    for (const d of request.domains) {
      const a = answers[d];
      if (!a.rating) next[d] = t('fb_pick_rating');
      else if (!a.strength.trim() || !a.growth.trim()) next[d] = t('fb_fill_both');
    }
    setErrors(next);
    if (Object.values(next).some(Boolean)) {
      document.getElementById(`fb-${Object.keys(next).find((k) => next[k])}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setSending(true);
    setSubmitError('');
    const result = await submitPublicFeedback(
      token,
      request.privacy_mode === 'required' ? name.trim() : null,
      request.domains.map((d) => ({ domain_key: d, rating: answers[d].rating!, strength: answers[d].strength.trim(), growth: answers[d].growth.trim() })),
    ).catch((): PublicError => 'failed');
    setSending(false);
    if (result) setSubmitError(t(ERROR_TEXT[result]));
    else setSent(true);
  };

  const frame = (children: React.ReactNode) => <main id="main" className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 md:py-12">{children}</main>;
  const levels = RATING_LEVELS.map((k) => t(k)) as [string, string, string, string, string];

  if (loadError) {
    return frame(
      <Card className="space-y-2 text-center">
        <Icon name="alertCircle" size={28} className="mx-auto text-danger" />
        <h1 className="text-title text-fg">{t('fb_unavailable')}</h1>
        <p className="text-sm text-fg-muted">{t(ERROR_TEXT[loadError])}</p>
      </Card>,
    );
  }
  if (!request) {
    return frame(
      <div role="status" aria-label={t('ui_loading')} className="space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>,
    );
  }
  if (sent) {
    return frame(
      <Card className="space-y-2 text-center">
        <Icon name="checkCircle" size={28} className="mx-auto text-success" />
        <h1 className="text-title text-fg">{t('fb_thanks')}</h1>
        <p className="text-sm text-fg-muted">{t('fb_thanks_hint')}</p>
      </Card>,
    );
  }

  return frame(
    <form onSubmit={submit} className="space-y-5" noValidate>
      <header className="space-y-2">
        <p className="text-sm font-medium text-fg-muted">{t('fb_invited')}</p>
        <h1 className="text-h1 text-fg">{request.title}</h1>
        <p className="text-sm text-fg-muted">{t('fb_intro')}</p>
        <p className="flex items-start gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm text-fg">
          <Icon name="shield" size={16} className="mt-0.5 shrink-0 text-fg-muted" />
          {request.privacy_mode === 'anonymous' ? t('fb_privacy_anonymous') : t('fb_privacy_named')}
        </p>
      </header>

      {request.privacy_mode === 'required' && (
        <Card id="fb-name">
          <Field label={t('fb_your_name')} required error={errors.name}>
            <Input value={name} onChange={(e) => { setName(e.target.value); setErrors((x) => ({ ...x, name: '' })); }} autoComplete="name" maxLength={120} />
          </Field>
        </Card>
      )}

      {request.domains.map((d) => {
        const a = answers[d];
        const label = domainLabel(t, d);
        return (
          <Card key={d} id={`fb-${d}`} className="space-y-4">
            <h2 className="text-title-sm text-fg">{label}</h2>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-fg">{t('fb_rating')}</legend>
              <Rating value={a.rating} onChange={(v) => patch(d, { rating: v })} label={t('sf_rating_for', { domain: label })} levels={levels} />
            </fieldset>
            <Field label={t('fb_strength')} hint={t('fb_strength_hint')}>
              <Textarea value={a.strength} onChange={(e) => patch(d, { strength: e.target.value })} rows={3} maxLength={2000} />
            </Field>
            <Field label={t('fb_growth')} hint={t('fb_growth_hint')}>
              <Textarea value={a.growth} onChange={(e) => patch(d, { growth: e.target.value })} rows={3} maxLength={2000} />
            </Field>
            {errors[d] && <p role="alert" className="text-sm text-danger">{errors[d]}</p>}
          </Card>
        );
      })}

      {submitError && <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">{submitError}</p>}
      <Button type="submit" variant="primary" size="lg" fullWidth loading={sending}>{t('fb_send')}</Button>
    </form>,
  );
}
