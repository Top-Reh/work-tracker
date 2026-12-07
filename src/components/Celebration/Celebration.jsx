import { useEffect, useRef } from 'react';
import { Check, Flame } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useStreakLabel } from '@/hooks/useStreakLabel';

// Fixed confetti layout (direction + color) so it looks the same every time.
const CONFETTI = [
  { dx: '-90px', dy: '-70px', color: 'var(--accent)', shape: '50%' },
  { dx: '80px', dy: '-80px', color: 'var(--warm-ink)', shape: '2px' },
  { dx: '-110px', dy: '10px', color: 'var(--work)', shape: '2px' },
  { dx: '105px', dy: '5px', color: 'var(--sunday)', shape: '50%' },
  { dx: '-60px', dy: '-110px', color: 'var(--heat-3)', shape: '2px' },
  { dx: '55px', dy: '-115px', color: 'var(--accent)', shape: '2px' },
  { dx: '-95px', dy: '60px', color: 'var(--warm-ink)', shape: '50%' },
  { dx: '90px', dy: '65px', color: 'var(--work)', shape: '50%' },
];

/**
 * "Nice work today!" view shown after logging time: confetti, a check mark,
 * what was saved, the streak, and the month's total so far.
 */
export function Celebration({ duration, earned, streak, monthTotal, onDone, doneLabel }) {
  const { t } = useLanguage();
  const streakLabel = useStreakLabel();
  const doneRef = useRef(null);

  useEffect(() => {
    doneRef.current?.focus();
  }, []);

  return (
    <div className="flex flex-col items-center text-center gap-3 py-4" role="status">
      <div className="relative w-28 h-28 my-2">
        {CONFETTI.map((piece, index) => (
          <span
            key={index}
            aria-hidden="true"
            className="confetti-piece absolute left-1/2 top-1/2 w-2.5 h-2.5"
            style={{ '--dx': piece.dx, '--dy': piece.dy, background: piece.color, borderRadius: piece.shape, animationDelay: `${index * 30}ms` }}
          />
        ))}
        <div className="animate-pop w-28 h-28 rounded-full bg-[var(--work-soft)] flex items-center justify-center">
          <div className="w-20 h-20 rounded-full bg-[var(--work)] text-white flex items-center justify-center">
            <Check size={42} strokeWidth={3} aria-hidden="true" />
          </div>
        </div>
      </div>

      <h2 className="m-0 text-[24px] font-extrabold tracking-tight text-[var(--ink)]">{t('Nice work today!')}</h2>
      <p className="m-0 text-[15px] font-semibold text-[var(--ink-soft)]">
        {duration} {t('saved')} · <span className="text-[var(--work-strong)] font-extrabold tabular">+{earned}</span>
      </p>

      {streak > 0 && (
        <span className="flex items-center gap-1.5 rounded-full bg-[var(--warm-bg)] text-[var(--warm-ink)] px-3.5 py-2 text-[14px] font-bold">
          <Flame size={16} aria-hidden="true" />
          {streakLabel(streak)}
        </span>
      )}

      {monthTotal && (
        <div className="w-full flex items-baseline justify-between rounded-2xl bg-[var(--paper)] border border-[var(--border)] px-4 py-3 mt-2">
          <span className="text-[14px] font-semibold text-[var(--ink-soft)]">{t('This month so far')}</span>
          <span className="text-[19px] font-extrabold text-[var(--ink)] tabular">{monthTotal}</span>
        </div>
      )}

      <button
        ref={doneRef}
        onClick={onDone}
        className="w-full min-h-[52px] mt-2 rounded-2xl bg-[var(--ink)] text-[var(--paper)] text-[16px] font-bold active:scale-[0.98] transition-transform"
      >
        {doneLabel ?? t('Done')}
      </button>
    </div>
  );
}
