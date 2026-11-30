import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import type { Planned } from './reminders';

// Reminders on Android and iPhone: local notifications scheduled on the phone,
// so they arrive with the app closed and need no server.

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const CHANNEL = 'prayer';

export const REMINDER_NOTE = 'Reminders are set on this phone and arrive even when the app is closed. Open the app once a week to keep them going.';

export async function ensurePermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Prayer and Jumu‘ah reminders', importance: Notifications.AndroidImportance.HIGH, sound: 'default' });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Whether notifications are allowed now, without asking (they can be turned off in the phone's settings). */
export async function canNotify() {
  return (await Notifications.getPermissionsAsync()).granted;
}

export async function applyReminders(plan: Planned[]) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!plan.length) return;
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;
  // iOS keeps at most 64 pending; a week of five prayers plus Friday fits.
  for (const p of plan.slice(0, 60)) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: { title: p.title, body: p.body, data: p.url ? { url: p.url } : {}, sound: 'default' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: CHANNEL },
    });
  }
}

/** Opens the screen a reminder points at when it is tapped. */
export function useReminderTaps() {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = last?.notification.request.content.data?.url;
    if (typeof url === 'string') router.push(url as Href);
  }, [last]);
}
