import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { translations } from '@/i18n/translations';
import { reminderTranslations } from '@/i18n/reminderTranslations';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => localStorage.getItem('work-tracker-language') || 'en');
  useEffect(() => {
    document.documentElement.lang = language === 'my' ? 'my' : 'en';
    document.documentElement.dataset.language = language;
  }, [language]);
  const setLanguage = (next) => {
    localStorage.setItem('work-tracker-language', next);
    setLanguageState(next);
  };
  const value = useMemo(() => ({
    language,
    setLanguage,
    t: (text) => language === 'my' ? (reminderTranslations[text] || translations[text] || text) : text,
  }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used within LanguageProvider');
  return value;
}
