import { useEffect, useRef, useState } from 'react';
import { X, Plus, Minus, ChevronRight, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ConfirmDialog } from '@/components/ConfirmDialog/ConfirmDialog';
import { Celebration } from '@/components/Celebration/Celebration';
import { calculateRecord, calculateDurationFromTimes, formatHoursMinutes } from '@/utils/salaryCalculations';
import { fromDateKey, formatTimeLabel } from '@/utils/dateUtils';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';

export function WorkRecordModal({
  open,
  dateKey,
  entries,
  defaultHourlyRate,
  defaultTaxRate,
  saving,
  streak,
  monthTotal,
  onClose,
  onSaveEntry,
  onDeleteEntry,
}) {
  const { t } = useLanguage();
  const { formatCurrency, formatSignedCurrency, currencySymbol } = useCurrency();
  const lastRangeKey = 'work-tracker-last-time-range';
  const lastDurationKey = 'work-tracker-last-duration';
  const entryModeKey = 'work-tracker-entry-mode';
  const [mode, setMode] = useState('list'); // 'list' | 'form' | 'done'
  const [activeEntryId, setActiveEntryId] = useState(null);
  const [entryMode, setEntryMode] = useState('hours'); // 'hours' | 'range'
  const [durationHours, setDurationHours] = useState(8);
  const [durationMinutes, setDurationMinutes] = useState(0);
  const [savedEntry, setSavedEntry] = useState(null);

  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [hourlyRate, setHourlyRate] = useState(String(defaultHourlyRate));
  const [taxRate, setTaxRate] = useState(String(defaultTaxRate));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dialogRef = useRef(null);
  const returnFocusRef = useRef(null);

  // Decide the starting view only when the modal opens for a (possibly new) date,
  // deliberately NOT reactive to `entries` itself, so a successful save doesn't
  // yank the view around once Firestore's real-time update comes back.
  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement;
    const dialog = dialogRef.current;
    const focusTarget = dialog?.querySelector('button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
    (focusTarget || dialog)?.focus();

    function keepFocusInside(event) {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', keepFocusInside);
    setMode(entries.length > 0 ? 'list' : 'form');
    setActiveEntryId(null);
    resetFormToDefaults();
    setErrors({});
    return () => {
      document.removeEventListener('keydown', keepFocusInside);
      if (returnFocusRef.current?.isConnected) returnFocusRef.current.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dateKey]);

  function resetFormToDefaults() {
    let lastRange = { startTime: '', endTime: '' };
    try {
      const savedRange = JSON.parse(localStorage.getItem(lastRangeKey) || 'null');
      if (savedRange?.startTime && savedRange?.endTime) lastRange = savedRange;
    } catch {
      // Ignore an invalid saved time preference.
    }
    const latestDayEntry = [...entries].reverse().find((entry) => entry.startTime && entry.endTime);
    if (!lastRange.startTime && latestDayEntry) {
      lastRange = { startTime: latestDayEntry.startTime, endTime: latestDayEntry.endTime };
    }
    setStartTime(lastRange.startTime || '');
    setEndTime(lastRange.endTime || '');

    // Start in whichever entry mode the user used last; people who already use
    // start/end times keep that, everyone else gets the simpler hours mode.
    let savedMode = null;
    let lastDuration = { hours: 8, minutes: 0 };
    try {
      savedMode = localStorage.getItem(entryModeKey);
      const parsed = JSON.parse(localStorage.getItem(lastDurationKey) || 'null');
      if (Number.isFinite(parsed?.hours) && Number.isFinite(parsed?.minutes)) lastDuration = parsed;
    } catch {
      // Ignore invalid saved preferences.
    }
    setEntryMode(savedMode === 'range' || savedMode === 'hours' ? savedMode : lastRange.startTime ? 'range' : 'hours');
    setDurationHours(lastDuration.hours);
    setDurationMinutes(lastDuration.minutes);
    setHourlyRate(String(defaultHourlyRate));
    setTaxRate(String(defaultTaxRate));
    setNote('');
  }

  function openAddForm() {
    setActiveEntryId(null);
    resetFormToDefaults();
    setErrors({});
    setMode('form');
  }

  function openEditForm(entry) {
    setActiveEntryId(entry.id);
    setHourlyRate(String(entry.hourlyRate));
    setTaxRate(String(entry.taxRate));
    setNote(entry.note ?? '');
    setStartTime(entry.startTime || '');
    setEndTime(entry.endTime || '');
    setEntryMode(entry.startTime && entry.endTime ? 'range' : 'hours');
    setDurationHours(entry.hours);
    setDurationMinutes(entry.minutes);
    setErrors({});
    setMode('form');
  }

  /** Steps the hours-mode duration, kept within 0h–24h. */
  function stepDuration(deltaMinutes) {
    const total = Math.min(24 * 60, Math.max(0, durationHours * 60 + durationMinutes + deltaMinutes));
    setDurationHours(Math.floor(total / 60));
    setDurationMinutes(total % 60);
  }

  function pickDuration(hours) {
    setDurationHours(hours);
    setDurationMinutes(0);
  }

  if (!open) return null;

  const rangeDuration = calculateDurationFromTimes(startTime, endTime);
  const numHours = entryMode === 'range' ? rangeDuration.hours : durationHours;
  const numMinutes = entryMode === 'range' ? rangeDuration.minutes : durationMinutes;
  const numRate = Number(hourlyRate) || 0;
  const numTax = Number(taxRate) || 0;
  const calc = calculateRecord(numHours, numMinutes, numRate, numTax);

  const dateLabel = fromDateKey(dateKey).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const dayTotalHours = entries.reduce((sum, e) => sum + e.totalHours, 0);
  const dayTotalNet = entries.reduce((sum, e) => sum + e.netSalary, 0);

  function validate() {
    const next = {};
    if (entryMode === 'range') {
      if (!startTime || !endTime) next.hours = t('Enter both a start and end time.');
      else if (numHours === 0 && numMinutes === 0) next.hours = t('Start and end time cannot be the same.');
    } else if (numHours === 0 && numMinutes === 0) {
      next.hours = t('Add at least a few minutes.');
    }
    if (Number.isNaN(numRate) || numRate < 0) next.hourlyRate = 'Hourly rate cannot be negative.';
    if (Number.isNaN(numTax) || numTax < 0 || numTax > 100) next.taxRate = 'Enter a value between 0 and 100.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave() {
    if (!validate()) return;
    const isRange = entryMode === 'range';
    const saved = await onSaveEntry(activeEntryId, {
      hours: numHours,
      minutes: numMinutes,
      hourlyRate: numRate,
      taxRate: numTax,
      note: note.trim(),
      startTime: isRange ? startTime : null,
      endTime: isRange ? endTime : null,
    });
    if (saved) {
      try {
        localStorage.setItem(entryModeKey, entryMode);
        if (isRange) localStorage.setItem(lastRangeKey, JSON.stringify({ startTime, endTime }));
        else localStorage.setItem(lastDurationKey, JSON.stringify({ hours: numHours, minutes: numMinutes }));
      } catch {
        // The work record is still saved if local preferences are unavailable.
      }
      if (activeEntryId) {
        setMode('list');
      } else {
        setSavedEntry(saved);
        setMode('done');
      }
    }
  }

  async function handleConfirmDelete() {
    setConfirmDelete(false);
    const result = await onDeleteEntry(activeEntryId);
    if (result.success) {
      if (result.emptied) onClose();
      else setMode('list');
    }
  }

  function handleCancelForm() {
    if (entries.length > 0) setMode('list');
    else onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="animate-sheet w-full sm:max-w-md bg-[var(--paper-raised)] rounded-t-[28px] sm:rounded-[28px] px-4 sm:px-5 pt-3 sm:pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-h-[92dvh] overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={mode === 'done' ? undefined : 'work-record-dialog-title'}
        aria-label={mode === 'done' ? t('Nice work today!') : undefined}
        tabIndex={-1}
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--border)] mx-auto mb-3" aria-hidden="true" />
        {mode === 'done' && savedEntry ? (
          <Celebration
            duration={formatHoursMinutes(savedEntry.totalHours)}
            earned={formatCurrency(savedEntry.netSalary)}
            streak={streak}
            monthTotal={monthTotal}
            onDone={onClose}
          />
        ) : mode === 'list' ? (
          <>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[13px] text-[var(--ink-faint)] font-medium">
                  {entries.length} time{entries.length === 1 ? '' : 's'} logged
                </p>
                <h2 id="work-record-dialog-title" className="text-[17px] sm:text-[18px] font-semibold text-[var(--ink)]">{dateLabel}</h2>
              </div>
              <button onClick={onClose} aria-label={t("Close")} className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[var(--border-soft)]">
                <X size={18} className="text-[var(--ink-soft)]" />
              </button>
            </div>

            <div className="space-y-2 mb-4">
              {entries.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => openEditForm(entry)}
                  className="w-full flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-4 py-3 text-left hover:bg-[var(--border-soft)] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[var(--ink)] tabular truncate">
                      {entry.startTime && entry.endTime ? `${formatTimeLabel(entry.startTime)} - ${formatTimeLabel(entry.endTime)}` : formatHoursMinutes(entry.totalHours)}
                    </p>
                    <p className="text-[12px] text-[var(--ink-faint)] tabular">
                      {entry.startTime && entry.endTime ? formatHoursMinutes(entry.totalHours) : null}
                      {entry.note ? (entry.startTime && entry.endTime ? ` · ${entry.note}` : entry.note) : null}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[14px] font-semibold text-[var(--work-strong)] tabular">{formatCurrency(entry.netSalary)}</span>
                    <ChevronRight size={16} className="text-[var(--ink-faint)]" />
                  </div>
                </button>
              ))}
            </div>

            {entries.length > 0 && (
              <div className="flex justify-between items-center bg-[var(--paper)] border border-[var(--border)] rounded-xl px-4 py-3 mb-4">
                <span className="text-[13px] font-medium text-[var(--ink-soft)]">{t('Day total')}: {formatHoursMinutes(dayTotalHours)}</span>
                <span className="text-[15px] font-bold text-[var(--ink)] tabular">{formatCurrency(dayTotalNet)}</span>
              </div>
            )}

            <Button variant="secondary" fullWidth onClick={openAddForm}>
              <span className="flex items-center justify-center gap-2">
                <Plus size={16} />
                {t("Add another time")}
              </span>
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[13px] text-[var(--ink-faint)] font-medium">{activeEntryId ? t('Edit Time') : t('Add Time')}</p>
                <h2 id="work-record-dialog-title" className="text-[17px] sm:text-[18px] font-semibold text-[var(--ink)]">{dateLabel}</h2>
              </div>
              <button onClick={onClose} aria-label={t("Close")} className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[var(--border-soft)]">
                <X size={18} className="text-[var(--ink-soft)]" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 mb-4 rounded-2xl bg-[var(--border-soft)]" role="group" aria-label={t('How to enter time')}>
              {[['hours', t('Hours')], ['range', t('Start & end time')]].map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => { setEntryMode(value); setErrors({}); }}
                  aria-pressed={entryMode === value}
                  className={`min-h-[40px] rounded-xl text-[14px] font-bold transition-colors ${
                    entryMode === value ? 'bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm' : 'text-[var(--ink-soft)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {entryMode === 'hours' ? (
              <div className="mb-4">
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {[4, 6, 8, 10].map((hours) => {
                    const active = durationHours === hours && durationMinutes === 0;
                    return (
                      <button
                        key={hours}
                        onClick={() => pickDuration(hours)}
                        aria-pressed={active}
                        className={`min-h-[44px] rounded-2xl text-[15px] font-bold transition-colors ${
                          active ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                        }`}
                      >
                        {hours}h
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { label: t('Hours'), value: String(durationHours), down: -60, up: 60, downLabel: t('One hour less'), upLabel: t('One hour more') },
                    { label: t('Minutes'), value: String(durationMinutes).padStart(2, '0'), down: -15, up: 15, downLabel: t('15 minutes less'), upLabel: t('15 minutes more') },
                  ].map((field) => (
                    <div key={field.label} className="rounded-2xl border border-[var(--border)] p-3">
                      <p className="text-[13px] font-bold text-[var(--ink-soft)] mb-2">{field.label}</p>
                      <div className="flex items-center justify-between">
                        <button onClick={() => stepDuration(field.down)} aria-label={field.downLabel} className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center active:scale-95">
                          <Minus size={20} strokeWidth={2.6} />
                        </button>
                        <span className="text-[28px] font-extrabold tabular text-[var(--ink)]" aria-live="polite">{field.value}</span>
                        <button onClick={() => stepDuration(field.up)} aria-label={field.upLabel} className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center active:scale-95">
                          <Plus size={20} strokeWidth={2.6} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {errors.hours && <p className="mt-2 text-[13px] text-[var(--negative)]">{errors.hours}</p>}
              </div>
            ) : (
              <div className="mb-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label={t("Start Time")} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} error={errors.hours} />
                  <Input label={t("End Time")} type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} error={errors.hours} />
                </div>
                <p className="text-[13px] font-medium text-[var(--ink-soft)] mt-2 text-center">
                  {t("Auto-calculated:")} <span className="font-semibold text-[var(--ink)] tabular">{formatHoursMinutes(numHours + numMinutes / 60)}</span>
                </p>
                <p className="text-[12px] text-[var(--ink-faint)] mt-1 text-center">{t('An end time earlier than the start time is treated as the next day. The shift stays on this date.')}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <Input label={t("Hourly Rate")} type="number" inputMode="numeric" min={0} suffix={currencySymbol} value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} error={errors.hourlyRate} />
              <Input label={t("Tax Rate")} type="number" inputMode="decimal" min={0} max={100} step={0.1} suffix="%" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} error={errors.taxRate} />
            </div>

            <Input label={t("Note (optional)")} type="text" placeholder={t("e.g. Morning shift")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className="mb-4" />

            <div className="bg-[var(--paper)] rounded-2xl px-4 py-3.5 mb-5 space-y-2">
              <div className="flex justify-between text-[14px]">
                <span className="text-[var(--ink-soft)] font-semibold">{t("Gross Salary")} · {formatHoursMinutes(numHours + numMinutes / 60)}</span>
                <span className="tabular font-bold text-[var(--ink)]">{formatCurrency(calc.grossSalary)}</span>
              </div>
              <div className="flex justify-between text-[14px]">
                <span className="text-[var(--ink-soft)] font-semibold">{t('Tax')} ({numTax || 0}%)</span>
                <span className="tabular font-bold text-[var(--negative)]">{formatSignedCurrency(-calc.taxAmount)}</span>
              </div>
              <div className="h-px w-full bg-[var(--border)] my-1" />
              <div className="flex justify-between items-baseline">
                <span className="text-[15px] font-bold text-[var(--ink)]">{t('You earn')}</span>
                <span className="tabular text-[24px] font-extrabold tracking-tight text-[var(--accent-ink)]">{formatCurrency(calc.netSalary)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              {activeEntryId && (
                <Button variant="secondary" onClick={() => setConfirmDelete(true)} aria-label={t("Delete this time")} disabled={saving}>
                  <Trash2 size={17} className="text-[var(--negative)]" />
                </Button>
              )}
              <Button variant="secondary" fullWidth onClick={handleCancelForm} disabled={saving}>
                {t("Cancel")}
              </Button>
              <Button variant="primary" fullWidth onClick={handleSave} disabled={saving}>
                {saving ? t('Saving...') : activeEntryId ? t('Save Changes') : t('Save')}
              </Button>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={t("Delete this time entry?")}
        description={t("This will permanently remove this time and its salary from the day.")}
        confirmLabel={t("Delete")}
        danger
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}



