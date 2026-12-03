'use client';

// A 360° feedback request: what to ask about, whether names are asked for,
// and until when. Its link is made once and never changes.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Checkbox } from '@/components/ui/Checkbox';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import {
  feedbackRequestsStore, privacyOf, newToken, domainsOf, domainLabel, isDomain, DOMAINS, type FeedbackRequest, type PrivacyMode,
} from '@/lib/data/tables/self';

export function FeedbackRequestSheet({ open, onClose, request, hasResponses, onCreated }: {
  open: boolean;
  onClose: () => void;
  request?: FeedbackRequest | null;
  /** Areas cannot change once people have answered. */
  hasResponses?: boolean;
  onCreated?: (r: FeedbackRequest) => void;
}) {
  const t = useT();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [privacy, setPrivacy] = useState<PrivacyMode>('anonymous');
  const [deadline, setDeadline] = useState('');
  const [domains, setDomains] = useState<string[]>([]);
  const [errors, setErrors] = useState<{ title?: string; domains?: string }>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(request?.title ?? '');
    setPrivacy(request ? privacyOf(request) : 'anonymous');
    setDeadline(request?.deadline ?? '');
    setDomains(request ? domainsOf(request.domains) : []);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request?.id]);

  const offered = [...DOMAINS, ...domains.filter((k) => !isDomain(k))];
  const locked = Boolean(request && hasResponses);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = { title: title.trim() ? undefined : t('ui_required'), domains: domains.length ? undefined : t('sf_pick_domain') };
    if (next.title || next.domains) {
      setErrors(next);
      return;
    }
    setSaving(true);
    try {
      const ordered = offered.filter((k) => domains.includes(k));
      const values = { title: title.trim(), privacy_mode: privacy, deadline: deadline || null, domains: ordered };
      if (request) {
        await feedbackRequestsStore.update(request.id, values);
        toast.success(t('sf_request_saved'));
      } else {
        const row = await feedbackRequestsStore.add({ ...values, token: newToken(), status: 'open' });
        onCreated?.(row);
      }
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={request ? t('sf_edit_request') : t('sf_new_request')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{request ? t('ui_save') : t('sf_create_link')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('sf_request_title')} required error={errors.title} hint={t('sf_request_title_hint')}>
          <Input value={title} onChange={(e) => { setTitle(e.target.value); setErrors((x) => ({ ...x, title: undefined })); }} placeholder={t('sf_request_title_placeholder')} autoFocus={!request} />
        </Field>
        <SegmentedControl
          label={t('sf_privacy')}
          value={privacy}
          onChange={setPrivacy}
          options={[{ value: 'anonymous', label: t('sf_privacy_anonymous') }, { value: 'required', label: t('sf_privacy_required') }]}
        />
        <Field label={t('sf_deadline')}>
          <DatePicker value={deadline} onValueChange={setDeadline} showToday={false} />
        </Field>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-fg">{t('sf_domains_to_ask')}</legend>
          {locked && <p className="text-sm text-fg-muted">{t('sf_domains_locked')}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {offered.map((k) => (
              <Checkbox
                key={k}
                disabled={locked}
                checked={domains.includes(k)}
                onCheckedChange={(on) => { setDomains((list) => (on ? [...list, k] : list.filter((x) => x !== k))); setErrors((x) => ({ ...x, domains: undefined })); }}
                label={domainLabel(t, k)}
              />
            ))}
          </div>
          {errors.domains && <p role="alert" className="text-sm text-danger">{errors.domains}</p>}
        </fieldset>
      </div>
    </Sheet>
  );
}
