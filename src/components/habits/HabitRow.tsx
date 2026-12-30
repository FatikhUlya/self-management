'use client';

// One habit: check it off for the chosen day in one tap; the last 7 days
// can be checked from the dots on wider screens.
import { ListItem } from '@/components/ui/ListItem';
import { Checkbox } from '@/components/ui/Checkbox';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { addDays, formatDate } from '@/lib/date';
import { PROJECT_AREA_LABEL } from '@/lib/data/tables/projects';
import {
  frequencyOf, isDoneOn, satisfiedOn, streakOf, targetOf, weekCount, weekTargetMet,
  type Habit, type LogIndex,
} from '@/lib/data/tables/habits';

interface HabitRowProps {
  habit: Habit;
  index: LogIndex;
  /** The day being checked. */
  date: string;
  today: string;
  onToggle: (habit: Habit, date: string) => void;
  onOpen: (habit: Habit) => void;
  onArchive: (habit: Habit, archived: boolean) => void;
  onDelete: (habit: Habit) => void;
}

export function HabitRow({ habit, index, date, today, onToggle, onOpen, onArchive, onDelete }: HabitRowProps) {
  const { t, locale } = useI18n();
  const done = isDoneOn(index, habit.id, date);
  const weekly = frequencyOf(habit) === 'weekly';
  const streak = streakOf(habit, index, today);
  const areaKey = PROJECT_AREA_LABEL[habit.area as keyof typeof PROJECT_AREA_LABEL];
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));

  const meta = [
    weekly ? (
      <span key="w" className={cn(satisfiedOn(habit, index, date) && 'text-success')}>
        {t('hab_week_progress', { done: weekCount(index, habit.id, date), target: targetOf(habit) })}
        {weekTargetMet(habit, index, date) && ` · ${t('hab_week_met')}`}
      </span>
    ) : (
      <span key="d">{t('hab_freq_daily')}</span>
    ),
    streak.count > 0 ? (
      <span key="s" className="inline-flex items-center gap-1">
        <Icon name="zap" size={14} />
        {t(streak.unit === 'day' ? 'hab_streak_days' : 'hab_streak_weeks', { count: streak.count })}
      </span>
    ) : null,
    habit.area ? <span key="a">{areaKey ? t(areaKey) : habit.area}</span> : null,
  ].filter(Boolean);

  return (
    <ListItem
      title={habit.name}
      meta={meta}
      leading={
        <Checkbox
          checked={done}
          onCheckedChange={() => onToggle(habit, date)}
          aria-label={done ? t('hab_mark_open', { name: habit.name }) : t('hab_mark_done', { name: habit.name })}
          size="lg"
        />
      }
      trailing={
        <div className="hidden items-center gap-1 sm:flex" role="group" aria-label={t('hab_last_7_days', { name: habit.name })}>
          {days.map((d) => {
            const on = isDoneOn(index, habit.id, d);
            const future = d > today;
            return (
              <button
                key={d}
                type="button"
                disabled={future}
                onClick={() => onToggle(habit, d)}
                aria-pressed={on}
                aria-label={`${formatDate(d, locale, 'short')}: ${on ? t('hab_done') : t('hab_not_done')}`}
                title={formatDate(d, locale, 'short')}
                className="flex h-8 w-7 flex-col items-center justify-center gap-0.5 rounded-sm disabled:opacity-40"
              >
                <span className={cn('text-caption leading-none', d === date ? 'font-medium text-fg' : 'text-fg-muted')}>
                  {formatDate(d, locale, 'weekdayNarrow')}
                </span>
                <span className={cn('h-3.5 w-3.5 rounded-full border', on ? 'border-success bg-success' : 'border-border-strong')} />
              </button>
            );
          })}
        </div>
      }
      onClick={() => onOpen(habit)}
      actions={[
        { label: t('ui_edit'), icon: 'edit', onSelect: () => onOpen(habit) },
        { label: t('hab_archive'), icon: 'package', onSelect: () => onArchive(habit, true) },
        { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => onDelete(habit) },
      ]}
    />
  );
}
