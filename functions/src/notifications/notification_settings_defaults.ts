import * as admin from 'firebase-admin';
import { NotificationEventKey } from './notification_types';

export type ChannelPreference = {
  email: boolean;
  sms: boolean;
  inApp: boolean;
};

export type NotificationPreferences = Record<NotificationEventKey, ChannelPreference>;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationPreferences = {
  jobCreated: { email: true, sms: false, inApp: true },
  offerReceived: { email: true, sms: true, inApp: true },
  offerAccepted: { email: true, sms: true, inApp: true },
  jobInvitation: { email: true, sms: true, inApp: true },
  jobStatusChanged: { email: true, sms: true, inApp: true },
  messageReceived: { email: false, sms: false, inApp: true },
  providerApplicationReceived: { email: false, sms: false, inApp: true },
  providerApplicationStatus: { email: true, sms: true, inApp: true },
  paymentStatus: { email: true, sms: true, inApp: true },
  workProgressReminder: { email: false, sms: false, inApp: true },
  completionReminder: { email: true, sms: true, inApp: true },
  reviewRequest: { email: true, sms: false, inApp: true },
  financeProfileIncomplete: { email: true, sms: true, inApp: true },
  // Optional business guidance for ustas (e.g. forming a company): in-app only
  // by default - never an SMS/e-mail the usta did not ask for.
  providerBusinessTip: { email: false, sms: false, inApp: true },
  providerOnboardingReminder: { email: true, sms: true, inApp: true },
  providerOfferSuspended: { email: true, sms: true, inApp: true },
  customerOnboardingReminder: { email: true, sms: true, inApp: true },
  customerSupportCaseReceived: { email: false, sms: true, inApp: true },
  marketing: { email: false, sms: false, inApp: false },
  broadcastAnnouncement: { email: true, sms: true, inApp: true },
};

const EVENT_KEYS = Object.keys(DEFAULT_NOTIFICATION_SETTINGS) as NotificationEventKey[];

function mergeEventPreference(
  raw: unknown,
  fallback: ChannelPreference,
): { merged: ChannelPreference; hadMissingChannels: boolean } {
  if (!raw || typeof raw !== 'object') {
    return { merged: fallback, hadMissingChannels: true };
  }

  const map = raw as Record<string, unknown>;
  let hadMissingChannels = false;
  const merged: ChannelPreference = {
    email:
      typeof map.email === 'boolean'
        ? map.email
        : ((hadMissingChannels = true), fallback.email),
    sms:
      typeof map.sms === 'boolean' ? map.sms : ((hadMissingChannels = true), fallback.sms),
    inApp:
      typeof map.inApp === 'boolean'
        ? map.inApp
        : ((hadMissingChannels = true), fallback.inApp),
  };

  return { merged, hadMissingChannels };
}

export type MergeNotificationSettingsResult = {
  merged: NotificationPreferences;
  writeNeeded: boolean;
  mode: 'missing_defaults' | 'partial_defaults' | 'existing_preserved';
};

export function mergeNotificationSettings(raw: unknown): MergeNotificationSettingsResult {
  const rawMap =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;

  if (!rawMap || Object.keys(rawMap).length === 0) {
    return {
      merged: { ...DEFAULT_NOTIFICATION_SETTINGS },
      writeNeeded: true,
      mode: 'missing_defaults',
    };
  }

  const merged = { ...DEFAULT_NOTIFICATION_SETTINGS };
  let writeNeeded = false;
  let hadPartial = false;

  for (const key of EVENT_KEYS) {
    const fallback = DEFAULT_NOTIFICATION_SETTINGS[key];
    const existing = rawMap[key];

    if (!existing || typeof existing !== 'object') {
      merged[key] = fallback;
      writeNeeded = true;
      hadPartial = true;
      continue;
    }

    const eventMerge = mergeEventPreference(existing, fallback);
    merged[key] = eventMerge.merged;
    if (eventMerge.hadMissingChannels) {
      writeNeeded = true;
      hadPartial = true;
    }
  }

  if (!writeNeeded) {
    return { merged, writeNeeded: false, mode: 'existing_preserved' };
  }

  return {
    merged,
    writeNeeded: true,
    mode: hadPartial && rawMap ? 'partial_defaults' : 'missing_defaults',
  };
}

export function notificationSettingsToFirestore(
  settings: NotificationPreferences,
): Record<string, { email: boolean; sms: boolean; inApp: boolean }> {
  const output: Record<string, { email: boolean; sms: boolean; inApp: boolean }> = {};
  for (const key of EVENT_KEYS) {
    output[key] = { ...settings[key] };
  }
  return output;
}

const db = () => admin.firestore();

export type EnsureNotificationSettingsResult = {
  preferences: NotificationPreferences;
  writeNeeded: boolean;
  mode: MergeNotificationSettingsResult['mode'];
};

export async function ensureUserNotificationSettings(
  userId: string,
): Promise<EnsureNotificationSettingsResult> {
  console.log('NOTIFICATION_SETTINGS_ENSURE_STARTED', { userId });

  try {
    const userRef = db().collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      console.log('NOTIFICATION_SETTINGS_ENSURE_FAILED', {
        userId,
        reason: 'user_not_found',
      });
      return {
        preferences: { ...DEFAULT_NOTIFICATION_SETTINGS },
        writeNeeded: false,
        mode: 'existing_preserved',
      };
    }

    const raw = userDoc.data()?.notificationSettings;
    const { merged, writeNeeded, mode } = mergeNotificationSettings(raw);

    if (writeNeeded) {
      await userRef.set(
        {
          notificationSettings: notificationSettingsToFirestore(merged),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      if (mode === 'missing_defaults') {
        console.log('NOTIFICATION_SETTINGS_MISSING_DEFAULTS_WRITTEN', { userId });
      } else {
        console.log('NOTIFICATION_SETTINGS_PARTIAL_DEFAULTS_MERGED', { userId });
      }
    } else {
      console.log('NOTIFICATION_SETTINGS_EXISTING_PRESERVED', { userId });
    }

    return { preferences: merged, writeNeeded, mode };
  } catch (error) {
    console.log('NOTIFICATION_SETTINGS_ENSURE_FAILED', {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      preferences: { ...DEFAULT_NOTIFICATION_SETTINGS },
      writeNeeded: false,
      mode: 'existing_preserved',
    };
  }
}

export function resolveNotificationPreferences(raw: unknown): NotificationPreferences {
  return mergeNotificationSettings(raw).merged;
}

/** Enabled unless user explicitly set notificationSettings.{event}.{channel} === false. */
export function resolveChannelEnabled(
  rawSettings: unknown,
  eventKey: NotificationEventKey,
  channel: keyof ChannelPreference,
): boolean {
  const defaultEnabled = DEFAULT_NOTIFICATION_SETTINGS[eventKey][channel];

  if (!rawSettings || typeof rawSettings !== 'object') {
    return defaultEnabled;
  }

  const eventRaw = (rawSettings as Record<string, unknown>)[eventKey];
  if (!eventRaw || typeof eventRaw !== 'object') {
    return defaultEnabled;
  }

  const channelValue = (eventRaw as Record<string, unknown>)[channel];
  if (channelValue === false) {
    return false;
  }
  if (channelValue === true) {
    return true;
  }

  return defaultEnabled;
}
