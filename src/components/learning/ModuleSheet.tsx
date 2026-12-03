'use client';

// One module of a learning path: its material, a video and an image link.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { useT } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import { modulesStore, type Module } from '@/lib/data/tables/learning';
import { RichTextEditor } from './RichTextEditor';

interface ModuleSheetProps {
  open: boolean;
  onClose: () => void;
  subjectId: string;
  module?: Module | null;
  /** Order number for a new module (the end of the path). */
  nextOrder: number;
}

export function ModuleSheet({ open, onClose, subjectId, module, nextOrder }: ModuleSheetProps) {
  const t = useT();
  const actions = useTableActions(modulesStore);
  const [title, setTitle] = useState('');
  const [material, setMaterial] = useState('');
  const [video, setVideo] = useState('');
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(module?.title ?? '');
    setMaterial(module?.content_material ?? '');
    setVideo(module?.content_video_link ?? '');
    setImage(module?.content_image_url ?? '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, module?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    // An editor left empty saves as nothing, not as "<p><br></p>".
    const html = material.replace(/<p><br><\/p>/g, '').trim() ? material : null;
    const values = { title: title.trim(), content_material: html, content_video_link: video.trim() || null, content_image_url: image.trim() || null };
    const ok = module ? await actions.update(module.id, values) : Boolean(await actions.add({ ...values, subject_id: subjectId, order_index: nextOrder, is_completed: false }));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={module ? t('ln_edit_module') : t('ln_add_module')}
      onSubmit={submit}
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('ln_module_title')} required error={error}>
          <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} autoFocus={!module} />
        </Field>
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-fg">{t('ln_material')}</span>
          {open && <RichTextEditor value={material} onChange={setMaterial} placeholder={t('ln_material_placeholder')} />}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('ln_video_link')}>
            <Input inputMode="url" autoCapitalize="none" value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://" />
          </Field>
          <Field label={t('ln_image_link')}>
            <Input inputMode="url" autoCapitalize="none" value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://" />
          </Field>
        </div>
      </div>
    </Sheet>
  );
}
