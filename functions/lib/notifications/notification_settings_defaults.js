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
exports.DEFAULT_NOTIFICATION_SETTINGS = void 0;
exports.mergeNotificationSettings = mergeNotificationSettings;
exports.notificationSettingsToFirestore = notificationSettingsToFirestore;
exports.ensureUserNotificationSettings = ensureUserNotificationSettings;
exports.resolveNotificationPreferences = resolveNotificationPreferences;
exports.resolveChannelEnabled = resolveChannelEnabled;
const admin = __importStar(require("firebase-admin"));
exports.DEFAULT_NOTIFICATION_SETTINGS = {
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
const EVENT_KEYS = Object.keys(exports.DEFAULT_NOTIFICATION_SETTINGS);
function mergeEventPreference(raw, fallback) {
    if (!raw || typeof raw !== 'object') {
        return { merged: fallback, hadMissingChannels: true };
    }
    const map = raw;
    let hadMissingChannels = false;
    const merged = {
        email: typeof map.email === 'boolean'
            ? map.email
            : ((hadMissingChannels = true), fallback.email),
        sms: typeof map.sms === 'boolean' ? map.sms : ((hadMissingChannels = true), fallback.sms),
        inApp: typeof map.inApp === 'boolean'
            ? map.inApp
            : ((hadMissingChannels = true), fallback.inApp),
    };
    return { merged, hadMissingChannels };
}
function mergeNotificationSettings(raw) {
    const rawMap = raw && typeof raw === 'object' ? raw : null;
    if (!rawMap || Object.keys(rawMap).length === 0) {
        return {
            merged: { ...exports.DEFAULT_NOTIFICATION_SETTINGS },
            writeNeeded: true,
            mode: 'missing_defaults',
        };
    }
    const merged = { ...exports.DEFAULT_NOTIFICATION_SETTINGS };
    let writeNeeded = false;
    let hadPartial = false;
    for (const key of EVENT_KEYS) {
        const fallback = exports.DEFAULT_NOTIFICATION_SETTINGS[key];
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
function notificationSettingsToFirestore(settings) {
    const output = {};
    for (const key of EVENT_KEYS) {
        output[key] = { ...settings[key] };
    }
    return output;
}
const db = () => admin.firestore();
async function ensureUserNotificationSettings(userId) {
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
                preferences: { ...exports.DEFAULT_NOTIFICATION_SETTINGS },
                writeNeeded: false,
                mode: 'existing_preserved',
            };
        }
        const raw = userDoc.data()?.notificationSettings;
        const { merged, writeNeeded, mode } = mergeNotificationSettings(raw);
        if (writeNeeded) {
            await userRef.set({
                notificationSettings: notificationSettingsToFirestore(merged),
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            }, { merge: true });
            if (mode === 'missing_defaults') {
                console.log('NOTIFICATION_SETTINGS_MISSING_DEFAULTS_WRITTEN', { userId });
            }
            else {
                console.log('NOTIFICATION_SETTINGS_PARTIAL_DEFAULTS_MERGED', { userId });
            }
        }
        else {
            console.log('NOTIFICATION_SETTINGS_EXISTING_PRESERVED', { userId });
        }
        return { preferences: merged, writeNeeded, mode };
    }
    catch (error) {
        console.log('NOTIFICATION_SETTINGS_ENSURE_FAILED', {
            userId,
            error: error instanceof Error ? error.message : String(error),
        });
        return {
            preferences: { ...exports.DEFAULT_NOTIFICATION_SETTINGS },
            writeNeeded: false,
            mode: 'existing_preserved',
        };
    }
}
function resolveNotificationPreferences(raw) {
    return mergeNotificationSettings(raw).merged;
}
/** Enabled unless user explicitly set notificationSettings.{event}.{channel} === false. */
function resolveChannelEnabled(rawSettings, eventKey, channel) {
    const defaultEnabled = exports.DEFAULT_NOTIFICATION_SETTINGS[eventKey][channel];
    if (!rawSettings || typeof rawSettings !== 'object') {
        return defaultEnabled;
    }
    const eventRaw = rawSettings[eventKey];
    if (!eventRaw || typeof eventRaw !== 'object') {
        return defaultEnabled;
    }
    const channelValue = eventRaw[channel];
    if (channelValue === false) {
        return false;
    }
    if (channelValue === true) {
        return true;
    }
    return defaultEnabled;
}
