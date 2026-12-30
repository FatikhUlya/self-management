// Career: job applications, the career roadmap (milestones 1/3/5 years ahead)
// and work notes (site visits, case studies, meetings).
import { createTableStore, type Item } from '../store';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';

export type Application = Item<'work_applications'>;
export type LifeRecord = Item<'life_records'>;

export const applicationsStore = createTableStore('work_applications', { orderBy: { column: 'created_at', ascending: false } });
export const roadmapStore = createTableStore('life_records', { filter: { kind: 'career' }, orderBy: { column: 'date' } });
export const visitsStore = createTableStore('life_records', { filter: { kind: 'site_visit' }, orderBy: { column: 'date', ascending: false } });
export const casesStore = createTableStore('life_records', { filter: { kind: 'case_study' }, orderBy: { column: 'date', ascending: false } });
export const meetingsStore = createTableStore('life_records', { filter: { kind: 'meeting' }, orderBy: { column: 'date', ascending: false } });

export const obj = (v: Json | undefined | null): Record<string, Json> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Json>) : {};
export const text = (v: unknown) => (v == null ? '' : String(v));

// ── Applications ─────────────────────────────────────────────

export const STAGES = ['wishlist', 'applied', 'screening', 'interview', 'offer', 'rejected'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, TranslationKey> = {
  wishlist: 'cr_stage_wishlist',
  applied: 'cr_stage_applied',
  screening: 'cr_stage_screening',
  interview: 'cr_stage_interview',
  offer: 'cr_stage_offer',
  rejected: 'cr_stage_rejected',
};
export const STAGE_TONE: Record<Stage, 'neutral' | 'primary' | 'success' | 'warning' | 'danger'> = {
  wishlist: 'neutral',
  applied: 'primary',
  screening: 'primary',
  interview: 'warning',
  offer: 'success',
  rejected: 'danger',
};
export const stageOf = (a: Application): Stage => ((STAGES as readonly string[]).includes(a.status ?? '') ? (a.status as Stage) : 'wishlist');
export const isActive = (s: Stage) => s === 'applied' || s === 'screening' || s === 'interview';

/** The deadline passed and it was never sent. Once sent, a deadline can no longer be missed. */
export const isLate = (a: Application, today: string) => Boolean(a.deadline && a.deadline < today && stageOf(a) === 'wishlist');

/** Stored as the old app wrote them. */
export const PRIORITIES = ['High', 'Medium', 'Low'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, TranslationKey> = { High: 'cr_priority_high', Medium: 'cr_priority_medium', Low: 'cr_priority_low' };
export const priorityOf = (a: Application): Priority => ((PRIORITIES as readonly string[]).includes(a.priority ?? '') ? (a.priority as Priority) : 'Medium');

/** The next or previous stage; leaving "wishlist" fills the applied date if empty. */
export function movedStage(a: Application, by: -1 | 1, today: string): Partial<Application> | null {
  const i = STAGES.indexOf(stageOf(a)) + by;
  if (i < 0 || i >= STAGES.length) return null;
  const status = STAGES[i];
  return { status, ...(status !== 'wishlist' && !a.applied_date ? { applied_date: today } : {}) };
}

// ── Roadmap ──────────────────────────────────────────────────

export const HORIZONS = ['1y', '3y', '5y'] as const;
export type Horizon = (typeof HORIZONS)[number];
export const HORIZON_LABEL: Record<Horizon, TranslationKey> = { '1y': 'cr_horizon_1y', '3y': 'cr_horizon_3y', '5y': 'cr_horizon_5y' };
export const horizonOf = (r: LifeRecord): Horizon => {
  const h = obj(r.data).horizon;
  return (HORIZONS as readonly unknown[]).includes(h) ? (h as Horizon) : '1y';
};

export const MILESTONE_STATUSES = ['plan', 'doing', 'done'] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];
export const MILESTONE_STATUS_LABEL: Record<MilestoneStatus, TranslationKey> = { plan: 'cr_ms_plan', doing: 'cr_ms_doing', done: 'cr_ms_done' };
export const milestoneStatusOf = (r: LifeRecord): MilestoneStatus => {
  const s = obj(r.data).status;
  return (MILESTONE_STATUSES as readonly unknown[]).includes(s) ? (s as MilestoneStatus) : 'plan';
};

// ── Work notes ───────────────────────────────────────────────

export const NOTE_KINDS = ['site_visit', 'case_study', 'meeting'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export const NOTE_STORE = { site_visit: visitsStore, case_study: casesStore, meeting: meetingsStore } as const;
export const NOTE_KIND_LABEL: Record<NoteKind, TranslationKey> = { site_visit: 'cr_kind_visit', case_study: 'cr_kind_case', meeting: 'cr_kind_meeting' };
export const isNoteKind = (v: unknown): v is NoteKind => (NOTE_KINDS as readonly unknown[]).includes(v);

export interface NoteField {
  key: string;
  label: TranslationKey;
  type: 'text' | 'textarea' | 'lines' | 'url' | 'photo' | 'project' | 'select';
  /** Shown in the list under the title. */
  preview?: boolean;
  half?: boolean;
  options?: { id: string; label: TranslationKey }[];
}

/** The fields of each kind, as the old notebook had them. */
export const NOTE_FIELDS: Record<NoteKind, NoteField[]> = {
  site_visit: [
    { key: 'project', type: 'project', label: 'cr_f_project' },
    { key: 'client', type: 'text', half: true, label: 'cr_f_client' },
    { key: 'purpose', type: 'text', half: true, label: 'cr_f_purpose' },
    { key: 'findings', type: 'textarea', preview: true, label: 'cr_f_findings' },
    { key: 'issues', type: 'textarea', label: 'cr_f_issues' },
    { key: 'actions', type: 'lines', label: 'cr_f_followups' },
    { key: 'photo', type: 'photo', label: 'cr_f_site_photo' },
  ],
  case_study: [
    { key: 'project', type: 'project', label: 'cr_f_project' },
    { key: 'role', type: 'text', half: true, label: 'cr_f_role' },
    { key: 'skills', type: 'text', half: true, label: 'cr_f_skills_tools' },
    { key: 'problem', type: 'textarea', preview: true, label: 'cr_f_problem' },
    { key: 'process', type: 'textarea', label: 'cr_f_process' },
    { key: 'solution', type: 'textarea', label: 'cr_f_solution' },
    { key: 'result', type: 'textarea', preview: true, label: 'cr_f_result' },
    { key: 'link', type: 'url', label: 'cr_f_link' },
    { key: 'photo', type: 'photo', label: 'cr_f_cover' },
  ],
  meeting: [
    {
      key: 'type', type: 'select', half: true, label: 'cr_f_meeting_type',
      options: [
        { id: 'meeting', label: 'cr_mt_meeting' },
        { id: 'one_on_one', label: 'cr_mt_one_on_one' },
        { id: 'client', label: 'cr_mt_client' },
        { id: 'feedback', label: 'cr_mt_feedback' },
      ],
    },
    { key: 'attendees', type: 'text', half: true, label: 'cr_f_attendees' },
    { key: 'project', type: 'project', label: 'cr_f_project' },
    { key: 'notes', type: 'textarea', preview: true, label: 'cr_f_notes' },
    { key: 'decisions', type: 'textarea', label: 'cr_f_decisions' },
    { key: 'feedback', type: 'textarea', label: 'cr_f_feedback' },
    { key: 'actions', type: 'lines', label: 'cr_f_actions' },
  ],
};
export const NOTE_TITLE_LABEL: Record<NoteKind, TranslationKey> = { site_visit: 'cr_t_site', case_study: 'cr_t_project', meeting: 'cr_t_agenda' };
export const NOTE_DATE_LABEL: Record<NoteKind, TranslationKey> = { site_visit: 'cr_d_visit', case_study: 'cr_d_finished', meeting: 'ui_date' };
