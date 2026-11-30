import { router, type Href } from 'expo-router';

import type { Planned } from './reminders';

// Reminders in the browser: the Notification API, timed while the page is open.
// The phone app (notify.native.ts) schedules real notifications instead.

export const REMINDER_NOTE = 'In a browser, reminders only arrive while this page is open. The Android and iPhone app sends them even when closed.';

let timers: ReturnType<typeof setTimeout>[] = [];
const DAY = 86400000;

const supported = () => typeof window !== 'undefined' && 'Notification' in window;

export async function ensurePermission() {
  if (!supported()) return false;
  if (Notification.permission === 'granted') return true;
  try {
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** Whether alerts can show here now, without asking. */
export async function canNotify() {
  return supported() && Notification.permission === 'granted';
}

export async function applyReminders(plan: Planned[]) {
  timers.forEach(clearTimeout);
  timers = [];
  if (!supported() || Notification.permission !== 'granted') return;
  const now = Date.now();
  for (const p of plan) {
    const wait = p.at.getTime() - now;
    if (wait > DAY) break;
    timers.push(
      setTimeout(() => {
        try {
          const n = new Notification(p.title, { body: p.body, tag: p.id, icon: undefined });
          n.onclick = () => {
            window.focus();
            if (p.url) router.push(p.url as Href);
          };
        } catch {
          /* some browsers only allow notifications from a service worker */
        }
      }, wait),
    );
  }
}

export function useReminderTaps() {}
