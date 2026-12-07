import { useLanguage } from '@/context/LanguageContext';

/** Streak badge text: "7-day streak" in English, "7 ရက်ဆက်တိုက်" in Burmese. */
export function useStreakLabel() {
  const { t, language } = useLanguage();
  return (days) => (language === 'en' ? `${days}-day streak` : `${days} ${t('day streak')}`);
}
