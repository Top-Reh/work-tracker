import { useEffect } from 'react';
import { getMessaging, isSupported, onMessage } from 'firebase/messaging';
import { Sidebar } from '@/components/Sidebar/Sidebar';
import { BottomNavigation } from '@/components/BottomNavigation/BottomNavigation';
import { EmailVerificationBanner } from '@/components/EmailVerificationBanner/EmailVerificationBanner';
import { app } from '@/services/firebase';
import { useAuth } from '@/hooks/useAuth';

function ForegroundReminderListener() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    let unsubscribe;
    isSupported().then((supported) => {
      if (!active || !supported) return;
      unsubscribe = onMessage(getMessaging(app), (payload) => {
        const title = payload.data?.title || 'Work Tracker reminder';
        const body = payload.data?.body || "It's time to add today's work time.";
        navigator.serviceWorker.ready.then((registration) => registration.showNotification(title, {
          body,
          icon: new URL('logofavicon.png', registration.scope).toString(),
          data: { url: registration.scope },
          tag: 'daily-work-reminder',
        }));
      });
    }).catch(() => {});
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [user]);

  return null;
}

export function AppShell({ children }) {
  return (
    <div className="h-dvh flex flex-col md:flex-row overflow-hidden bg-[var(--paper)]">
      <ForegroundReminderListener />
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
