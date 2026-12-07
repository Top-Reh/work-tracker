import { buildCalendarGrid, getWeekdayLabels } from '@/utils/dateUtils';
import { CalendarDay } from '@/components/CalendarDay/CalendarDay';
import { useLanguage } from '@/context/LanguageContext';

const BURMESE_WEEKDAYS = ['တနင်္ဂနွေ','တနင်္လာ','အင်္ဂါ','ဗုဒ္ဓဟူး','ကြာသပတေး','သောကြာ','စနေ'];

export function Calendar({ year, month, recordsByDate, selectedDate, onSelectDate }) {
  const { language, t } = useLanguage();
  const cells = buildCalendarGrid(year, month);
  // Drop a trailing week that belongs entirely to the next month.
  const visible = cells.slice(35).some((c) => c.isCurrentMonth) ? cells : cells.slice(0, 35);
  const weekdayLabels = language === 'my' ? BURMESE_WEEKDAYS : getWeekdayLabels();

  return (
    <section className="mx-4 sm:mx-5 rounded-3xl bg-[var(--paper-raised)] border border-[var(--border)] p-3 sm:p-4">
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1">
        {weekdayLabels.map((label, i) => (
          <div key={label} className={`text-center text-[11px] font-bold py-1.5 truncate
            ${i === 0 ? 'text-[var(--sunday)]' : i === 6 ? 'text-[var(--saturday)]' : 'text-[var(--ink-faint)]'}`}>
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {visible.map((cell) => (
          <CalendarDay key={cell.dateKey} cell={cell} record={recordsByDate.get(cell.dateKey)}
            isSelected={selectedDate === cell.dateKey} onClick={() => onSelectDate(cell.dateKey)} />
        ))}
      </div>
      <div className="flex items-center justify-end gap-1 mt-3 text-[11px] font-semibold text-[var(--ink-faint)]" aria-hidden="true">
        <span className="mr-1">{t('Fewer hours')}</span>
        {[1, 2, 3, 4].map((level) => (
          <span key={level} className="w-3 h-3 rounded-[3px]" style={{ background: `var(--heat-${level})` }} />
        ))}
        <span className="ml-1">{t('More')}</span>
      </div>
    </section>
  );
}
