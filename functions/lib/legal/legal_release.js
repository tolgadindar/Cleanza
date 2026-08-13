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
exports.__legalReleaseTestHelpers = exports.withdrawLegalReleaseConsent = exports.recordLegalReleaseAcceptance = void 0;
exports.recordLegalReleaseAcceptanceHandler = recordLegalReleaseAcceptanceHandler;
exports.withdrawLegalReleaseConsentHandler = withdrawLegalReleaseConsentHandler;
exports.assertLegalReleaseProductionReady = assertLegalReleaseProductionReady;
const admin = __importStar(require("firebase-admin"));
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const legal_company_config_1 = require("../config/legal_company_config");
const db = () => admin.firestore();
function requireAuth(request) {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    }
    return request.auth.uid;
}
function sha256(content) {
    return (0, crypto_1.createHash)('sha256').update(content, 'utf8').digest('hex');
}
/** Append-only legal release acceptance record. */
async function recordLegalReleaseAcceptanceHandler(request) {
    const authUid = requireAuth(request);
    const data = request.data ?? {};
    const userId = String(data.userId ?? authUid).trim();
    if (userId !== authUid) {
        throw new https_1.HttpsError('permission-denied', 'Başkası adına kayıt oluşturulamaz.');
    }
    const documentType = String(data.documentType ?? '').trim();
    const documentVersion = String(data.documentVersion ?? '').trim();
    const documentHash = String(data.documentHash ?? '').trim().toLowerCase();
    if (!documentType || !documentVersion || !documentHash) {
        throw new https_1.HttpsError('invalid-argument', 'Belge kimliği eksik.');
    }
    const ref = await db().collection('legalReleaseAcceptances').add({
        userId,
        role: String(data.role ?? 'customer').trim(),
        documentType,
        documentVersion,
        documentHash,
        accepted: data.accepted === true,
        acceptedAt: admin.firestore.FieldValue.serverTimestamp(),
        withdrawnAt: null,
        jobId: data.jobId ? String(data.jobId) : null,
        transactionId: data.transactionId ? String(data.transactionId) : null,
        appPlatform: data.appPlatform ?? null,
        appVersion: data.appVersion ?? null,
        locale: data.locale ?? 'tr',
        environment: data.environment ?? null,
        isTestData: data.isTestData === true,
        testRunId: data.isTestData ? String(data.testRunId ?? '') : null,
        recordKind: 'acceptance',
        contentHashAlgorithm: 'SHA-256',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { ok: true, acceptanceId: ref.id };
}
/** Marketing withdrawal — new audit event; prior acceptance preserved. */
async function withdrawLegalReleaseConsentHandler(request) {
    const authUid = requireAuth(request);
    const data = request.data ?? {};
    const userId = String(data.userId ?? authUid).trim();
    if (userId !== authUid) {
        throw new https_1.HttpsError('permission-denied', 'Başkası adına işlem yapılamaz.');
    }
    const documentType = String(data.documentType ?? '').trim();
    const documentVersion = String(data.documentVersion ?? '').trim();
    const documentHash = String(data.documentHash ?? '').trim().toLowerCase();
    const ref = await db().collection('legalReleaseAcceptances').add({
        userId,
        role: String(data.role ?? 'customer').trim(),
        documentType,
        documentVersion,
        documentHash,
        accepted: false,
        acceptedAt: null,
        withdrawnAt: admin.firestore.FieldValue.serverTimestamp(),
        appPlatform: data.appPlatform ?? null,
        appVersion: data.appVersion ?? null,
        locale: data.locale ?? 'tr',
        environment: data.environment ?? null,
        isTestData: data.isTestData === true,
        testRunId: data.isTestData ? String(data.testRunId ?? '') : null,
        recordKind: 'withdrawal',
        contentHashAlgorithm: 'SHA-256',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { ok: true, withdrawalId: ref.id };
}
function assertLegalReleaseProductionReady(isTestData) {
    if (isTestData)
        return;
    const missing = (0, legal_company_config_1.missingProductionFields)();
    if (missing.length > 0) {
        throw new https_1.HttpsError('failed-precondition', 'LEGAL_RELEASE_NOT_READY');
    }
}
exports.recordLegalReleaseAcceptance = (0, https_1.onCall)({ region: 'us-central1' }, recordLegalReleaseAcceptanceHandler);
exports.withdrawLegalReleaseConsent = (0, https_1.onCall)({ region: 'us-central1' }, withdrawLegalReleaseConsentHandler);
exports.__legalReleaseTestHelpers = { sha256, assertLegalReleaseProductionReady };
