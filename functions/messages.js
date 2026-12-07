/**
 * Notification text for daily reminders, in the user's app language ('en' or 'my').
 * Messages rotate by date so users don't see the same sentence every day.
 */

function formatDurationEn(hours, minutes) {
  if (!minutes) return `${hours}h`;
  if (!hours) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

function formatDurationMy(hours, minutes) {
  if (!minutes) return `${hours} နာရီ`;
  if (!hours) return `${minutes} မိနစ်`;
  return `${hours} နာရီ ${minutes} မိနစ်`;
}

const TEXT = {
  en: {
    duration: formatDurationEn,
    reminders: [
      (n) => ({ title: n ? `Great job today, ${n}! 💪` : 'Great job today! 💪', body: 'How many hours did you work? Add them in a few seconds.' }),
      () => ({ title: 'You worked hard today 🌟', body: "Don't let today's pay go missing. Add your hours now." }),
      (n) => ({ title: n ? `Day done, ${n}? 🎉` : 'Day done? 🎉', body: 'Tell me how many hours you worked today.' }),
      () => ({ title: 'Nice work today! 👏', body: "Your hours turn into salary. Log today's time." }),
      () => ({ title: 'Time to log your hours ⏰', body: 'Quick question: how long did you work today?' }),
      (n) => ({ title: n ? `Proud of you, ${n} 🙌` : 'Proud of you 🙌', body: "Every hour counts. Add today's work time." }),
    ],
    streak: (n, days) => ({
      title: n ? `🔥 ${days}-day streak, ${n}!` : `🔥 ${days}-day streak!`,
      body: 'Keep it going. How many hours did you work today?',
    }),
    addLabel: '✏️ Enter hours',
    quickLabel: (duration) => `✅ Same as last: ${duration}`,
    saved: (duration) => ({ title: 'Saved! 🎉', body: `${duration} added for today. Great work!` }),
    exists: { title: 'Already logged ✅', body: 'Today already has a work record.' },
    failed: { title: "Couldn't save", body: 'Open the app to add your hours.' },
  },
  my: {
    duration: formatDurationMy,
    reminders: [
      (n) => ({ title: n ? `ဒီနေ့ ကြိုးစားခဲ့တာ တော်တယ် ${n}! 💪` : 'ဒီနေ့ ကြိုးစားခဲ့တာ တော်တယ်! 💪', body: 'ဒီနေ့ ဘယ်နှနာရီ အလုပ်လုပ်ခဲ့လဲ? စက္ကန့်ပိုင်းအတွင်း ထည့်လိုက်ပါ။' }),
      () => ({ title: 'ဒီနေ့ အလုပ်ကြိုးစားခဲ့တယ် 🌟', body: 'ဒီနေ့ လုပ်ခ မပျောက်ပါစေနဲ့။ အလုပ်ချိန်ကို အခုပဲ ထည့်ပါ။' }),
      (n) => ({ title: n ? `ဒီနေ့အလုပ် ပြီးပြီလား ${n}? 🎉` : 'ဒီနေ့အလုပ် ပြီးပြီလား? 🎉', body: 'ဒီနေ့ ဘယ်နှနာရီ လုပ်ခဲ့လဲ ပြောပြပါ။' }),
      () => ({ title: 'ဒီနေ့ အလုပ်ကောင်းခဲ့တယ်! 👏', body: 'အလုပ်ချိန်တွေက လစာဖြစ်လာမယ်။ ဒီနေ့အချိန်ကို မှတ်ထားပါ။' }),
      () => ({ title: 'အလုပ်ချိန် မှတ်ရမယ့်အချိန်ပါ ⏰', body: 'ဒီနေ့ ဘယ်လောက်ကြာကြာ အလုပ်လုပ်ခဲ့လဲ?' }),
      (n) => ({ title: n ? `ဂုဏ်ယူပါတယ် ${n} 🙌` : 'ဂုဏ်ယူပါတယ် 🙌', body: 'တစ်နာရီတိုင်း အရေးကြီးပါတယ်။ ဒီနေ့ အလုပ်ချိန်ကို ထည့်ပါ။' }),
    ],
    streak: (n, days) => ({
      title: n ? `🔥 ${days} ရက်ဆက်တိုက်၊ ${n}!` : `🔥 ${days} ရက်ဆက်တိုက်!`,
      body: 'ဆက်ထိန်းထားပါ။ ဒီနေ့ ဘယ်နှနာရီ လုပ်ခဲ့လဲ?',
    }),
    addLabel: '✏️ အချိန်ထည့်ရန်',
    quickLabel: (duration) => `✅ ယခင်အတိုင်း ${duration}`,
    saved: (duration) => ({ title: 'သိမ်းပြီးပါပြီ! 🎉', body: `ဒီနေ့အတွက် ${duration} ထည့်ပြီးပါပြီ။ တော်ပါတယ်!` }),
    exists: { title: 'မှတ်ပြီးသားပါ ✅', body: 'ဒီနေ့အတွက် အလုပ်မှတ်တမ်း ရှိပြီးသားပါ။' },
    failed: { title: 'သိမ်း၍မရပါ', body: 'အလုပ်ချိန်ထည့်ရန် အက်ပ်ကို ဖွင့်ပါ။' },
  },
};

function textFor(language) {
  return TEXT[language] ?? TEXT.en;
}

/** First word of the profile name, trimmed to something that fits in a notification title. */
export function firstName(fullName) {
  const first = String(fullName ?? '').trim().split(/\s+/)[0] ?? '';
  return first.slice(0, 20);
}

/** Simple stable hash so the same date always picks the same message. */
function dateIndex(dateKey, length) {
  let hash = 0;
  for (const char of dateKey) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % length;
}

/** The reminder's title, body, and action-button labels. */
export function reminderMessage(language, { name, streak, dateKey, usual }) {
  const text = textFor(language);
  const message = streak >= 2
    ? text.streak(name, streak)
    : text.reminders[dateIndex(dateKey, text.reminders.length)](name);
  return {
    ...message,
    addLabel: text.addLabel,
    quickLabel: usual ? text.quickLabel(text.duration(usual.hours, usual.minutes)) : null,
  };
}

/** The follow-up notification shown after the "Same as last" button is pressed. */
export function quickLogMessage(language, result) {
  const text = textFor(language);
  if (result.status === 'saved') return text.saved(text.duration(result.hours, result.minutes));
  if (result.status === 'exists') return text.exists;
  return text.failed;
}
