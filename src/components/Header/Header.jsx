import { ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import { getMonthLabel } from '@/utils/dateUtils';
import { useLanguage } from '@/context/LanguageContext';
import { useStreakLabel } from '@/hooks/useStreakLabel';

function greetingKey(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function Header({ year, month, onPrevMonth, onNextMonth, onToday, isCurrentMonth, name, streak }) {
  const { t } = useLanguage();
  const streakLabel = useStreakLabel();
  const firstName = (name ?? '').trim().split(/\s+/)[0];
  const greeting = t(greetingKey(new Date().getHours()));

  return (
    <div className="px-4 sm:px-5 pt-4 pb-2">
      <div className="flex items-center justify-between gap-3 min-h-[34px]">
        <p className="text-[14px] font-semibold text-[var(--ink-soft)] truncate">
          {firstName ? `${greeting}, ${firstName}` : greeting}
        </p>
        {streak > 0 && (
          <span className="shrink-0 flex items-center gap-1.5 rounded-full bg-[var(--warm-bg)] text-[var(--warm-ink)] px-3 py-1.5 text-[13px] font-bold">
            <Flame size={15} aria-hidden="true" />
            {streakLabel(streak)}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 mt-1">
        <div className="flex items-center -ml-2">
          <button
            onClick={onPrevMonth}
            aria-label={t('Previous month')}
            className="w-11 h-11 flex items-center justify-center rounded-xl text-[var(--ink-soft)] hover:bg-[var(--border-soft)] active:scale-95 transition-all"
          >
            <ChevronLeft size={20} />
          </button>
          <h1 className="text-[21px] sm:text-[23px] font-extrabold tracking-tight text-[var(--ink)] tabular">{getMonthLabel(year, month)}</h1>
          <button
            onClick={onNextMonth}
            aria-label={t('Next month')}
            className="w-11 h-11 flex items-center justify-center rounded-xl text-[var(--ink-soft)] hover:bg-[var(--border-soft)] active:scale-95 transition-all"
          >
            <ChevronRight size={20} />
          </button>
        </div>
        {!isCurrentMonth && (
          <button
            onClick={onToday}
            className="min-h-[36px] px-3.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[13px] font-bold"
          >
            {t('Today')}
          </button>
        )}
      </div>
    </div>
  );
}
