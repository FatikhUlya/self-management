'use client';

import { cn } from '@/lib/utils';
import { getPeriod, shiftPeriod, PERIOD_TYPES, type PeriodType } from '@/lib/period';
import { todayISO } from '@/lib/date';
import { useI18n } from '@/lib/i18n/context';
import type { TranslationKey } from '@/lib/i18n/id';
import { IconButton } from './IconButton';
import { SegmentedControl } from './SegmentedControl';

export interface PeriodNavigatorProps {
  type: PeriodType;
  /** Any date inside the period. */
  anchor: string;
  onChange: (type: PeriodType, anchor: string) => void;
  /** Which period types can be chosen. One type hides the switcher. */
  types?: PeriodType[];
  className?: string;
}

const TYPE_LABEL: Record<PeriodType, TranslationKey> = {
  day: 'ui_period_day',
  week: 'ui_period_week',
  month: 'ui_period_month',
  quarter: 'ui_period_quarter',
  year: 'ui_period_year',
};

const CURRENT_LABEL: Record<PeriodType, TranslationKey> = {
  day: 'ui_today',
  week: 'ui_this_week',
  month: 'ui_this_month',
  quarter: 'ui_this_quarter',
  year: 'ui_this_year',
};

/** Week / month / quarter / year switcher with ‹ › and a jump back to now. */
export function PeriodNavigator({ type, anchor, onChange, types = PERIOD_TYPES, className }: PeriodNavigatorProps) {
  const { t, locale } = useI18n();
  const period = getPeriod(type, anchor, locale);
  const today = todayISO();
  const isCurrent = today >= period.start && today <= period.end;
  return (
    <div className={cn('flex flex-col gap-2 md:flex-row md:items-center md:justify-between', className)}>
      {types.length > 1 && (
        <SegmentedControl
          label={t('ui_period_type')}
          value={type}
          onChange={(next) => onChange(next, anchor)}
          options={types.map((p) => ({ value: p, label: t(TYPE_LABEL[p]) }))}
        />
      )}
      <div className="flex items-center gap-1">
        <IconButton icon="chevronLeft" label={t('ui_prev')} onClick={() => onChange(type, shiftPeriod(type, anchor, -1))} />
        <p className="min-w-[10rem] text-center text-sm font-medium tabular-nums text-fg" aria-live="polite">
          {period.label}
        </p>
        <IconButton icon="chevronRight" label={t('ui_next')} onClick={() => onChange(type, shiftPeriod(type, anchor, 1))} />
        {!isCurrent && (
          <button
            type="button"
            onClick={() => onChange(type, today)}
            className="h-10 whitespace-nowrap rounded-md px-3 text-sm font-medium text-primary-text hover:bg-primary-soft coarse:min-h-11"
          >
            {t(CURRENT_LABEL[type])}
          </button>
        )}
      </div>
    </div>
  );
}
