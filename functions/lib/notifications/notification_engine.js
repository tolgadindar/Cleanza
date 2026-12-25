"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureUserNotificationSettings = exports.cancelReminders = exports.sendSmsNotification = exports.sendEmailNotification = void 0;
exports.createNotificationForUser = createNotificationForUser;
exports.createInAppNotification = createInAppNotification;
const admin = __importStar(require("firebase-admin"));
const event_catalog_1 = require("./event_catalog");
const email_provider_1 = require("./email_provider");
Object.defineProperty(exports, "sendEmailNotification", { enumerable: true, get: function () { return email_provider_1.sendEmailNotification; } });
const notification_policy_1 = require("./notification_policy");
const reminder_scheduler_1 = require("./reminder_scheduler");
Object.defineProperty(exports, "cancelReminders", { enumerable: true, get: function () { return reminder_scheduler_1.cancelReminders; } });
const notification_settings_defaults_1 = require("./notification_settings_defaults");
Object.defineProperty(exports, "ensureUserNotificationSettings", { enumerable: true, get: function () { return notification_settings_defaults_1.ensureUserNotificationSettings; } });
const sms_provider_1 = require("./sms_provider");
Object.defineProperty(exports, "sendSmsNotification", { enumerable: true, get: function () { return sms_provider_1.sendSmsNotification; } });
const DEFAULT_CONSENT = {
    transactionalEmail: true,
    transactionalSms: false,
    marketingEmail: false,
    marketingSms: false,
};
const db = () => admin.firestore();
function channelTimestamp() {
    return admin.firestore.FieldValue.serverTimestamp();
}
function setChannelResult(channelResults, channel, patch) {
    channelResults[channel] = {
        enabled: channelResults[channel].enabled,
        status: patch.status,
        ...(patch.errorCode ? { errorCode: patch.errorCode } : {}),
        ...(patch.errorMessage ? { errorMessage: patch.errorMessage } : {}),
        ...(patch.reason ? { reason: patch.reason } : {}),
        updatedAt: channelTimestamp(),
    };
}
function readCommunicationConsent(raw) {
    if (!raw || typeof raw !== 'object')
        return DEFAULT_CONSENT;
    const map = raw;
    return {
        transactionalEmail: typeof map.transactionalEmail === 'boolean'
            ? map.transactionalEmail
            : DEFAULT_CONSENT.transactionalEmail,
        transactionalSms: typeof map.transactionalSms === 'boolean'
            ? map.transactionalSms
            : DEFAULT_CONSENT.transactionalSms,
        marketingEmail: typeof map.marketingEmail === 'boolean'
            ? map.marketingEmail
            : DEFAULT_CONSENT.marketingEmail,
        marketingSms: typeof map.marketingSms === 'boolean'
            ? map.marketingSms
            : DEFAULT_CONSENT.marketingSms,
    };
}
function canSendEmail(eventKey, consent) {
    const copy = event_catalog_1.EVENT_COPY[eventKey];
    if (copy.isMarketing)
        return consent.marketingEmail;
    return consent.transactionalEmail;
}
function canSendSms(eventKey, consent) {
    const copy = event_catalog_1.EVENT_COPY[eventKey];
    if (copy.isMarketing)
        return consent.marketingSms;
    return true;
}
async function createNotificationForUser(userId, eventKey, payload, options) {
    console.log('NOTIFICATION_ENGINE_STARTED', { userId, eventKey });
    console.log('NOTIFICATION_EVENT_KEY', { eventKey });
    console.log('NOTIFICATION_TARGET_USER_ID', { userId });
    if ((0, notification_policy_1.isEventSuppressed)(eventKey)) {
        console.log('NOTIFICATION_SUPPRESSED_BY_POLICY', { userId, eventKey });
        return null;
    }
    await (0, notification_settings_defaults_1.ensureUserNotificationSettings)(userId);
    const userDoc = await db().collection('users').doc(userId).get();
    const user = userDoc.data() ?? {};
    const rawSettings = user.notificationSettings;
    console.log('NOTIFICATION_SETTINGS_RAW', {
        userId,
        hasSettings: rawSettings != null,
        raw: rawSettings ?? null,
    });
    const allowlist = options?.channelAllowlist;
    const inAllowlist = (channel) => !allowlist || allowlist.includes(channel);
    const inAppEnabled = (0, notification_settings_defaults_1.resolveChannelEnabled)(rawSettings, eventKey, 'inApp') && inAllowlist('inApp');
    const emailEnabled = (0, notification_settings_defaults_1.resolveChannelEnabled)(rawSettings, eventKey, 'email') && inAllowlist('email');
    const smsEnabled = (0, notification_settings_defaults_1.resolveChannelEnabled)(rawSettings, eventKey, 'sms') && inAllowlist('sms');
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
    const channelResults = {
        inApp: { enabled: inAppEnabled, status: inAppEnabled ? 'created' : 'skipped' },
        email: { enabled: emailEnabled, status: emailEnabled ? 'pending' : 'skipped' },
        sms: { enabled: smsEnabled, status: smsEnabled ? 'pending' : 'skipped' },
    };
    const now = admin.firestore.FieldValue.serverTimestamp();
    const copy = event_catalog_1.EVENT_COPY[eventKey];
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
        const toEmail = user.email?.trim() ?? '';
        if (!toEmail) {
            setChannelResult(channelResults, 'email', {
                status: 'skipped',
                reason: 'email_missing',
                errorCode: 'email_missing',
                errorMessage: 'User email address missing',
            });
            console.log('NOTIFICATION_EMAIL_SKIPPED', { userId, eventKey, reason: 'email_missing' });
        }
        else if (!canSendEmail(eventKey, consent)) {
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
        }
        else {
            (0, email_provider_1.checkEmailConfigPresence)();
            const subject = payload.emailSubject ?? copy.emailSubject ?? payload.title;
            const result = await (0, email_provider_1.sendEmailNotification)({
                toEmail,
                subject,
                body: `${payload.body}\n\n— Cleanza (${(0, email_provider_1.getDefaultFromEmail)()})`,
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
        const skipPhoneVerification = eventKey === 'providerOnboardingReminder' || eventKey === 'customerOnboardingReminder';
        const phoneVerified = user.phoneVerified === true || skipPhoneVerification;
        const phoneNumber = (user.phoneNumber ??
            user.phoneNumberE164 ??
            '').trim();
        const smsBody = options?.smsOverride ?? copy.smsBody ?? payload.body;
        if (!phoneVerified) {
            setChannelResult(channelResults, 'sms', {
                status: 'skipped',
                reason: 'phone_not_verified',
                errorCode: 'phone_not_verified',
                errorMessage: 'Phone number not verified',
            });
            console.log('NOTIFICATION_SKIPPED_PHONE_NOT_VERIFIED', { userId, eventKey });
        }
        else if (!phoneNumber) {
            setChannelResult(channelResults, 'sms', {
                status: 'skipped',
                reason: 'phone_missing',
                errorCode: 'phone_missing',
                errorMessage: 'Phone number missing',
            });
            console.log('NOTIFICATION_SMS_SKIPPED', { userId, eventKey, reason: 'phone_missing' });
        }
        else if (!canSendSms(eventKey, consent)) {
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
        }
        else {
            const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: phoneNumber, message: smsBody });
            setChannelResult(channelResults, 'sms', {
                status: result.status,
                reason: result.reason,
                errorCode: result.errorCode ?? result.reason,
                errorMessage: result.errorMessage ?? result.providerMessage,
            });
            if (result.status === 'sent') {
                console.log('NOTIFICATION_SMS_SEND_SUCCESS', { notificationId: notificationRef.id, userId });
            }
            else if (result.status === 'config_missing') {
                console.log('NOTIFICATION_CONFIG_MISSING', {
                    channel: 'sms',
                    userId,
                    reason: result.reason ?? 'sms_provider_not_configured',
                });
            }
            else if (result.status === 'failed') {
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
            await (0, reminder_scheduler_1.scheduleOfferReceivedReminders)({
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
async function createInAppNotification(userId, eventKey, payload) {
    return createNotificationForUser(userId, eventKey, payload);
}
