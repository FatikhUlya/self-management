// ─── Life OS Constants ───

export const STORAGE_KEY = 'self-management-webapp-v1';

// ─── Unified Life Area Taxonomy (used across ALL modules) ───
export const LIFE_AREAS = [
  'Agama',
  'Karir',
  'Keuangan',
  'Kesehatan',
  'Pembelajaran',
  'Personal',
  'Sosial & Keluarga',
  'Hobbies & Kreativitas',
] as const;
export type LifeArea = (typeof LIFE_AREAS)[number];

export const HABIT_AREAS = LIFE_AREAS;

export const WORK_STATUSES = [
  { id: 'wishlist', label: 'Belum Apply', labelEn: 'Wishlist', tone: 'amber' as const, progress: 10 },
  { id: 'applied', label: 'Applied', labelEn: 'Applied', tone: 'teal' as const, progress: 30 },
  { id: 'screening', label: 'Screening', labelEn: 'Screening', tone: 'indigo' as const, progress: 50 },
  { id: 'interview', label: 'Interview', labelEn: 'Interview', tone: 'green' as const, progress: 72 },
  { id: 'offer', label: 'Offer', labelEn: 'Offer', tone: 'green' as const, progress: 100 },
  { id: 'rejected', label: 'Rejected', labelEn: 'Rejected', tone: 'rose' as const, progress: 100 },
] as const;

export type WorkStatusId = (typeof WORK_STATUSES)[number]['id'];

export const WORK_STATUS_IDS = WORK_STATUSES.map((s) => s.id);

export const PRIORITY_OPTIONS = ['Low', 'Medium', 'High', 'P1', 'P2', 'P3'] as const;
export type Priority = (typeof PRIORITY_OPTIONS)[number];

export const TASK_STATUSES = ['todo', 'doing', 'done', 'inbox', 'planned', 'today', 'in_progress', 'blocked', 'completed', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PROJECT_STATUSES = ['active', 'paused', 'done'] as const;

export const LEARNING_STATUSES = ['to_learn', 'learning', 'completed'] as const;
export type LearningStatus = (typeof LEARNING_STATUSES)[number];

export const REVIEW_PERIODS = ['daily', 'weekly', 'monthly', 'yearly'] as const;
export type ReviewPeriod = (typeof REVIEW_PERIODS)[number];

export const MOOD_EMOJIS = ['1', '2', '3', '4', '5'] as const;

export const NAV_ITEMS = [
  // Core & Productivity
  { id: 'dashboard', path: '/', icon: 'layout', labelKey: 'nav_dashboard' as const, section: 'core' },
  { id: 'planning', path: '/planning', icon: 'calendar', labelKey: 'nav_planning' as const, section: 'productivity' },
  { id: 'projects', path: '/projects', icon: 'checkSquare', labelKey: 'nav_projects' as const, section: 'productivity' },
  { id: 'goals', path: '/goals', icon: 'target', labelKey: 'nav_goals' as const, section: 'productivity' },
  { id: 'habits', path: '/habits', icon: 'check', labelKey: 'nav_habits' as const, section: 'productivity' },
  { id: 'capture', path: '/capture', icon: 'plus', labelKey: 'nav_capture' as const, section: 'productivity' },

  // Wellness & Reflection
  { id: 'health', path: '/health', icon: 'activity', labelKey: 'nav_health' as const, section: 'wellness' },
  { id: 'journal', path: '/journal', icon: 'journal', labelKey: 'nav_journal' as const, section: 'wellness' },
  { id: 'learning', path: '/learning', icon: 'book', labelKey: 'nav_learning' as const, section: 'wellness' },
  { id: 'rules', path: '/rules', icon: 'compass', labelKey: 'nav_rules' as const, section: 'wellness' },
  { id: 'mirror', path: '/mirror', icon: 'mirror', labelKey: 'nav_mirror' as const, section: 'wellness' },

  // Career & Finance
  { id: 'finance', path: '/finance', icon: 'wallet', labelKey: 'nav_finance' as const, section: 'growth' },
  { id: 'work', path: '/work', icon: 'briefcase', labelKey: 'nav_work' as const, section: 'growth' },
  { id: 'reviews', path: '/reviews', icon: 'sparkles', labelKey: 'nav_reviews' as const, section: 'growth' },
  { id: 'reports', path: '/reports', icon: 'barChart', labelKey: 'nav_reports' as const, section: 'growth' },

  // System
  { id: 'settings', path: '/settings', icon: 'settings', labelKey: 'nav_settings' as const, section: 'system' },
] as const;

export const SELF_AWARENESS_DOMAINS = [
  { key: 'komunikasi', label: 'Komunikasi', labelEn: 'Communication', icon: 'journal' },
  { key: 'networking', label: 'Networking & Relasi', labelEn: 'Networking & Relationships', icon: 'globe' },
  { key: 'kepemimpinan', label: 'Kepemimpinan', labelEn: 'Leadership', icon: 'shield' },
  { key: 'manajemen_waktu', label: 'Manajemen Waktu', labelEn: 'Time Management', icon: 'calendar' },
  { key: 'personal_branding', label: 'Personal Branding', labelEn: 'Personal Branding', icon: 'star' },
  { key: 'keterampilan_teknis', label: 'Keterampilan Teknis', labelEn: 'Technical Skills', icon: 'zap' },
  { key: 'kesehatan_mental', label: 'Kesehatan Emosional', labelEn: 'Emotional Health', icon: 'activity' },
] as const;

export const GROWTH_GOAL_STATUSES = [
  { id: 'not_started', label: 'Belum Mulai', labelEn: 'Not Started', tone: 'gray' as const, progress: 0 },
  { id: 'in_progress', label: 'Berjalan', labelEn: 'In Progress', tone: 'teal' as const, progress: 50 },
  { id: 'achieved', label: 'Tercapai', labelEn: 'Achieved', tone: 'green' as const, progress: 100 },
  { id: 'stopped', label: 'Dihentikan', labelEn: 'Stopped', tone: 'amber' as const, progress: 100 },
] as const;

export const FEEDBACK_MIN_RESPONSES = 3;

