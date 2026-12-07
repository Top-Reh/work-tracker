import { Link } from 'react-router-dom';
import { Target } from 'lucide-react';
import { formatHoursMinutes } from '@/utils/salaryCalculations';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';

const RING_RADIUS = 32;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** The month's net pay in a bold blue card, with progress toward the monthly goal. */
export function MonthHero({ monthLabel, summary, goal, hourlyRate, taxRate }) {
  const { t } = useLanguage();
  const { formatCurrency, formatSignedCurrency } = useCurrency();
  const hasGoal = goal > 0;
  const progress = hasGoal ? Math.min(summary.netSalary / goal, 1) : 0;
  const percent = hasGoal ? Math.floor((summary.netSalary / goal) * 100) : 0;

  return (
    <section className="mx-4 sm:mx-5 rounded-3xl bg-[var(--accent)] text-white p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex flex-col gap-1">
          <p className="text-[13px] font-semibold">{monthLabel} · {t('Net pay')}</p>
          <p className="text-[32px] sm:text-[38px] leading-none font-extrabold tracking-tight tabular break-all">
            {formatCurrency(summary.netSalary)}
          </p>
          <p className="text-[13px] font-medium tabular">
            {formatHoursMinutes(summary.totalHours)} {t('worked')} · {formatCurrency(summary.grossSalary)} {t('gross')}
          </p>
        </div>

        {hasGoal ? (
          <div className="relative w-[78px] h-[78px] shrink-0">
            <svg width="78" height="78" viewBox="0 0 78 78" role="img" aria-label={`${percent}% ${t('of goal')}`}>
              <circle cx="39" cy="39" r={RING_RADIUS} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="8" />
              <circle
                cx="39" cy="39" r={RING_RADIUS} fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round"
                strokeDasharray={`${RING_LENGTH * progress} ${RING_LENGTH}`}
                transform="rotate(-90 39 39)"
                style={{ transition: 'stroke-dasharray 600ms ease-out' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
              <span className="text-[17px] font-extrabold leading-tight">{percent}%</span>
              <span className="text-[10px] font-semibold">{t('of goal')}</span>
            </div>
          </div>
        ) : (
          <Link
            to="/settings"
            className="shrink-0 flex flex-col items-center justify-center gap-1 w-[78px] h-[78px] rounded-full border-2 border-dashed border-white/60 text-white text-[11px] font-bold text-center leading-tight px-2"
          >
            <Target size={18} aria-hidden="true" />
            {t('Set a goal')}
          </Link>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 border-t border-white/30 pt-3.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold">{t('Goal')}</p>
          <p className="text-[14px] font-bold tabular truncate">{hasGoal ? formatCurrency(goal) : '—'}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold">{t('Tax')} {taxRate}%</p>
          <p className="text-[14px] font-bold tabular truncate">{formatSignedCurrency(-summary.taxAmount)}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold">{t('Hourly Rate')}</p>
          <p className="text-[14px] font-bold tabular truncate">{formatCurrency(hourlyRate)}</p>
        </div>
      </div>
    </section>
  );
}
