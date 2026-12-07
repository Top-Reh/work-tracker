import { useEffect } from 'react';
import { getMessaging, isSupported, onMessage } from 'firebase/messaging';
import { Sidebar } from '@/components/Sidebar/Sidebar';
import { BottomNavigation } from '@/components/BottomNavigation/BottomNavigation';
import { EmailVerificationBanner } from '@/components/EmailVerificationBanner/EmailVerificationBanner';
import { app } from '@/services/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/context/LanguageContext';
import { syncWorkReminder } from '@/services/workReminders';

function ForegroundReminderListener() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    let unsubscribe;
    isSupported().then((supported) => {
      if (!active || !supported) return;
      unsubscribe = onMessage(getMessaging(app), (payload) => {
        // The service worker builds the notification (buttons included), the same as for background pushes.
        navigator.serviceWorker.ready.then((registration) => {
          registration.active?.postMessage({ type: 'show-reminder', data: payload.data ?? {} });
        });
      });
    }).catch(() => {});
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [user]);

  return null;
}

/** Keeps the reminder's language, time zone, and next send time in step with the app. */
function ReminderSync() {
  const { user } = useAuth();
  const { language } = useLanguage();

  useEffect(() => {
    if (!user) return;
    syncWorkReminder(user.uid, language).catch(() => {});
  }, [user, language]);

  return null;
}

export function AppShell({ children }) {
  return (
    <div className="h-dvh flex flex-col md:flex-row overflow-hidden bg-[var(--paper)]">
      <ForegroundReminderListener />
      <ReminderSync />
      <Sidebar />
      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain">
        <div className="sticky top-0 z-10">
          <EmailVerificationBanner />
        </div>
        <div className="max-w-2xl w-full mx-auto">{children}</div>
      </main>
      <BottomNavigation />
    </div>
  );
}
