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
exports.redeemCustomerAppHandoff = exports.createCustomerAppHandoff = exports.APP_HANDOFF_TTL_MS = exports.APP_HANDOFFS_COLLECTION = void 0;
exports.handoffPlayUrl = handoffPlayUrl;
exports.createCustomerAppHandoffHandler = createCustomerAppHandoffHandler;
exports.redeemCustomerAppHandoffHandler = redeemCustomerAppHandoffHandler;
/**
 * Carries a customer's session from the web to a freshly installed Android app
 * (owner, 2026-12-26: "indirdikten sonra da direk hesabı açık bir şekilde olsun").
 *
 * The signed-in web page (web/indir.html) asks for a one-time code and opens the
 * Play Store with it in the install referrer; the app reads it on its first
 * launch and trades it for a session. The code never travels by SMS: whoever
 * only has the SMS gets the plain Play page and signs in with an SMS code.
 *
 *  - customers only, never usta, staff or separate buyer accounts, checked when
 *    the code is made and again when it is used;
 *  - 96 random bits, only the SHA-256 is stored, 1 hour, one use;
 *  - the app asks "is this you?" with the last digits of the number before it
 *    signs in, so a Play link made by somebody else cannot silently put a
 *    person into that somebody's account.
 * Same switch as the request link (system_settings/customerRequestLink).
 */
const crypto_1 = require("crypto");
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const customer_request_link_core_1 = require("../marketplace/customer_request_link_core");
const customer_lead_follow_up_1 = require("../marketplace/customer_lead_follow_up");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const phone_identity_registry_1 = require("./phone_identity_registry");
const phone_otp_1 = require("./phone_otp");
const db = () => admin.firestore();
exports.APP_HANDOFFS_COLLECTION = 'customer_app_handoffs';
exports.APP_HANDOFF_TTL_MS = 60 * 60 * 1000;
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.birtakimyazilim.cleanza';
const INVALID_MESSAGE = 'Bu oturum bağlantısı artık geçerli değil. SMS koduyla giriş yapın.';
function handoffRef(token) {
    return db().collection(exports.APP_HANDOFFS_COLLECTION).doc((0, crypto_1.createHash)('sha256').update(token).digest('hex'));
}
function invalid() {
    return new https_1.HttpsError('failed-precondition', INVALID_MESSAGE, { reasonCode: 'app_handoff_invalid' });
}
/** The customer's profile, or null when this account must never be opened this way. */
async function handoffCustomer(uid) {
    if (!uid || (0, phone_identity_registry_1.isSeparateBuyerUid)(uid))
        return null;
    const [snap, privileged, record] = await Promise.all([
        db().collection('users').doc(uid).get(),
        (0, phone_otp_1.isPrivilegedAccount)(uid),
        admin.auth().getUser(uid).catch(() => null),
    ]);
    const user = snap.data();
    if (!user || !record || record.disabled)
        return null;
    return (0, phone_otp_1.evaluateGuestCustomerPhoneAccount)(user, privileged).allowed ? user : null;
}
/** Play Store address whose install referrer opens this customer's session once. */
function handoffPlayUrl(token) {
    const referrer = `utm_source=cleanza_web&utm_medium=indir&utm_campaign=musteri_takip&cz=${token}`;
    return `${PLAY_URL}&referrer=${encodeURIComponent(referrer)}`;
}
async function createCustomerAppHandoffHandler(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'createCustomerAppHandoff', maxAttempts: 10, windowSeconds: 60 * 60 });
    const settings = await db().collection('system_settings').doc(customer_request_link_core_1.REQUEST_LINK_SETTINGS_DOC).get();
    if (!(0, customer_request_link_core_1.readRequestLinkSettings)(settings.data()).enabled || !(await handoffCustomer(uid))) {
        return { ok: true, playUrl: PLAY_URL, signedIn: false };
    }
    const token = (0, crypto_1.randomBytes)(12).toString('base64url');
    const nowMs = Date.now();
    await handoffRef(token).set({
        uid,
        createdAt: new Date(nowMs),
        expiresAt: new Date(nowMs + exports.APP_HANDOFF_TTL_MS),
    });
    return { ok: true, playUrl: handoffPlayUrl(token), signedIn: true };
}
/**
 * Called by the Android app on its first launch.
 *  - `action: 'peek'`: whose account it is (last digits only), nothing is used up;
 *  - `action: 'redeem'`: after the person said "yes, that is me", once.
 */
async function redeemCustomerAppHandoffHandler(request) {
    const ip = String(request.rawRequest?.ip ?? 'unknown');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: (0, crypto_1.createHash)('sha256').update(ip).digest('hex').slice(0, 32),
        action: 'redeemCustomerAppHandoff',
        maxAttempts: 20,
        windowSeconds: 60 * 60,
    });
    const token = request.data?.token;
    if (!(0, customer_request_link_core_1.isRequestLinkToken)(token))
        throw invalid();
    const ref = handoffRef(token);
    const usable = (data) => !!data && !data.usedAt && ((0, customer_lead_follow_up_1.millisOf)(data.expiresAt) ?? 0) > Date.now();
    const data = (await ref.get()).data();
    if (!usable(data))
        throw invalid();
    const uid = String(data.uid ?? '');
    const user = await handoffCustomer(uid);
    if (!user)
        throw invalid();
    if (request.data?.action !== 'redeem') {
        return { ok: true, phoneLast4: String(user.phoneNumberE164 ?? user.phoneNumber ?? '').slice(-4) };
    }
    await db().runTransaction(async (tx) => {
        if (!usable((await tx.get(ref)).data()))
            throw invalid();
        tx.set(ref, { usedAt: new Date() }, { merge: true });
    });
    return { ok: true, customToken: await admin.auth().createCustomToken(uid) };
}
// The download page is plain HTML without App Check; it needs a session instead.
exports.createCustomerAppHandoff = (0, https_1.onCall)(createCustomerAppHandoffHandler);
// Only the app itself has a reason to call this one.
exports.redeemCustomerAppHandoff = (0, https_1.onCall)({ enforceAppCheck: true }, redeemCustomerAppHandoffHandler);
