// Projects and their milestones (milestones live in life_records, kind "milestone").
import { z } from 'zod';
import { createTableStore, type Item } from '../store';
import type { TranslationKey } from '@/lib/i18n/id';

export type Project = Item<'projects'>;

export const PROJECT_STATUSES = ['active', 'paused', 'done'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, TranslationKey> = {
  active: 'proj_status_active',
  paused: 'proj_status_paused',
  done: 'proj_status_done',
};

// Area values are stored as these Indonesian words (as in the old app).
export const PROJECT_AREAS = [
  'Agama', 'Karir', 'Keuangan', 'Kesehatan', 'Pembelajaran', 'Personal', 'Sosial & Keluarga', 'Hobbies & Kreativitas',
] as const;
export const PROJECT_AREA_LABEL: Record<(typeof PROJECT_AREAS)[number], TranslationKey> = {
  Agama: 'parea_religion',
  Karir: 'parea_career',
  Keuangan: 'parea_finance',
  Kesehatan: 'parea_health',
  Pembelajaran: 'parea_learning',
  Personal: 'parea_personal',
  'Sosial & Keluarga': 'parea_family',
  'Hobbies & Kreativitas': 'parea_hobbies',
};

export const projectSchema = z.object({
  name: z.string().trim().min(1, 'ui_required'),
  status: z.enum(PROJECT_STATUSES),
});

export const projectsStore = createTableStore('projects', {
  orderBy: { column: 'created_at' },
  validate: (p) => {
    projectSchema.parse({ ...p, status: p.status ?? 'active' });
  },
});

export type Milestone = Item<'life_records'>;
export const MILESTONE_STATUSES = ['plan', 'doing', 'done'] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];
export const MILESTONE_STATUS_LABEL: Record<MilestoneStatus, TranslationKey> = {
  plan: 'ms_status_plan',
  doing: 'ms_status_doing',
  done: 'ms_status_done',
};

/** The fields a milestone keeps in life_records.data. */
export interface MilestoneData {
  project?: string;
  status?: MilestoneStatus;
  deliverable?: string;
  steps?: string;
  [key: string]: unknown;
}

export function milestoneData(m: Milestone): MilestoneData {
  return m.data && typeof m.data === 'object' && !Array.isArray(m.data) ? (m.data as MilestoneData) : {};
}

export const milestonesStore = createTableStore('life_records', {
  filter: { kind: 'milestone' },
  orderBy: { column: 'date' },
});
