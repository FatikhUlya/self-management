// Self: the profile catalog (strengths, values, triggers…), periodic
// self-assessments, 360° feedback and the decision log. Principles live in
// ./principles (the journal uses them too).
import { createTableStore, type Item } from '../store';
import { localAdapter } from '../adapter';
import { todayISO } from '@/lib/date';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';

export type ProfileItem = Item<'self_profile_items'>;
export type Snapshot = Item<'self_assessment_snapshots'>;
export type SnapshotDomain = Item<'self_assessment_domains'>;
export type FeedbackRequest = Item<'feedback_requests'>;
export type FeedbackResponse = Item<'feedback_responses'>;
export type FeedbackResponseDomain = Item<'feedback_response_domains'>;
export type LifeRecord = Item<'life_records'>;

export const profileItemsStore = createTableStore('self_profile_items', { orderBy: { column: 'created_at' } });
export const snapshotsStore = createTableStore('self_assessment_snapshots', { orderBy: { column: 'period_start', ascending: false } });
export const snapshotDomainsStore = createTableStore('self_assessment_domains', { orderBy: { column: 'sort_order' } });
export const feedbackRequestsStore = createTableStore('feedback_requests', { orderBy: { column: 'created_at', ascending: false } });
export const feedbackResponsesStore = createTableStore('feedback_responses', { orderBy: { column: 'created_at', ascending: false } });
export const feedbackResponseDomainsStore = createTableStore('feedback_response_domains');
export const decisionsStore = createTableStore('life_records', { filter: { kind: 'decision' }, orderBy: { column: 'date', ascending: false } });

export const obj = (v: Json | undefined | null): Record<string, Json> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Json>) : {};
export const text = (v: unknown) => (v == null ? '' : String(v));

// ── Domains (shared by assessments and feedback) ─────────────

/** Keys as the old app stored them. */
export const DOMAINS = ['komunikasi', 'networking', 'kepemimpinan', 'manajemen_waktu', 'personal_branding', 'keterampilan_teknis', 'kesehatan_mental'] as const;
export type Domain = (typeof DOMAINS)[number];
export const DOMAIN_LABEL: Record<Domain, TranslationKey> = {
  komunikasi: 'sf_dom_communication',
  networking: 'sf_dom_networking',
  kepemimpinan: 'sf_dom_leadership',
  manajemen_waktu: 'sf_dom_time',
  personal_branding: 'sf_dom_branding',
  keterampilan_teknis: 'sf_dom_technical',
  kesehatan_mental: 'sf_dom_emotional',
};
export const isDomain = (v: unknown): v is Domain => (DOMAINS as readonly unknown[]).includes(v);
/** Label of a stored domain key; unknown keys show the stored label or the key. */
export const domainLabel = (t: (k: TranslationKey) => string, key: string | null | undefined, stored?: string | null) =>
  isDomain(key) ? t(DOMAIN_LABEL[key]) : stored || key || '';
/** The old trait tab's focus areas, by their Indonesian name. */
export const FOCUS_AREA_DOMAIN: Record<string, Domain> = {
  Komunikasi: 'komunikasi',
  Kepemimpinan: 'kepemimpinan',
  'Personal Branding': 'personal_branding',
  'Kesehatan Emosional': 'kesehatan_mental',
  'Networking & Relasi': 'networking',
  'Manajemen Waktu': 'manajemen_waktu',
  'Keterampilan Teknis': 'keterampilan_teknis',
};
/** Indonesian label stored with each assessment domain row, as before. */
export const DOMAIN_STORED_LABEL: Record<Domain, string> = {
  komunikasi: 'Komunikasi',
  networking: 'Networking & Relasi',
  kepemimpinan: 'Kepemimpinan',
  manajemen_waktu: 'Manajemen Waktu',
  personal_branding: 'Personal Branding',
  keterampilan_teknis: 'Keterampilan Teknis',
  kesehatan_mental: 'Kesehatan Emosional',
};
export const domainsOf = (v: Json | null | undefined): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export const RATING_LEVELS: TranslationKey[] = ['sf_lvl_1', 'sf_lvl_2', 'sf_lvl_3', 'sf_lvl_4', 'sf_lvl_5'];

// ── Profile catalog ──────────────────────────────────────────

export const PROFILE_KINDS = ['strength', 'weakness', 'value', 'trait', 'interest', 'trigger', 'energizer', 'other'] as const;
export type ProfileKind = (typeof PROFILE_KINDS)[number];
export const PROFILE_KIND_LABEL: Record<ProfileKind, TranslationKey> = {
  strength: 'sf_kind_strength',
  weakness: 'sf_kind_weakness',
  value: 'sf_kind_value',
  trait: 'sf_kind_trait',
  interest: 'sf_kind_interest',
  trigger: 'sf_kind_trigger',
  energizer: 'sf_kind_energizer',
  other: 'sf_kind_other',
};
export const PROFILE_KIND_HINT: Record<ProfileKind, TranslationKey> = {
  strength: 'sf_kind_strength_hint',
  weakness: 'sf_kind_weakness_hint',
  value: 'sf_kind_value_hint',
  trait: 'sf_kind_trait_hint',
  interest: 'sf_kind_interest_hint',
  trigger: 'sf_kind_trigger_hint',
  energizer: 'sf_kind_energizer_hint',
  other: 'sf_kind_other_hint',
};
export const kindOf = (p: ProfileItem): ProfileKind => ((PROFILE_KINDS as readonly string[]).includes(p.kind) ? (p.kind as ProfileKind) : 'other');
/** "+" or "-" from the old trait tab, kept in `legacy`. */
export const legacyPolarity = (p: ProfileItem): '+' | '-' | null => {
  const r = obj(p.legacy).rating;
  return r === '+' || r === '-' ? r : null;
};
export const compareProfileItems = (a: ProfileItem, b: ProfileItem) =>
  (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || a.created_at.localeCompare(b.created_at);

// ── Assessments ──────────────────────────────────────────────

export const PERIOD_TYPES = ['weekly', 'monthly', 'custom'] as const;
export type PeriodType = (typeof PERIOD_TYPES)[number];
export const PERIOD_TYPE_LABEL: Record<PeriodType, TranslationKey> = { weekly: 'sf_period_weekly', monthly: 'sf_period_monthly', custom: 'sf_period_custom' };
export const periodTypeOf = (s: Snapshot): PeriodType => ((PERIOD_TYPES as readonly string[]).includes(s.period_type) ? (s.period_type as PeriodType) : 'custom');

export const domainsOfSnapshot = (all: SnapshotDomain[], snapshotId: string) =>
  all.filter((d) => d.snapshot_id === snapshotId).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
export const average = (ns: number[]) => (ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : null);

export interface DomainEntry {
  domain_key: string;
  domain_label: string;
  rating: number;
  strength_observation: string;
  strength_reasoning: string;
  growth_observation: string;
  growth_reasoning: string;
}

/** Saves an assessment and its domains: rows of removed domains go, kept ones are updated in place. */
export async function saveAssessment(
  snapshot: Snapshot | null,
  values: Pick<Snapshot, 'period_type' | 'period_label' | 'period_start' | 'period_end' | 'overall_reflection'>,
  entries: DomainEntry[],
): Promise<string> {
  let id = snapshot?.id;
  if (snapshot) await snapshotsStore.update(snapshot.id, values);
  else {
    const row = await snapshotsStore.add({ ...values, is_draft: false });
    id = row.id;
  }
  await snapshotDomainsStore.load();
  const existing = snapshotDomainsStore.getSnapshot().items.filter((d) => d.snapshot_id === id);
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const row = existing.find((d) => d.domain_key === e.domain_key);
    if (row) await snapshotDomainsStore.update(row.id, { ...e, sort_order: i });
    else await snapshotDomainsStore.add({ ...e, snapshot_id: id!, sort_order: i });
  }
  for (const row of existing) {
    if (!entries.some((e) => e.domain_key === row.domain_key)) await snapshotDomainsStore.remove(row.id);
  }
  return id!;
}

// A deleted assessment takes its domain rows with it (the database cascades;
// the local store is cleaned up here).
snapshotsStore.onWrite(async (e) => {
  if (e.op !== 'remove') return;
  await snapshotDomainsStore.load();
  for (const d of snapshotDomainsStore.getSnapshot().items.filter((x) => x.snapshot_id === e.prev.id)) {
    await snapshotDomainsStore.remove(d.id).catch(() => undefined);
  }
});

// ── Feedback ─────────────────────────────────────────────────

export const FEEDBACK_MIN_RESPONSES = 3;
export const PRIVACY_MODES = ['anonymous', 'required'] as const;
export type PrivacyMode = (typeof PRIVACY_MODES)[number];
export const privacyOf = (r: Pick<FeedbackRequest, 'privacy_mode'>): PrivacyMode => (r.privacy_mode === 'required' ? 'required' : 'anonymous');
export const isOpen = (r: FeedbackRequest) => r.status !== 'closed';
export const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
export const feedbackUrl = (token: string) => `${typeof window === 'undefined' ? '' : window.location.origin}/f/${token}`;

feedbackRequestsStore.onWrite(async (e) => {
  if (e.op !== 'remove') return;
  await Promise.all([feedbackResponsesStore.load(), feedbackResponseDomainsStore.load()]);
  for (const r of feedbackResponsesStore.getSnapshot().items.filter((x) => x.request_id === e.prev.id)) {
    for (const d of feedbackResponseDomainsStore.getSnapshot().items.filter((x) => x.response_id === r.id)) {
      await feedbackResponseDomainsStore.remove(d.id).catch(() => undefined);
    }
    await feedbackResponsesStore.remove(r.id).catch(() => undefined);
  }
});

// ── Decisions ────────────────────────────────────────────────

export interface DecisionData {
  status?: string;
  context?: string;
  options?: string;
  reason?: string;
  principle?: string;
  expected?: string;
  reviewDate?: string;
  outcome?: string;
}
export const decisionData = (r: LifeRecord) => obj(r.data) as DecisionData & Record<string, Json>;
export const isReviewed = (r: LifeRecord) => decisionData(r).status === 'reviewed';
/** Waiting for an outcome and the review date has come. */
export const isDueForReview = (r: LifeRecord, today: string) => {
  const d = decisionData(r);
  return !isReviewed(r) && Boolean(d.reviewDate) && String(d.reviewDate) <= today;
};

/** Moves a profile item one place up or down within its kind (renumbering the kind first). */
export async function moveProfileItem(list: ProfileItem[], index: number, by: -1 | 1) {
  const target = index + by;
  if (target < 0 || target >= list.length) return;
  const order = list.map((p) => p.id);
  [order[index], order[target]] = [order[target], order[index]];
  for (let i = 0; i < order.length; i++) {
    const p = list.find((x) => x.id === order[i])!;
    if (p.sort_order !== i) await profileItemsStore.update(p.id, { sort_order: i });
  }
}

// ── Public form (/f/[token]) ─────────────────────────────────
// With an account these go through the two database functions of migration
// 023, which check the token and limits. In local mode the same checks run here.

export interface PublicRequest { title: string; privacy_mode: PrivacyMode; domains: string[] }
export interface PublicAnswer { domain_key: string; rating: number; strength: string; growth: string }
export type PublicError = 'invalid_token' | 'request_closed' | 'name_required' | 'name_too_long' | 'invalid_payload' | 'failed';

export async function getPublicRequest(token: string): Promise<PublicRequest | PublicError> {
  if (!isSupabaseConfigured()) {
    const row = (await localAdapter.list('feedback_requests')).find((r) => r.token === token) as FeedbackRequest | undefined;
    if (!row) return 'invalid_token';
    if (!isOpen(row) || (row.deadline && row.deadline < todayISO())) return 'request_closed';
    return { title: row.title, privacy_mode: privacyOf(row), domains: domainsOf(row.domains) };
  }
  const { data, error } = await (supabase.rpc as any)('get_public_feedback_request', { p_token: token });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return 'invalid_token';
  if (row.status !== 'open' || (row.deadline && row.deadline < todayISO())) return 'request_closed';
  return { title: row.title, privacy_mode: privacyOf(row), domains: domainsOf(row.domains) };
}

export async function submitPublicFeedback(token: string, name: string | null, answers: PublicAnswer[]): Promise<PublicError | null> {
  if (!isSupabaseConfigured()) {
    const row = (await localAdapter.list('feedback_requests')).find((r) => r.token === token) as FeedbackRequest | undefined;
    if (!row) return 'invalid_token';
    if (!isOpen(row) || (row.deadline && row.deadline < todayISO())) return 'request_closed';
    if (privacyOf(row) === 'required' && !name?.trim()) return 'name_required';
    if ((name ?? '').length > 120) return 'name_too_long';
    if (!answers.length || answers.some((a) => !domainsOf(row.domains).includes(a.domain_key) || a.rating < 1 || a.rating > 5 || a.strength.length > 2000 || a.growth.length > 2000)) return 'invalid_payload';
    const response = await localAdapter.insert('feedback_responses', { id: crypto.randomUUID(), request_id: row.id, respondent_name: privacyOf(row) === 'required' ? name!.trim() : null, status: 'submitted' });
    for (const a of answers) {
      await localAdapter.insert('feedback_response_domains', {
        id: crypto.randomUUID(), response_id: response.id, domain_key: a.domain_key, rating: a.rating, strength_observation: a.strength || null, growth_observation: a.growth || null,
      });
    }
    return null;
  }
  const { error } = await (supabase.rpc as any)('submit_public_feedback', { p_token: token, p_respondent_name: name, p_domains: answers });
  if (!error) return null;
  const known: PublicError[] = ['invalid_token', 'request_closed', 'name_required', 'name_too_long', 'invalid_payload'];
  return known.includes(error.message) ? (error.message as PublicError) : 'failed';
}
