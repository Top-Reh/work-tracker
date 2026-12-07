import { Check, Plus } from 'lucide-react';
import { formatHoursMinutes } from '@/utils/salaryCalculations';
import { fromDateKey } from '@/utils/dateUtils';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';

const QUICK_HOURS = [4, 6, 8];

/**
 * One-tap logging for today. Not logged yet: "Same as last" plus 4h / 6h / 8h chips and
 * Custom (the full form). Already logged: today's total, and a button to add more.
 */
export function TodayCard({ dateKey, record, last, saving, onQuickLog, onOpen }) {
  const { t } = useLanguage();
  const { formatCurrency } = useCurrency();
  const dateLabel = fromDateKey(dateKey).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <section className="mx-4 sm:mx-5 rounded-3xl bg-[var(--paper-raised)] border border-[var(--border)] p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[var(--ink)]">{t('Today')} · {dateLabel}</h2>
        {record ? (
          <span className="flex items-center gap-1 rounded-full bg-[var(--work-soft)] text-[var(--work-strong)] px-2.5 py-1 text-[12px] font-bold">
            <Check size={13} strokeWidth={3} aria-hidden="true" />
            {t('Logged')}
          </span>
        ) : (
          <span className="rounded-full bg-[var(--warm-bg)] text-[var(--warm-ink)] px-2.5 py-1 text-[12px] font-bold">{t('Not logged yet')}</span>
        )}
      </div>

      {record ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px] font-semibold text-[var(--ink-soft)] tabular">
            {formatHoursMinutes(record.totalHours)} · <span className="text-[var(--work-strong)] font-extrabold">{formatCurrency(record.netSalary)}</span>
          </p>
          <button
            onClick={onOpen}
            className="shrink-0 min-h-[44px] px-4 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[14px] font-bold flex items-center gap-1.5"
          >
            <Plus size={16} aria-hidden="true" />
            {t('Add more')}
          </button>
        </div>
      ) : (
        <>
          {last && (
            <button
              onClick={() => onQuickLog(last)}
              disabled={saving}
              className="min-h-[48px] rounded-2xl bg-[var(--accent)] text-[var(--on-accent)] text-[15px] font-bold flex items-center justify-center gap-2 hover:bg-[var(--accent-strong)] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              <Check size={18} strokeWidth={2.6} aria-hidden="true" />
              {t('Same as last')} · {formatHoursMinutes(last.hours + last.minutes / 60)}
            </button>
          )}
          <div className="grid grid-cols-4 gap-2">
            {QUICK_HOURS.map((hours) => (
              <button
                key={hours}
                onClick={() => onQuickLog({ hours, minutes: 0, startTime: null, endTime: null })}
                disabled={saving}
                aria-label={`${t('Log')} ${hours}h`}
                className="min-h-[46px] rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[15px] font-bold active:scale-95 transition-transform disabled:opacity-50"
              >
                {hours}h
              </button>
            ))}
            <button
              onClick={onOpen}
              className="min-h-[46px] rounded-2xl border border-dashed border-[var(--ink-faint)] text-[var(--ink)] text-[14px] font-bold active:scale-95 transition-transform"
            >
              {t('Custom')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
