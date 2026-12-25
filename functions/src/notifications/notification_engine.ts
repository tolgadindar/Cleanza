import * as admin from 'firebase-admin';
import { EVENT_COPY } from './event_catalog';
import { checkEmailConfigPresence, getDefaultFromEmail, sendEmailNotification } from './email_provider';
import {
  isEventSuppressed,
} from './notification_policy';
import {
  cancelReminders,
  scheduleOfferReceivedReminders,
} from './reminder_scheduler';
import {
  ensureUserNotificationSettings,
  resolveChannelEnabled,
} from './notification_settings_defaults';
import { sendSmsNotification } from './sms_provider';

import { NotificationEventKey } from './notification_types';

export type { NotificationEventKey };

export type NotificationPayload = {
  title: string;
  body: string;
  relatedJobId?: string;
  relatedOfferId?: string;
  relatedChatId?: string;
  relatedPaymentId?: string;
  actionRoute?: string;
  /** Replaces the event's default e-mail subject. */
  emailSubject?: string;
};

type CommunicationConsent = {
  transactionalEmail: boolean;
  transactionalSms: boolean;
  marketingEmail: boolean;
  marketingSms: boolean;
};

const DEFAULT_CONSENT: CommunicationConsent = {
  transactionalEmail: true,
  transactionalSms: false,
  marketingEmail: false,
  marketingSms: false,
};

const db = () => admin.firestore();

type ChannelResultDoc = {
  enabled: boolean;
  status: string;
  errorCode?: string;
  errorMessage?: string;
  reason?: string;
  updatedAt?: FirebaseFirestore.FieldValue;
};

function channelTimestamp() {
  return admin.firestore.FieldValue.serverTimestamp();
}

function setChannelResult(
  channelResults: Record<string, ChannelResultDoc>,
  channel: 'inApp' | 'email' | 'sms',
  patch: Partial<ChannelResultDoc> & { status: string },
) {
  channelResults[channel] = {
    enabled: channelResults[channel].enabled,
    status: patch.status,
    ...(patch.errorCode ? { errorCode: patch.errorCode } : {}),
    ...(patch.errorMessage ? { errorMessage: patch.errorMessage } : {}),
    ...(patch.reason ? { reason: patch.reason } : {}),
    updatedAt: channelTimestamp(),
  };
}

function readCommunicationConsent(raw: unknown): CommunicationConsent {
  if (!raw || typeof raw !== 'object') return DEFAULT_CONSENT;
  const map = raw as Record<string, unknown>;
  return {
    transactionalEmail:
      typeof map.transactionalEmail === 'boolean'
        ? map.transactionalEmail
        : DEFAULT_CONSENT.transactionalEmail,
    transactionalSms:
      typeof map.transactionalSms === 'boolean'
        ? map.transactionalSms
        : DEFAULT_CONSENT.transactionalSms,
    marketingEmail:
      typeof map.marketingEmail === 'boolean'
        ? map.marketingEmail
        : DEFAULT_CONSENT.marketingEmail,
    marketingSms:
      typeof map.marketingSms === 'boolean'
        ? map.marketingSms
        : DEFAULT_CONSENT.marketingSms,
  };
}

function canSendEmail(
  eventKey: NotificationEventKey,
  consent: CommunicationConsent,
): boolean {
  const copy = EVENT_COPY[eventKey];
  if (copy.isMarketing) return consent.marketingEmail;
  return consent.transactionalEmail;
}

function canSendSms(
  eventKey: NotificationEventKey,
  consent: CommunicationConsent,
): boolean {
  const copy = EVENT_COPY[eventKey];
  if (copy.isMarketing) return consent.marketingSms;
  return true;
}

export async function createNotificationForUser(
  userId: string,
  eventKey: NotificationEventKey,
  payload: NotificationPayload,
  options?: {
    notificationId?: string;
    smsOverride?: string;
    reminderGroupId?: string;
    reminderStep?: number;
    skipReminderSchedule?: boolean;
    /** Restricts delivery to this subset of channels, on top of the user's own prefs/consent. */
    channelAllowlist?: Array<'inApp' | 'email' | 'sms'>;
  },
): Promise<string | null> {
  console.log('NOTIFICATION_ENGINE_STARTED', { userId, eventKey });
  console.log('NOTIFICATION_EVENT_KEY', { eventKey });
  console.log('NOTIFICATION_TARGET_USER_ID', { userId });

  if (isEventSuppressed(eventKey)) {
    console.log('NOTIFICATION_SUPPRESSED_BY_POLICY', { userId, eventKey });
    return null;
  }

  await ensureUserNotificationSettings(userId);

  const userDoc = await db().collection('users').doc(userId).get();
  const user = userDoc.data() ?? {};
  const rawSettings = user.notificationSettings;
  console.log('NOTIFICATION_SETTINGS_RAW', {
    userId,
    hasSettings: rawSettings != null,
    raw: rawSettings ?? null,
  });

  const allowlist = options?.channelAllowlist;
  const inAllowlist = (channel: 'inApp' | 'email' | 'sms') =>
    !allowlist || allowlist.includes(channel);

  const inAppEnabled = resolveChannelEnabled(rawSettings, eventKey, 'inApp') && inAllowlist('inApp');
  const emailEnabled = resolveChannelEnabled(rawSettings, eventKey, 'email') && inAllowlist('email');
  const smsEnabled = resolveChannelEnabled(rawSettings, eventKey, 'sms') && inAllowlist('sms');

  console.log('INAPP_ENABLED_RESOLVED', { userId, eventKey, enabled: inAppEnabled });
  console.log('EMAIL_ENABLED_RESOLVED', { userId, eventKey, enabled: emailEnabled });
  console.log('SMS_ENABLED_RESOLVED', { userId, eventKey, enabled: smsEnabled });

  if (!inAppEnabled && !emailEnabled && !smsEnabled) {
    console.log('NOTIFICATION_SKIPPED_BY_USER_PREFERENCE', { userId, eventKey });
    return null;
  }

  const notificationRef = options?.notificationId
    ? db().collection('notifications').doc(options.notificationId)
    : db().collection('notifications').doc();

  if (options?.notificationId) {
    const existing = await notificationRef.get();
    if (existing.exists) {
      return options.notificationId;
    }
  }

  const consent = readCommunicationConsent(user.communicationConsent);

  const channelResults: Record<string, ChannelResultDoc> = {
    inApp: { enabled: inAppEnabled, status: inAppEnabled ? 'created' : 'skipped' },
    email: { enabled: emailEnabled, status: emailEnabled ? 'pending' : 'skipped' },
    sms: { enabled: smsEnabled, status: smsEnabled ? 'pending' : 'skipped' },
  };

  const now = admin.firestore.FieldValue.serverTimestamp();
  const copy = EVENT_COPY[eventKey];

  await notificationRef.set({
    userId,
    eventKey,
    title: payload.title,
    body: payload.body,
    channelResults,
    read: false,
    readAt: null,
    relatedJobId: payload.relatedJobId ?? null,
    relatedOfferId: payload.relatedOfferId ?? null,
    relatedChatId: payload.relatedChatId ?? null,
    relatedPaymentId: payload.relatedPaymentId ?? null,
    actionRoute: payload.actionRoute ?? copy.actionRoute ?? null,
    reminderGroupId: options?.reminderGroupId ?? null,
    reminderStep: options?.reminderStep ?? null,
    scheduledFor: null,
    createdAt: now,
    updatedAt: now,
    deliveredAt: null,
    clickedAt: null,
    source: 'notification_engine',
  });

  if (inAppEnabled) {
    console.log('NOTIFICATION_IN_APP_CREATE_SUCCESS', {
      notificationId: notificationRef.id,
      userId,
      eventKey,
    });
  }

  if (emailEnabled) {
    const toEmail = (user.email as string | undefined)?.trim() ?? '';
    if (!toEmail) {
      setChannelResult(channelResults, 'email', {
        status: 'skipped',
        reason: 'email_missing',
        errorCode: 'email_missing',
        errorMessage: 'User email address missing',
      });
      console.log('NOTIFICATION_EMAIL_SKIPPED', { userId, eventKey, reason: 'email_missing' });
    } else if (!canSendEmail(eventKey, consent)) {
      setChannelResult(channelResults, 'email', {
        status: 'skipped',
        reason: 'email_consent',
        errorCode: 'email_consent',
        errorMessage: 'Email consent not granted',
      });
      console.log('NOTIFICATION_SKIPPED_BY_USER_PREFERENCE', {
        userId,
        eventKey,
        channel: 'email_consent',
      });
    } else {
      checkEmailConfigPresence();
      const subject = payload.emailSubject ?? copy.emailSubject ?? payload.title;
      const result = await sendEmailNotification({
        toEmail,
        subject,
        body: `${payload.body}\n\n— Cleanza (${getDefaultFromEmail()})`,
      });
      setChannelResult(channelResults, 'email', {
        status: result.status,
        errorCode: result.errorCode,
        errorMessage: result.errorMessage ?? result.providerMessage,
      });
      if (result.status === 'failed') {
        console.log('EMAIL_NOTIFICATION_FAILED_REASON', {
          userId,
          eventKey,
          errorCode: result.errorCode,
          errorMessage: result.errorMessage,
        });
      }
    }
  }

  if (smsEnabled) {
    // Onboarding nudges (provider document reminders, customer first-job
    // reminders) are informational, not OTP-security-sensitive — sent to the
    // self-reported number from signup even if it was never OTP-verified,
    // same as the old email-signup accounts that predate phone verification
    // entirely (owner decision 2026-10-10: these were going fully silent on
    // SMS otherwise). Every other event keeps the phoneVerified requirement.
    const skipPhoneVerification =
      eventKey === 'providerOnboardingReminder' || eventKey === 'customerOnboardingReminder';
    const phoneVerified = user.phoneVerified === true || skipPhoneVerification;
    const phoneNumber = (
      (user.phoneNumber as string | undefined) ??
      (user.phoneNumberE164 as string | undefined) ??
      ''
    ).trim();
    const smsBody = options?.smsOverride ?? copy.smsBody ?? payload.body;

    if (!phoneVerified) {
      setChannelResult(channelResults, 'sms', {
        status: 'skipped',
        reason: 'phone_not_verified',
        errorCode: 'phone_not_verified',
        errorMessage: 'Phone number not verified',
      });
      console.log('NOTIFICATION_SKIPPED_PHONE_NOT_VERIFIED', { userId, eventKey });
    } else if (!phoneNumber) {
      setChannelResult(channelResults, 'sms', {
        status: 'skipped',
        reason: 'phone_missing',
        errorCode: 'phone_missing',
        errorMessage: 'Phone number missing',
      });
      console.log('NOTIFICATION_SMS_SKIPPED', { userId, eventKey, reason: 'phone_missing' });
    } else if (!canSendSms(eventKey, consent)) {
      setChannelResult(channelResults, 'sms', {
        status: 'skipped',
        reason: 'sms_consent',
        errorCode: 'sms_consent',
        errorMessage: 'SMS consent not granted',
      });
      console.log('NOTIFICATION_SKIPPED_BY_USER_PREFERENCE', {
        userId,
        eventKey,
        channel: 'sms_consent',
      });
    } else {
      const result = await sendSmsNotification({ toPhone: phoneNumber, message: smsBody });
      setChannelResult(channelResults, 'sms', {
        status: result.status,
        reason: result.reason,
        errorCode: result.errorCode ?? result.reason,
        errorMessage: result.errorMessage ?? result.providerMessage,
      });
      if (result.status === 'sent') {
        console.log('NOTIFICATION_SMS_SEND_SUCCESS', { notificationId: notificationRef.id, userId });
      } else if (result.status === 'config_missing') {
        console.log('NOTIFICATION_CONFIG_MISSING', {
          channel: 'sms',
          userId,
          reason: result.reason ?? 'sms_provider_not_configured',
        });
      } else if (result.status === 'failed') {
        console.log('NOTIFICATION_SMS_SEND_FAILED', {
          notificationId: notificationRef.id,
          userId,
          message: result.providerMessage,
        });
      }
    }
  }

  await notificationRef.update({
    channelResults,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    deliveredAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  console.log('NOTIFICATION_CHANNEL_RESULTS_UPDATED', {
    notificationId: notificationRef.id,
    userId,
    eventKey,
    channelResults,
  });

  if (!options?.skipReminderSchedule && !options?.reminderGroupId) {
    if (eventKey === 'jobCreated' && payload.relatedJobId) {
      // Job-created reminders suppressed — customer gets offerReceived instead.
      return notificationRef.id;
    }
    if (eventKey === 'offerReceived' && payload.relatedJobId && payload.relatedOfferId) {
      await scheduleOfferReceivedReminders({
        userId,
        jobId: payload.relatedJobId,
        offerId: payload.relatedOfferId,
      }).catch((error) => console.error('scheduleOfferReceivedReminders failed', error));
    }
    if (eventKey === 'jobCreated' && payload.relatedJobId) {
      // Reminder spam removed for jobCreated.
    }
  }

  return notificationRef.id;
}

export async function createInAppNotification(
  userId: string,
  eventKey: NotificationEventKey,
  payload: NotificationPayload,
) {
  return createNotificationForUser(userId, eventKey, payload);
}

export { sendEmailNotification, sendSmsNotification, cancelReminders, ensureUserNotificationSettings };
