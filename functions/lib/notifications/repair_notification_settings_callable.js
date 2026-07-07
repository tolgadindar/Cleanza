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
exports.repairAllUserNotificationSettings = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const notification_settings_defaults_1 = require("./notification_settings_defaults");
const notification_secrets_1 = require("./notification_secrets");
const db = () => admin.firestore();
async function assertActiveAdmin(uid) {
    const adminDoc = await db().collection('admins').doc(uid).get();
    if (!adminDoc.exists || adminDoc.data()?.isActive !== true) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem için yönetici yetkisi gerekir');
    }
}
exports.repairAllUserNotificationSettings = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    await assertActiveAdmin(request.auth.uid);
    let processed = 0;
    let repaired = 0;
    let lastDoc;
    while (true) {
        let query = db().collection('users').orderBy(admin.firestore.FieldPath.documentId()).limit(100);
        if (lastDoc) {
            query = query.startAfter(lastDoc);
        }
        const snapshot = await query.get();
        if (snapshot.empty)
            break;
        for (const doc of snapshot.docs) {
            processed += 1;
            const result = await (0, notification_settings_defaults_1.ensureUserNotificationSettings)(doc.id);
            if (result.writeNeeded)
                repaired += 1;
        }
        lastDoc = snapshot.docs[snapshot.docs.length - 1];
        if (snapshot.size < 100)
            break;
    }
    return { processed, repaired };
});
