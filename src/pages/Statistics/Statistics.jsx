import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useYearRecords } from '@/hooks/useWorkRecords';
import { calculateMonthlySummary, formatHoursMinutes } from '@/utils/salaryCalculations';
import { getMonthShortLabel } from '@/utils/dateUtils';
import { Skeleton } from '@/components/ui/Skeleton';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';

const CHART_HEIGHT = 150;

/** A round axis maximum just above the data, e.g. 1.82M -> 2M, 430K -> 500K. */
function niceMax(value) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * magnitude >= value) ?? 10;
  return step * magnitude;
}

export function Statistics() {
  const { t } = useLanguage();
  const { formatCurrency, formatSignedCurrency, formatCompactCurrency } = useCurrency();
  const { user } = useAuth();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [picked, setPicked] = useState(null);
  const { records, loading } = useYearRecords(user?.uid, year);

  const months = useMemo(() => {
    const byMonth = Array.from({ length: 12 }, () => []);
    records.forEach((r) => byMonth[Number(r.date.slice(5, 7)) - 1].push(r));
    return byMonth.map((monthRecords, month) => ({ month, summary: calculateMonthlySummary(monthRecords) }));
  }, [records]);

  const yearTotal = useMemo(() => calculateMonthlySummary(records), [records]);
  const best = months.reduce((a, b) => (b.summary.netSalary > a.summary.netSalary ? b : a), months[0]);
  const hasData = yearTotal.recordCount > 0;
  const axisMax = niceMax(Math.max(...months.map((m) => m.summary.netSalary)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * axisMax);
  const isThisYear = year === now.getFullYear();

  // Selected month for the readout: the user's pick, else this month (this year) or the best month.
  const selected = picked ?? (isThisYear ? now.getMonth() : best.month);
  const selectedSummary = months[selected].summary;

  function changeYear(delta) {
    setYear((y) => y + delta);
    setPicked(null);
  }

  return (
    <div className="px-4 sm:px-5 pt-4 pb-6 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--ink)]">{t('Statistics')}</h1>
        <div className="flex items-center rounded-2xl bg-[var(--paper-raised)] border border-[var(--border)] p-0.5">
          <button onClick={() => changeYear(-1)} aria-label={t('Previous year')} className="w-10 h-10 flex items-center justify-center rounded-xl text-[var(--ink-soft)] hover:bg-[var(--border-soft)]">
            <ChevronLeft size={18} />
          </button>
          <span className="text-[15px] font-extrabold tabular px-1 text-[var(--ink)]">{year}</span>
          <button onClick={() => changeYear(1)} aria-label={t('Next year')} className="w-10 h-10 flex items-center justify-center rounded-xl text-[var(--ink-soft)] hover:bg-[var(--border-soft)]">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-3xl" />
          <Skeleton className="h-48 w-full rounded-3xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-[var(--accent)] text-white p-3 min-w-0">
              <p className="text-[12px] font-semibold">{t('Net pay')}</p>
              <p className="text-[19px] font-extrabold tracking-tight tabular truncate" title={formatCurrency(yearTotal.netSalary)}>{formatCompactCurrency(yearTotal.netSalary)}</p>
            </div>
            <div className="rounded-2xl bg-[var(--paper-raised)] border border-[var(--border)] p-3 min-w-0">
              <p className="text-[12px] font-semibold text-[var(--ink-soft)]">{t('Hours')}</p>
              <p className="text-[19px] font-extrabold tracking-tight tabular truncate text-[var(--ink)]">{Math.round(yearTotal.totalHours).toLocaleString('en-US')}h</p>
            </div>
            <div className="rounded-2xl bg-[var(--paper-raised)] border border-[var(--border)] p-3 min-w-0">
              <p className="text-[12px] font-semibold text-[var(--ink-soft)]">{t('Best month')}</p>
              <p className="text-[19px] font-extrabold tracking-tight truncate text-[var(--ink)]">{hasData ? getMonthShortLabel(best.month).slice(0, 3) : '—'}</p>
            </div>
          </div>

          <section className="rounded-3xl bg-[var(--paper-raised)] border border-[var(--border)] p-4">
            <h2 className="text-[15px] font-bold text-[var(--ink)]">{t('Net pay by month')}</h2>
            <p className="text-[13px] font-semibold text-[var(--ink-soft)] tabular mb-3" aria-live="polite">
              {getMonthShortLabel(selected)} · {formatCurrency(selectedSummary.netSalary)} · {formatHoursMinutes(selectedSummary.totalHours)}
            </p>

            {hasData ? (
              <>
                <div className="flex gap-1.5">
                  <div className="relative w-9 shrink-0 text-[10px] font-semibold text-[var(--ink-faint)]" style={{ height: CHART_HEIGHT }} aria-hidden="true">
                    {ticks.map((tick) => (
                      <span key={tick} className="absolute right-0 leading-none tabular" style={{ bottom: Math.max(0, (tick / axisMax) * CHART_HEIGHT - 4) }}>
                        {tick === 0 ? '0' : formatCompactCurrency(tick).replace(/^[^\d]+/, '')}
                      </span>
                    ))}
                  </div>
                  <div className="relative flex-1" style={{ height: CHART_HEIGHT }}>
                    {ticks.map((tick) => (
                      <div key={tick} className="absolute inset-x-0 h-px" style={{ bottom: (tick / axisMax) * CHART_HEIGHT, background: tick === 0 ? 'var(--border)' : 'var(--border-soft)' }} />
                    ))}
                    <div className="absolute inset-0 flex items-end">
                      {months.map(({ month, summary }) => (
                        <button
                          key={month}
                          onMouseEnter={() => setPicked(month)}
                          onFocus={() => setPicked(month)}
                          onClick={() => setPicked(month)}
                          aria-label={`${getMonthShortLabel(month)}: ${formatCurrency(summary.netSalary)}`}
                          aria-pressed={selected === month}
                          className="flex-1 h-full flex items-end justify-center px-[3px]"
                        >
                          <span
                            className="block w-full max-w-[18px] rounded-t-[4px] transition-all duration-300"
                            style={{
                              height: summary.netSalary > 0 ? Math.max(3, (summary.netSalary / axisMax) * CHART_HEIGHT) : 0,
                              background: selected === month ? 'var(--accent-strong)' : 'var(--accent)',
                            }}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex gap-1.5 mt-1.5" aria-hidden="true">
                  <div className="w-9 shrink-0" />
                  <div className="flex-1 flex">
                    {months.map(({ month }) => (
                      <span key={month} className={`flex-1 text-center text-[10px] font-bold ${selected === month ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'}`}>
                        {getMonthShortLabel(month)[0]}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="py-10 text-center text-[14px] font-semibold text-[var(--ink-faint)]">{t('No records')}</p>
            )}

            <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-[var(--border-soft)] text-[13px]">
              <p className="text-[var(--ink-soft)] font-semibold">{t('Gross')}: <span className="text-[var(--ink)] font-bold tabular">{formatCurrency(yearTotal.grossSalary)}</span></p>
              <p className="text-[var(--ink-soft)] font-semibold text-right">{t('Tax')}: <span className="text-[var(--negative)] font-bold tabular">{formatSignedCurrency(-yearTotal.taxAmount)}</span></p>
            </div>
          </section>

          <section className="rounded-3xl bg-[var(--paper-raised)] border border-[var(--border)] px-4 py-1">
            {months.map(({ month, summary }, index) => (
              <button
                key={month}
                onClick={() => setPicked(month)}
                className={`w-full flex items-center justify-between min-h-[54px] text-left ${index < 11 ? 'border-b border-[var(--border-soft)]' : ''} ${summary.recordCount === 0 ? 'opacity-50' : ''}`}
              >
                <span className="flex flex-col">
                  <span className={`text-[14px] font-bold ${selected === month ? 'text-[var(--accent-ink)]' : 'text-[var(--ink)]'}`}>{getMonthShortLabel(month)}</span>
                  <span className="text-[12px] font-semibold text-[var(--ink-faint)] tabular">
                    {summary.recordCount === 0 ? t('No records') : `${formatHoursMinutes(summary.totalHours)} · ${summary.recordCount} ${t('days')}`}
                  </span>
                </span>
                <span className="text-[15px] font-extrabold tabular text-[var(--ink)]">{formatCurrency(summary.netSalary)}</span>
              </button>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
