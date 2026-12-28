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
exports.customerSupportCallbackCron = exports.RETRY_AFTER_MS = exports.RESULT_AFTER_MS = exports.MAX_CALLBACK_ATTEMPTS = void 0;
exports.queueSupportCallback = queueSupportCallback;
exports.provenPhoneOf = provenPhoneOf;
exports.runCustomerSupportCallbacks = runCustomerSupportCallbacks;
/**
 * "Geri aranmak istiyorum" on a support request: Elif rings the customer
 * (owner, 2026-12-28: "Elif arasın"). Requests that arrive between 19:00 and
 * 09:00 wait for the morning. The call only collects details, so the support
 * case stays open for the owner afterwards.
 *
 * State lives in `crm_cases.callback` (server only). A request made before this
 * file existed has no such field and is never called by itself.
 */
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const notification_secrets_1 = require("../notifications/notification_secrets");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const voice_outbound_satisfaction_call_1 = require("./voice_outbound_satisfaction_call");
const db = () => (0, admin_sdk_1.adminFirestore)();
const text = (value) => String(value ?? '').trim();
exports.MAX_CALLBACK_ATTEMPTS = 3;
exports.RESULT_AFTER_MS = 10 * 60000;
exports.RETRY_AFTER_MS = 2 * 3600000;
const ACTIVE_STATES = ['queued', 'calling'];
const callbackOf = (data) => data?.callback;
/** Closed, or somebody on the team has already contacted the customer. */
const isHandled = (data) => ['resolved', 'closed'].includes(text(data?.status)) || Boolean(data?.lastManualContactKind);
/** One running callback per customer; a second request joins the first call. */
async function queueSupportCallback(params) {
    const earlier = await db().collection('crm_cases').where('customerId', '==', params.customerId).limit(100).get();
    const running = earlier.docs.some((doc) => {
        const data = doc.data();
        const state = callbackOf(data)?.state;
        return doc.id !== params.caseId && !isHandled(data) && state !== undefined && ACTIVE_STATES.includes(state);
    });
    const callback = {
        state: running ? 'merged' : 'queued',
        category: params.category,
        attempts: 0,
        nextAtMs: params.nowMs ?? Date.now(),
    };
    await db().collection('crm_cases').doc(params.caseId).set({ callback }, { merge: true });
    return callback.state;
}
/**
 * The number to ring, or '' when this account has not proven it by SMS. The
 * profile (`users.phoneNumber`, `phoneVerified`) is the account holder's to
 * write, so on its own it could send Elif to a stranger.
 */
async function provenPhoneOf(customerId) {
    const user = (await db().collection('users').doc(customerId).get()).data();
    if (!user || user.isTestAccount === true)
        return '';
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(text(user.phoneNumberE164) || text(user.phoneNumber));
    if (!phone)
        return '';
    const claim = (await db().collection('phone_identity_claims').doc((0, phone_identity_registry_1.phoneIdentityKey)(phone)).get()).data();
    if (claim?.proven === true) {
        const owner = text(claim.uid);
        if (owner === customerId)
            return phone;
        // A staff member's or usta's own customer account: the claim is on the owner.
        if (owner && owner === (await (0, phone_identity_registry_1.separateBuyerOwnerUid)(customerId)))
            return phone;
    }
    const record = await admin.auth().getUser(customerId).catch(() => null);
    return record?.phoneNumber === phone ? phone : '';
}
const ALERTS = {
    reached: {
        title: 'Elif destek müşterisiyle görüştü',
        body: 'Talep açık, cevabınızı bekliyor. Görüşme CRM vakasında.',
    },
    unreached: {
        title: 'Destek müşterisine ulaşılamadı',
        body: 'Elif aradı ama görüşemedi. Müşteriyi elle arayın, numara CRM vakasında.',
    },
    no_phone: {
        title: 'Destek müşterisi geri arama bekliyor',
        body: 'Numarası SMS ile doğrulanmadığı için Elif aramadı. CRM vakasından elle arayın.',
    },
};
async function alertStaff(caseId, alert) {
    await (0, notification_triggers_helpers_1.notifyStaffAlert)({ dedupeKey: `support_callback_${alert}_${caseId}`, ...ALERTS[alert] }).catch((error) => console.error('SUPPORT_CALLBACK_ALERT_FAILED', {
        caseId,
        message: error instanceof Error ? error.message : String(error),
    }));
}
async function finish(caseId, state, alert) {
    await db().collection('crm_cases').doc(caseId).set({ callback: { state } }, { merge: true });
    if (alert)
        await alertStaff(caseId, alert);
}
/** Takes the case for this run; null when it was closed or taken meanwhile. */
async function claim(caseId, nowMs) {
    const ref = db().collection('crm_cases').doc(caseId);
    return db().runTransaction(async (tx) => {
        const data = (await tx.get(ref)).data();
        const callback = callbackOf(data);
        if (!callback || callback.state !== 'queued' || isHandled(data))
            return null;
        const next = {
            ...callback,
            state: 'calling',
            attempts: callback.attempts + 1,
            calledAtMs: nowMs,
            conversationId: '',
        };
        tx.set(ref, { callback: next }, { merge: true });
        return { customerId: text(data?.customerId), callback: next };
    });
}
async function placeCall(caseId, nowMs) {
    const claimed = await claim(caseId, nowMs);
    if (!claimed)
        return;
    const phone = await provenPhoneOf(claimed.customerId);
    if (!phone)
        return finish(caseId, 'team', 'no_phone');
    const result = await (0, voice_outbound_satisfaction_call_1.triggerCustomerSupportCallbackCall)({
        caseId,
        customerId: claimed.customerId,
        toNumber: phone,
        category: claimed.callback.category,
    });
    if (result.ok) {
        await db()
            .collection('crm_cases')
            .doc(caseId)
            .set({ callback: { conversationId: result.conversationId } }, { merge: true });
    }
    // A call that could not be placed keeps no conversation id and is tried again below.
}
async function readResult(caseId, callback, nowMs) {
    if (nowMs - (callback.calledAtMs ?? 0) < exports.RESULT_AFTER_MS)
        return;
    const result = callback.conversationId ? await (0, voice_outbound_satisfaction_call_1.fetchCallResult)(caseId, callback.conversationId) : 'not_reached';
    if (result === 'reached') {
        return finish(caseId, 'reached', callback.ownerAlerted === true ? undefined : 'reached');
    }
    // Results we may not read at all: calling blindly could ring the same person again and again.
    if (result === 'unreadable' || callback.attempts >= exports.MAX_CALLBACK_ATTEMPTS) {
        return finish(caseId, 'team', 'unreached');
    }
    await db()
        .collection('crm_cases')
        .doc(caseId)
        .set({ callback: { state: 'queued', nextAtMs: nowMs + exports.RETRY_AFTER_MS } }, { merge: true });
}
async function runCustomerSupportCallbacks(nowMs = Date.now()) {
    const snap = await db().collection('crm_cases').where('callback.state', 'in', ACTIVE_STATES).limit(50).get();
    for (const doc of snap.docs) {
        const data = doc.data();
        const callback = callbackOf(data);
        if (!callback)
            continue;
        try {
            if (isHandled(data))
                await finish(doc.id, 'stopped');
            else if (callback.state === 'calling')
                await readResult(doc.id, callback, nowMs);
            else if (callback.nextAtMs <= nowMs && (0, voice_outbound_satisfaction_call_1.isWithinIstanbulBusinessHours)(new Date(nowMs))) {
                await placeCall(doc.id, nowMs);
            }
        }
        catch (error) {
            console.error('SUPPORT_CALLBACK_FAILED', {
                caseId: doc.id,
                message: error instanceof Error ? error.message : String(error),
            });
        }
    }
}
exports.customerSupportCallbackCron = (0, scheduler_1.onSchedule)({
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS, voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY],
    maxInstances: 1,
    timeoutSeconds: 300,
}, async () => {
    await runCustomerSupportCallbacks();
});
