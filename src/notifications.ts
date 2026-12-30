import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { daysInMonth, MONTH_NAMES } from './utils/time';

const CHANNEL_ID = 'timesheet-reminders';
const REMINDER_PREFIX = 'timesheet-office-reminder-';
const EXACT_ALARM_PROMPTED_KEY = 'zeitnachweis.exactAlarmPrompted';
const REMINDER_HOUR = 18;
const REMINDER_MINUTE = 0;
const MONTHS_AHEAD = 3;

export const REMINDER_TITLE = 'Zeitnachweis übermitteln';
export const REMINDER_BODY =
  'Bitte den Zeitnachweis an das Büro übermitteln.';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type ReminderKind = 'penultimate' | 'last';

type ReminderSlot = {
  identifier: string;
  date: Date;
  kind: ReminderKind;
  year: number;
  month: number;
};

function reminderIdentifier(year: number, month: number, kind: ReminderKind): string {
  return `${REMINDER_PREFIX}${year}-${String(month).padStart(2, '0')}-${kind}`;
}

function reminderBody(kind: ReminderKind, year: number, month: number): string {
  const monthName = MONTH_NAMES[month - 1];
  if (kind === 'penultimate') {
    return `Morgen ist der letzte Tag von ${monthName} ${year}. ${REMINDER_BODY}`;
  }
  return `Heute ist der letzte Tag von ${monthName} ${year}. ${REMINDER_BODY}`;
}

function addMonths(year: number, month: number, offset: number): { year: number; month: number } {
  const date = new Date(year, month - 1 + offset, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function upcomingTimesheetReminders(now = new Date()): ReminderSlot[] {
  const slots: ReminderSlot[] = [];
  const startYear = now.getFullYear();
  const startMonth = now.getMonth() + 1;

  for (let offset = 0; offset < MONTHS_AHEAD; offset += 1) {
    const { year, month } = addMonths(startYear, startMonth, offset);
    const lastDay = daysInMonth(year, month);
    const candidates: { day: number; kind: ReminderKind }[] = [
      { day: lastDay - 1, kind: 'penultimate' },
      { day: lastDay, kind: 'last' },
    ];

    for (const candidate of candidates) {
      const date = new Date(
        year,
        month - 1,
        candidate.day,
        REMINDER_HOUR,
        REMINDER_MINUTE,
        0,
        0,
      );
      if (date.getTime() <= now.getTime()) continue;
      slots.push({
        identifier: reminderIdentifier(year, month, candidate.kind),
        date,
        kind: candidate.kind,
        year,
        month,
      });
    }
  }

  return slots;
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Zeitnachweis-Erinnerungen',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#1D4ED8',
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  await ensureAndroidChannel();

  const existing = await Notifications.getPermissionsAsync();
  let granted =
    existing.granted ||
    existing.ios?.status === IosAuthorizationStatus.PROVISIONAL;

  if (!granted) {
    const requested = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: false,
        allowSound: true,
      },
    });
    granted =
      requested.granted ||
      requested.ios?.status === IosAuthorizationStatus.PROVISIONAL;
  }

  return granted;
}

async function ensureExactAlarmPermission(): Promise<void> {
  if (Platform.OS !== 'android') return;

  const current = await Notifications.getExactAlarmPermissionsAsync();
  if (current.granted) return;

  const alreadyPrompted = await AsyncStorage.getItem(EXACT_ALARM_PROMPTED_KEY);
  if (alreadyPrompted === '1') return;

  await AsyncStorage.setItem(EXACT_ALARM_PROMPTED_KEY, '1');
  try {
    await Notifications.requestExactAlarmPermissionsAsync();
  } catch {
    // Ohne Exact-Alarm-Recht plant Android die Erinnerung nur ungefähr.
  }
}

async function cancelTimesheetReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((item) => item.identifier.startsWith(REMINDER_PREFIX))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}

export async function scheduleTimesheetReminders(): Promise<ReminderSlot[]> {
  if (Platform.OS === 'web') return [];

  const granted = await ensureNotificationPermission();
  if (!granted) return [];

  await ensureExactAlarmPermission();
  await cancelTimesheetReminders();

  const slots = upcomingTimesheetReminders();
  for (const slot of slots) {
    await Notifications.scheduleNotificationAsync({
      identifier: slot.identifier,
      content: {
        title: REMINDER_TITLE,
        body: reminderBody(slot.kind, slot.year, slot.month),
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: slot.date,
        channelId: CHANNEL_ID,
      },
    });
  }

  return slots;
}

export async function presentTestTimesheetReminder(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (Platform.OS === 'web') {
    return { ok: false, message: 'Benachrichtigungen sind im Web nicht verfügbar.' };
  }

  const granted = await ensureNotificationPermission();
  if (!granted) {
    return {
      ok: false,
      message: 'Bitte Benachrichtigungen in den Systemeinstellungen erlauben.',
    };
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: REMINDER_TITLE,
      body: REMINDER_BODY,
      sound: true,
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  });

  const slots = await scheduleTimesheetReminders();
  const next = slots[0];
  const nextLabel = next
    ? `Nächste Erinnerung: ${next.date.toLocaleString('de-DE')}`
    : 'Keine weiteren Erinnerungen in den nächsten Monaten geplant.';

  return {
    ok: true,
    message: `Die Test-Benachrichtigung wurde gesendet.\n${nextLabel}`,
  };
}

export async function initTimesheetReminders(): Promise<void> {
  try {
    await scheduleTimesheetReminders();
  } catch {
    // Erinnerungen dürfen den App-Start nicht blockieren.
  }
}
