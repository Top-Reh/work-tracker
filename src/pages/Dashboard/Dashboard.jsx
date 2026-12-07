import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Header } from '@/components/Header/Header';
import { MonthHero } from '@/components/MonthHero/MonthHero';
import { TodayCard } from '@/components/TodayCard/TodayCard';
import { MonthRateBar } from '@/components/MonthRateBar/MonthRateBar';
import { Calendar } from '@/components/Calendar/Calendar';
import { WorkRecordModal } from '@/components/WorkRecordModal/WorkRecordModal';
import { Celebration } from '@/components/Celebration/Celebration';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useMonthRecords, useRecentRecords } from '@/hooks/useWorkRecords';
import { useMonthSettings } from '@/hooks/useMonthSettings';
import { buildEntry, saveDayEntries, deleteDayRecord, recalculateRecordsWithNewRates } from '@/services/workRecords';
import { setMonthSettings } from '@/services/monthSettings';
import { addMonths, todayKey } from '@/utils/dateUtils';
import { computeStreak, lastEntry } from '@/utils/streak';
import { formatHoursMinutes } from '@/utils/salaryCalculations';
import { generateId } from '@/utils/id';
import { useToast } from '@/context/ToastContext';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function Dashboard() {
  const { user, profile, profileLoading } = useAuth();
  const { showToast } = useToast();
  const { t } = useLanguage();
  const { formatCurrency } = useCurrency();

  const now = new Date();
  const today = todayKey();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [applyingRate, setApplyingRate] = useState(false);
  const [quickCelebration, setQuickCelebration] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const { records, summary, loading } = useMonthRecords(user?.uid, year, month);
  const { monthSettings } = useMonthSettings(user?.uid, year, month);
  const recentRecords = useRecentRecords(user?.uid);

  const streak = useMemo(() => computeStreak(recentRecords.map((r) => r.date), today), [recentRecords, today]);
  const last = useMemo(() => lastEntry(recentRecords), [recentRecords]);

  // A reminder notification links to "#/?add=YYYY-MM-DD": jump to that month and open
  // the add-time screen for that day, then drop the parameter so a refresh doesn't reopen it.
  const addDate = searchParams.get('add');
  useEffect(() => {
    if (!addDate || !/^\d{4}-\d{2}-\d{2}$/.test(addDate)) return;
    const [addYear, addMonth] = addDate.split('-').map(Number);
    setYear(addYear);
    setMonth(addMonth - 1);
    setSelectedDate(addDate);
    setModalOpen(true);
    setSearchParams({}, { replace: true });
  }, [addDate, setSearchParams]);

  const recordsByDate = useMemo(() => {
    const map = new Map();
    records.forEach((r) => map.set(r.date, r));
    return map;
  }, [records]);

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
  const existingRecord = selectedDate ? recordsByDate.get(selectedDate) : undefined;
  const monthLabel = `${MONTH_SHORT[month]} ${year}`;

  // This month's effective rate: the month-specific override if one has been set,
  // otherwise the user's global default from Settings.
  const effectiveHourlyRate = monthSettings?.hourlyRate ?? profile?.hourlyRate ?? 10000;
  const effectiveTaxRate = monthSettings?.taxRate ?? profile?.taxRate ?? 3.3;

  function goToMonth(delta) {
    const next = addMonths(year, month, delta);
    setYear(next.year);
    setMonth(next.month);
  }

  function goToday() {
    setYear(now.getFullYear());
    setMonth(now.getMonth());
  }

  function openDay(dateKey) {
    setSelectedDate(dateKey);
    setModalOpen(true);
  }

  /** Adds an entry to `date` (or replaces `entryId` in place). Returns the saved entry, or null. */
  async function saveEntry(date, entryId, data) {
    if (!user) return null;
    setSaving(true);
    try {
      const dayRecord = recordsByDate.get(date);
      const currentEntries = dayRecord?.entries ?? [];
      const entry = buildEntry(entryId ?? generateId(), data);
      const newEntries = entryId ? currentEntries.map((e) => (e.id === entryId ? entry : e)) : [...currentEntries, entry];
      await saveDayEntries(user.uid, date, newEntries, { isNew: !dayRecord });
      if (entryId) showToast(t('Time updated.'), 'success');
      return entry;
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('Could not save.'), 'error');
      return null;
    } finally {
      setSaving(false);
    }
  }

  /** One-tap logging from the Today card, using this month's rates. */
  async function handleQuickLog({ hours, minutes, startTime, endTime }) {
    const entry = await saveEntry(today, null, {
      hours, minutes, startTime, endTime, note: '',
      hourlyRate: effectiveHourlyRate, taxRate: effectiveTaxRate,
    });
    if (entry) setQuickCelebration(entry);
  }

  /** Removes one time entry. If it was the day's last entry, the whole day record is removed. Returns { success, emptied }. */
  async function handleDeleteEntry(entryId) {
    if (!user || !selectedDate) return { success: false, emptied: false };
    setSaving(true);
    try {
      const currentEntries = existingRecord?.entries ?? [];
      const newEntries = currentEntries.filter((e) => e.id !== entryId);

      if (newEntries.length === 0) {
        await deleteDayRecord(user.uid, selectedDate);
      } else {
        await saveDayEntries(user.uid, selectedDate, newEntries);
      }
      showToast(t('Time deleted.'), 'success');
      return { success: true, emptied: newEntries.length === 0 };
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('Could not delete.'), 'error');
      return { success: false, emptied: false };
    } finally {
      setSaving(false);
    }
  }

  async function handleApplyMonthRate(newRate, newTax) {
    if (!user) return;
    setApplyingRate(true);
    try {
      await setMonthSettings(user.uid, year, month, newRate, newTax);
      if (records.length > 0) {
        await recalculateRecordsWithNewRates(user.uid, records, newRate, newTax);
      }
      showToast(`${MONTH_SHORT[month]} rate updated.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update the rate.', 'error');
    } finally {
      setApplyingRate(false);
    }
  }

  if (profileLoading) {
    return (
      <div className="px-4 pt-6 space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-44 w-full rounded-3xl" />
        <Skeleton className="h-32 w-full rounded-3xl" />
        <Skeleton className="h-72 w-full rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="pb-6">
      <Header
        year={year} month={month} onPrevMonth={() => goToMonth(-1)} onNextMonth={() => goToMonth(1)}
        onToday={goToday} isCurrentMonth={isCurrentMonth} name={profile?.name} streak={streak}
      />

      {loading ? (
        <div className="px-4 pt-2 space-y-3">
          <Skeleton className="h-44 w-full rounded-3xl" />
          <Skeleton className="h-32 w-full rounded-3xl" />
          <Skeleton className="h-72 w-full rounded-3xl" />
        </div>
      ) : (
        <div className="flex flex-col gap-3 pt-2">
          <MonthHero
            monthLabel={monthLabel}
            summary={summary}
            goal={profile?.monthlyGoal ?? 0}
            hourlyRate={effectiveHourlyRate}
            taxRate={effectiveTaxRate}
          />

          {isCurrentMonth && (
            <TodayCard
              dateKey={today}
              record={recordsByDate.get(today)}
              last={last}
              saving={saving}
              onQuickLog={handleQuickLog}
              onOpen={() => openDay(today)}
            />
          )}

          {records.length === 0 && !isCurrentMonth && (
            <div className="mx-4 sm:mx-5 rounded-2xl bg-[var(--accent-soft)] px-4 py-3 text-center">
              <p className="text-[13px] text-[var(--accent-ink)] font-bold">{t('No work records yet.')}</p>
              <p className="text-[12px] text-[var(--ink-soft)] mt-0.5">{t('Tap a date below to add your first work record.')}</p>
            </div>
          )}

          <Calendar year={year} month={month} recordsByDate={recordsByDate} selectedDate={modalOpen ? selectedDate : null} onSelectDate={openDay} />

          <MonthRateBar
            monthLabel={monthLabel}
            hourlyRate={effectiveHourlyRate}
            taxRate={effectiveTaxRate}
            recordCount={records.length}
            saving={applyingRate}
            onApply={handleApplyMonthRate}
          />
        </div>
      )}

      {selectedDate && (
        <WorkRecordModal
          open={modalOpen}
          dateKey={selectedDate}
          entries={existingRecord?.entries ?? []}
          defaultHourlyRate={effectiveHourlyRate}
          defaultTaxRate={effectiveTaxRate}
          saving={saving}
          streak={streak}
          monthTotal={formatCurrency(summary.netSalary)}
          onClose={() => setModalOpen(false)}
          onSaveEntry={(entryId, data) => saveEntry(selectedDate, entryId, data)}
          onDeleteEntry={handleDeleteEntry}
        />
      )}

      {quickCelebration && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={() => setQuickCelebration(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('Nice work today!')}
            className="animate-sheet w-full sm:max-w-md bg-[var(--paper-raised)] rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <Celebration
              duration={formatHoursMinutes(quickCelebration.totalHours)}
              earned={formatCurrency(quickCelebration.netSalary)}
              streak={streak}
              monthTotal={formatCurrency(summary.netSalary)}
              onDone={() => setQuickCelebration(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
