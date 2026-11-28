import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useSettings } from '@/lib/languages';
import { applyReminders, useReminderTaps } from '@/lib/notify';
import { planReminders } from '@/lib/reminders';

/** Keeps the scheduled reminders in step with settings, and refreshes them each time the app is opened. */
export function ReminderSync() {
  const { settings, ready } = useSettings();
  const [opened, setOpened] = useState(0);
  useReminderTaps();

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setOpened((n) => n + 1));
    return () => sub.remove();
  }, []);

  const { place, madhab, jumuahTime, reminders } = settings;
  useEffect(() => {
    if (!ready) return;
    applyReminders(planReminders({ place, madhab, jumuahTime, reminders })).catch(() => {});
  }, [ready, place, madhab, jumuahTime, reminders, opened]);
  return null;
}
