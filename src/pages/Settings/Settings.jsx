import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { EmailField } from '@/components/EmailField/EmailField';
import { PasswordSetup } from '@/components/PasswordSetup/PasswordSetup';
import { ChangePassword } from '@/components/ChangePassword/ChangePassword';
import { useAuth } from '@/hooks/useAuth';
import { updateProfileSettings } from '@/services/userProfile';
import { useToast } from '@/context/ToastContext';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency, CURRENCIES } from '@/context/CurrencyContext';
import { useTheme } from '@/context/ThemeContext';
import { disableWorkReminder, enableWorkReminder, loadWorkReminder } from '@/services/workReminders';

export function Settings() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const { language, setLanguage, t } = useLanguage();
  const { currency, setCurrency, currencySymbol } = useCurrency();
  const { preference: themePreference, setPreference: setThemePreference } = useTheme();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [taxRate, setTaxRate] = useState('');
  const [monthlyGoal, setMonthlyGoal] = useState('');
  const [saving, setSaving] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('20:00');
  const [reminderLoading, setReminderLoading] = useState(true);
  const [savingReminder, setSavingReminder] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name ?? '');
    setPhone(profile.phone ?? '');
    setHourlyRate(String(profile.hourlyRate ?? 0));
    setTaxRate(String(profile.taxRate ?? 0));
    setMonthlyGoal(profile.monthlyGoal ? String(profile.monthlyGoal) : '');
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    loadWorkReminder(user.uid)
      .then((reminder) => {
        if (!active) return;
        setReminderEnabled(Boolean(reminder.enabled));
        setReminderTime(reminder.time || '20:00');
      })
      .catch(() => showToast('Could not load reminder settings.', 'error'))
      .finally(() => {
        if (active) setReminderLoading(false);
      });
    return () => { active = false; };
  }, [user, showToast]);

  async function handleSaveReminder() {
    if (!user) return;
    setSavingReminder(true);
    try {
      await enableWorkReminder(user.uid, reminderTime, language);
      setReminderEnabled(true);
      showToast(t('Daily reminder saved.'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('Could not enable reminders.'), 'error');
    } finally {
      setSavingReminder(false);
    }
  }

  async function handleDisableReminder() {
    if (!user) return;
    setSavingReminder(true);
    try {
      await disableWorkReminder(user.uid);
      setReminderEnabled(false);
      showToast(t('Daily reminder turned off.'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('Could not update reminder.'), 'error');
    } finally {
      setSavingReminder(false);
    }
  }

  async function handleSaveProfile() {
    if (!user) return;
    const rate = Number(hourlyRate);
    const tax = Number(taxRate);
    if (!name.trim()) return showToast('Name cannot be empty.', 'error');
    if (Number.isNaN(rate) || rate < 0) return showToast('Hourly rate must be 0 or greater.', 'error');
    if (Number.isNaN(tax) || tax < 0 || tax > 100) return showToast('Tax rate must be between 0 and 100.', 'error');
    const goal = monthlyGoal.trim() === '' ? 0 : Number(monthlyGoal);
    if (Number.isNaN(goal) || goal < 0) return showToast(t('Monthly goal must be 0 or greater.'), 'error');

    setSaving(true);
    try {
      await updateProfileSettings(user.uid, { name: name.trim(), phone: phone.trim(), hourlyRate: rate, taxRate: tax, monthlyGoal: goal, currency });
      showToast('Settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="px-4 pt-6 pb-6 space-y-5">
      <h1 className="text-[18px] sm:text-[20px] font-bold text-[var(--ink)]">{t("Settings")}</h1>

      <Card className="p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)] mb-3">{t('Currency')}</h2>
        <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--paper-raised)] px-3 text-[15px] text-[var(--ink)]">
          {Object.entries(CURRENCIES).map(([code, item]) => (
            <option key={code} value={code}>{item.country} ({code})</option>
          ))}
        </select>
        <p className="text-[12px] text-[var(--ink-faint)] mt-2">{t('Currency changes formatting only; amounts are not converted.')}</p>
        <p className="text-[12px] text-[var(--ink-faint)] mt-1">{t('Changing currency changes the displayed currency for past and future entries. It does not exchange or recalculate their numeric amounts.')}</p>
      </Card>

      <Card className="p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)] mb-2">{t('Daily work reminder')}</h2>
        <p className="text-[12px] leading-relaxed text-[var(--ink-soft)] mb-4">{t("Get a phone notification if you haven't added today's work time. The reminder uses your device's time zone and skips days that already have a work record.")}</p>
        <label className="block text-[13px] font-medium text-[var(--ink-soft)] mb-1" htmlFor="reminder-time">{t('Reminder time')}</label>
        <Input id="reminder-time" type="time" step={300} value={reminderTime} onChange={(event) => setReminderTime(event.target.value)} disabled={reminderLoading || savingReminder} />
        <p className="text-[12px] text-[var(--ink-faint)] mt-2 mb-4">{t('Your browser must allow notifications. On iPhone or iPad, add this site to your Home Screen first.')}</p>
        <div className="flex gap-2">
          <Button fullWidth onClick={handleSaveReminder} disabled={reminderLoading || savingReminder}>
            {savingReminder ? t('Saving...') : reminderEnabled ? t('Save reminder time') : t('Enable daily reminder')}
          </Button>
          {reminderEnabled && (
            <Button variant="secondary" onClick={handleDisableReminder} disabled={savingReminder}>
              {t('Turn off')}
            </Button>
          )}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)] mb-3">{t('Appearance')}</h2>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[var(--border-soft)]" role="group" aria-label={t('Appearance')}>
          {[['system', t('System')], ['light', t('Light')], ['dark', t('Dark')]].map(([value, label]) => (
            <button
              key={value}
              onClick={() => setThemePreference(value)}
              aria-pressed={themePreference === value}
              className={`min-h-[40px] rounded-xl text-[14px] font-bold transition-colors ${themePreference === value ? 'bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm' : 'text-[var(--ink-soft)]'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)] mb-3">{t("Language")}</h2>
        <select aria-label={t("Language")} value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--paper-raised)] px-3 text-[15px] text-[var(--ink)]">
          <option value="en">{t("English")}</option>
          <option value="my">{t("Burmese (Myanmar)")}</option>
        </select>
      </Card>

      <Card className="p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)] mb-4">{t("Profile")}</h2>
        <div className="space-y-3">
          <Input label={t("Name")} value={name} onChange={(e) => setName(e.target.value)} />
          <EmailField />
          <Input label={t("Phone")} type="tel" placeholder={t("Optional")} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      </Card>

      <PasswordSetup />
      <ChangePassword />

      <Card className="p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)] mb-1">{t("Salary Settings")}</h2>
        <p className="text-[12px] text-[var(--ink-faint)] mb-4">
          {t("These are your default rates for new months. Use the rate bar at the top of the calendar to change a single month.")}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Input label={t("Hourly Rate")} type="number" min={0} suffix={currencySymbol} value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} />
          <Input label={t("Tax Rate")} type="number" min={0} max={100} step={0.1} suffix="%" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
        </div>
        <div className="mt-3">
          <Input label={t('Monthly goal (net pay)')} type="number" inputMode="numeric" min={0} suffix={currencySymbol} placeholder={t('Optional')} value={monthlyGoal} onChange={(e) => setMonthlyGoal(e.target.value)} />
          <p className="text-[12px] text-[var(--ink-faint)] mt-1.5">{t('Shown as a progress ring on the home screen. Leave empty for no goal.')}</p>
        </div>
      </Card>

      <Button fullWidth onClick={handleSaveProfile} disabled={saving}>
        {saving ? t('Saving...') : t('Save Settings')}
      </Button>

      <Card className="p-5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)] mb-2">{t('Privacy')}</h2>
        <p className="text-[12px] leading-relaxed text-[var(--ink-soft)]">{t('Your account uses Firebase Authentication. Your profile, work times, notes, rates, and salary totals are stored in Cloud Firestore under your account. The app reads and writes this data to provide your tracker.')}</p>
      </Card>
    </div>
  );
}



