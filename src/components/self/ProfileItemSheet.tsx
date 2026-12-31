'use client';

// One entry of the self profile: a strength, value, trigger… with an
// optional real example, 1–5 rating and area.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Rating } from '@/components/ui/Rating';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import {
  profileItemsStore, kindOf, PROFILE_KINDS, PROFILE_KIND_LABEL, PROFILE_KIND_HINT, DOMAINS, DOMAIN_LABEL, RATING_LEVELS, isDomain,
  type ProfileItem, type ProfileKind,
} from '@/lib/data/tables/self';

export function ProfileItemSheet({ open, onClose, item, kind: initialKind, initial, onSaved }: {
  open: boolean;
  onClose: () => void;
  item?: ProfileItem | null;
  kind?: ProfileKind;
  /** Prefilled text for a new item, e.g. from an Inbox note. */
  initial?: { title?: string; description?: string };
  onSaved?: (item: ProfileItem) => void;
}) {
  const t = useT();
  const toast = useToast();
  const [kind, setKind] = useState<ProfileKind>('strength');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [domain, setDomain] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setKind(item ? kindOf(item) : initialKind ?? 'strength');
    setTitle(item?.title ?? initial?.title ?? '');
    setDescription(item?.description ?? initial?.description ?? '');
    setEvidence(item?.evidence ?? '');
    setRating(item?.rating ?? null);
    setDomain(item?.domain_key ?? '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    try {
      const values = { kind, title: title.trim(), description: description.trim() || null, evidence: evidence.trim() || null, rating, domain_key: domain || null };
      if (item) await profileItemsStore.update(item.id, values);
      const added = item ? null : await profileItemsStore.add(values);
      toast.success(t('sf_item_saved'));
      if (added) onSaved?.(added);
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const levels = RATING_LEVELS.map((k) => t(k)) as [string, string, string, string, string];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? t('sf_edit_item') : t('sf_add_item')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('sf_kind')} hint={t(PROFILE_KIND_HINT[kind])}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as ProfileKind)} options={PROFILE_KINDS.map((k) => ({ value: k, label: t(PROFILE_KIND_LABEL[k]) }))} />
        </Field>
        <Field label={t('sf_item_title')} required error={error}>
          <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} placeholder={t('sf_item_title_placeholder')} autoFocus={!item} />
        </Field>
        <Field label={t('sf_item_description')}>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </Field>
        <Field label={t('sf_item_evidence')} hint={t('sf_item_evidence_hint')}>
          <Textarea value={evidence} onChange={(e) => setEvidence(e.target.value)} rows={2} />
        </Field>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-fg">{t('sf_item_rating')}</legend>
          <Rating value={rating} onChange={setRating} label={t('sf_item_rating')} levels={levels} />
        </fieldset>
        <Field label={t('sf_domain')}>
          <Select
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            options={[
              { value: '', label: t('ui_none') },
              ...DOMAINS.map((d) => ({ value: d, label: t(DOMAIN_LABEL[d]) })),
              ...(domain && !isDomain(domain) ? [{ value: domain, label: domain }] : []),
            ]}
          />
        </Field>
      </div>
    </Sheet>
  );
}
