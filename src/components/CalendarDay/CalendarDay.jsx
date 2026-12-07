import { formatHoursMinutes } from '@/utils/salaryCalculations';
import { heatLevel } from '@/utils/streak';
import { useCurrency } from '@/context/CurrencyContext';
import { fromDateKey } from '@/utils/dateUtils';

/** One calendar cell. Logged days are shaded by hours worked (the heat map). */
export function CalendarDay({ cell, record, isSelected, onClick }) {
  const { formatCurrency } = useCurrency();
  const { isCurrentMonth, isToday, weekday, day } = cell;
  const fullDate = fromDateKey(cell.dateKey).toLocaleDateString(undefined, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });
  const level = record && isCurrentMonth ? heatLevel(record.totalHours) : 0;

  let dateColor = 'text-[var(--ink)]';
  if (!isCurrentMonth) dateColor = 'text-[var(--ink-faint)]';
  else if (level > 0) dateColor = '';
  else if (weekday === 0) dateColor = 'text-[var(--sunday)]';
  else if (weekday === 6) dateColor = 'text-[var(--saturday)]';

  const heatStyle = level > 0 ? { background: `var(--heat-${level})`, color: `var(--heat-fg-${level})` } : undefined;
  const ring = isSelected
    ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--paper-raised)]'
    : isToday
      ? 'ring-2 ring-[var(--accent)]'
      : '';

  return (
    <button
      onClick={onClick}
      style={heatStyle}
      aria-label={`${fullDate}${record ? `, ${formatHoursMinutes(record.totalHours)} logged, net salary ${formatCurrency(record.netSalary)}` : ', no work recorded'}${isToday ? ', today' : ''}`}
      className={`relative flex flex-col justify-between rounded-xl min-h-[52px] sm:min-h-[70px] p-1.5 text-left transition-all duration-150 active:scale-95
        ${!isCurrentMonth ? 'opacity-40 bg-transparent' : level === 0 ? 'bg-[var(--border-soft)] hover:brightness-95' : 'hover:brightness-105'}
        ${ring}`}
    >
      <span className={`text-[12px] font-bold leading-none tabular ${dateColor}`}>{day}</span>

      {record && isCurrentMonth && (
        <span className="flex flex-col items-end gap-0.5 w-full">
          <span className="text-[11px] leading-none font-bold tabular whitespace-nowrap">{formatHoursMinutes(record.totalHours)}</span>
          <span className="text-[10px] leading-none font-semibold tabular hidden sm:block opacity-90">{formatCurrency(record.netSalary)}</span>
        </span>
      )}
    </button>
  );
}
