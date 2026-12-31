'use client';

import { useEffect, useMemo, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { areaLabel } from '@/lib/areas';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  projectsStore, type Project, type ProjectStatus,
  PROJECT_AREAS, PROJECT_STATUSES, PROJECT_STATUS_LABEL,
} from '@/lib/data/tables/projects';
import { lifeGoalsStore, linkableGoals } from '@/lib/data/tables/lifeGoals';

interface ProjectSheetProps {
  open: boolean;
  onClose: () => void;
  project?: Project | null;
  /** Prefilled name, e.g. from an inbox note. */
  initialName?: string;
  initialDescription?: string;
  onSaved?: (project: Project) => void;
  onDelete?: (project: Project) => void;
}

export function ProjectSheet({ open, onClose, project, initialName, initialDescription, onSaved, onDelete }: ProjectSheetProps) {
  const t = useT();
  const actions = useTableActions(projectsStore);
  const goals = useTable(lifeGoalsStore).items;
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [goalId, setGoalId] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? initialName ?? '');
    setArea(project?.area ?? '');
    setStatus((PROJECT_STATUSES as readonly string[]).includes(project?.status ?? '') ? (project!.status as ProjectStatus) : 'active');
    setGoalId(project?.life_goal_id ?? '');
    setDescription(project?.description ?? initialDescription ?? '');
    setNameError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project?.id]);

  const areaOptions = useMemo(() => {
    const known = PROJECT_AREAS.map((a) => ({ value: a, label: areaLabel(a, t) }));
    const custom = area && !(PROJECT_AREAS as readonly string[]).includes(area) ? [{ value: area, label: area }] : [];
    return [{ value: '', label: t('ui_none') }, ...known, ...custom];
  }, [area, t]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError(t('ui_required'));
      return;
    }
    setSaving(true);
    const values = {
      name: name.trim(),
      area: area || null,
      status,
      life_goal_id: goalId || null,
      description: description.trim() || null,
    };
    if (project) {
      const ok = await actions.update(project.id, values);
      setSaving(false);
      if (ok) {
        onSaved?.({ ...project, ...values });
        onClose();
      }
    } else {
      const saved = await actions.add(values);
      setSaving(false);
      if (saved) {
        onSaved?.(saved);
        onClose();
      }
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={project ? t('proj_edit') : t('proj_add')}
      onSubmit={submit}
      footer={
        <>
          {project && onDelete && (
            <Button type="button" variant="ghost" icon="trash" className="mr-auto text-danger" onClick={() => onDelete(project)}>
              {t('ui_delete')}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('ui_cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {t('ui_save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('proj_name')} required error={nameError}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('proj_name_placeholder')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('proj_area')}>
            <Select value={area} onChange={(e) => setArea(e.target.value)} options={areaOptions} />
          </Field>
          <Field label={t('proj_status')}>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              options={PROJECT_STATUSES.map((s) => ({ value: s, label: t(PROJECT_STATUS_LABEL[s]) }))}
            />
          </Field>
        </div>
        <Field label={t('task_goal')}>
          <Select
            value={goalId}
            onChange={(e) => setGoalId(e.target.value)}
            options={[
              { value: '', label: t('task_no_goal') },
              ...linkableGoals(goals).concat(goals.filter((g) => g.id === goalId && g.status === 'dropped')).map((g) => ({ value: g.id, label: g.title })),
            ]}
          />
        </Field>
        <Field label={t('proj_description')}>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </Field>
      </div>
    </Sheet>
  );
}
