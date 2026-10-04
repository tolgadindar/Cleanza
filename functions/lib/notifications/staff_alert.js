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
exports.getNotifiableStaffUids = getNotifiableStaffUids;
exports.notifyStaffOfEvent = notifyStaffOfEvent;
const admin = __importStar(require("firebase-admin"));
const push_provider_1 = require("./push_provider");
const db = () => admin.firestore();
/** Staff eligible for operational push alerts: active employment + CRM access
 * (mirrors the `crm.access` permission check in staff_permissions.ts), or
 * super_admin regardless of the permissions map (same fallback the client's
 * StaffAuthority uses — a super_admin is always allowed into the CRM).
 */
async function getNotifiableStaffUids() {
    const snap = await db()
        .collection('staff')
        .where('employmentStatus', '==', 'active')
        .get();
    return snap.docs
        .filter((doc) => {
        const data = doc.data();
        const perms = data.permissions ?? {};
        return perms['crm.access'] === true || data.role === 'super_admin';
    })
        .map((doc) => doc.id);
}
/** Pushes an operational alert (new signup, new job) to every notifiable
 * staff member. Best-effort: a missing/stale fcmToken just yields
 * `no_token`/`failed` per-recipient (see push_provider.ts), never throws.
 */
async function notifyStaffOfEvent(title, body, data) {
    const uids = await getNotifiableStaffUids();
    await Promise.all(uids.map((uid) => (0, push_provider_1.sendPushToUser)(uid, title, body, data)));
}
