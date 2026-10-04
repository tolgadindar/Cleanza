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
exports.ensureIyzicoSubMerchant = exports.SUBMERCHANT_SENSITIVE_FIELDS = void 0;
exports.sanitizeSubMerchantFailure = sanitizeSubMerchantFailure;
exports.buildVerifiedSubMerchantRequest = buildVerifiedSubMerchantRequest;
exports.ensureIyzicoSubMerchantHandler = ensureIyzicoSubMerchantHandler;
exports.ensureIyzicoSubMerchantForUid = ensureIyzicoSubMerchantForUid;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const iyzico_client_1 = require("./iyzico_client");
const iyzico_config_1 = require("./iyzico_config");
const phase12_domain_1 = require("./phase12_domain");
const provider_finance_private_1 = require("./provider_finance_private");
exports.SUBMERCHANT_SENSITIVE_FIELDS = [...provider_finance_private_1.PRIVATE_FINANCE_FIELDS, 'identityNumber'];
function safeScalar(value, maxLength = 120) {
    if (typeof value !== 'string' && typeof value !== 'number')
        return '';
    return String(value).replace(/[\r\n\t]/g, ' ').trim().slice(0, maxLength);
}
function sanitizeSubMerchantFailure(source, requestStage, correlationId) {
    const data = source && typeof source === 'object'
        ? source
        : {};
    const rawHttpStatus = data.httpStatus ?? data.httpStatusCode ?? data.statusCode;
    const parsedHttpStatus = Number(rawHttpStatus);
    const hasIyzicoResponse = 'status' in data || 'errorCode' in data ||
        'errorMessage' in data || 'conversationId' in data;
    return {
        httpStatus: Number.isInteger(parsedHttpStatus) && parsedHttpStatus >= 100 && parsedHttpStatus <= 599
            ? parsedHttpStatus
            : hasIyzicoResponse
                ? 200
                : null,
        iyzicoStatus: safeScalar(data.status, 40) || 'error',
        errorCode: safeScalar(data.errorCode ?? data.code, 80) || 'UNKNOWN',
        errorMessage: hasIyzicoResponse
            ? 'iyzico ödeme hesabı isteğini reddetti.'
            : 'iyzico ağına güvenli bağlantı kurulamadı.',
        conversationId: safeScalar(data.conversationId, 100),
        requestStage: safeScalar(requestStage, 40),
        correlationId: safeScalar(correlationId, 80),
    };
}
function text(data, key) {
    return String(data[key] ?? '').trim();
}
function buildVerifiedSubMerchantRequest(providerId, user, finance) {
    const approved = user.isProviderApproved === true || user.isApprovedProvider === true || user.providerApproved === true;
    if (!approved || String(user.providerStatus ?? user.status ?? '') !== 'approved')
        throw new https_1.HttpsError('failed-precondition', 'Usta hesabı ödeme almaya uygun değil.');
    const runId = text(finance, 'testRunId');
    if (user.isTestData === true) {
        if (!(0, phase12_domain_1.isStrictIsolatedTest)(user, runId))
            throw new https_1.HttpsError('permission-denied', 'Sandbox ödeme hesabı izolasyonu doğrulanamadı.');
        (0, provider_finance_private_1.assertPrivateFinanceIsolation)(finance, providerId, runId);
    }
    else {
        (0, provider_finance_private_1.assertLiveFinanceOwnership)(finance, providerId);
    }
    const type = (0, provider_finance_private_1.iyzicoTypeForApprovedProfile)(finance);
    const request = {
        locale: 'tr', conversationId: `submerchant_${providerId}`, subMerchantExternalId: `cleanza_${providerId}`,
        subMerchantType: type, name: text(finance, 'legalCompanyTitle') || text(finance, 'registeredTitle') || `${text(finance, 'contactName')} ${text(finance, 'contactSurname')}`.trim(),
        email: text(finance, 'email'), gsmNumber: text(finance, 'phoneNumber'), address: text(finance, 'verifiedAddress'),
        iban: text(finance, 'iban').replace(/\s+/g, '').toUpperCase(), currency: 'TRY',
        contactName: text(finance, 'contactName'), contactSurname: text(finance, 'contactSurname'),
    };
    if (type === 'PERSONAL')
        request.identityNumber = text(finance, 'identityNumber');
    if (type !== 'PERSONAL') {
        request.taxOffice = text(finance, 'taxOffice');
        request.taxNumber = text(finance, 'taxNumber');
        request.legalCompanyTitle = text(finance, 'legalCompanyTitle') || text(finance, 'registeredTitle');
        if (type === 'PRIVATE_COMPANY')
            request.identityNumber = text(finance, 'identityNumber');
    }
    const required = ['name', 'email', 'gsmNumber', 'address', 'iban', 'contactName', 'contactSurname'];
    if (type === 'PERSONAL')
        required.push('identityNumber');
    if (type !== 'PERSONAL')
        required.push('taxOffice', 'taxNumber', 'legalCompanyTitle');
    const missing = required.filter((key) => !String(request[key] ?? '').trim());
    if (missing.length)
        throw new https_1.HttpsError('failed-precondition', `Ödeme hesabı için eksik alanlar: ${missing.join(', ')}.`);
    return request;
}
async function ensureIyzicoSubMerchantHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return ensureIyzicoSubMerchantForUid(request.auth.uid);
}
/**
 * Creates/refreshes the usta's iyzico sub-merchant from their approved finance
 * profile. Callable by the usta themselves (button) and, so nobody has to tap
 * anything, by staff approval (reviewProviderFinanceProfile) and by checkout
 * when an approved usta has no key yet.
 */
async function ensureIyzicoSubMerchantForUid(uid) {
    const privateRef = admin.firestore().collection('providerFinancePrivate').doc(uid);
    const [userSnap, existing] = await Promise.all([admin.firestore().collection('users').doc(uid).get(), privateRef.get()]);
    if (!userSnap.exists)
        throw new https_1.HttpsError('not-found', 'Usta hesabı bulunamadı.');
    if (!existing.exists)
        throw new https_1.HttpsError('failed-precondition', 'Ödeme hesabı bilgileri eksik.');
    const body = buildVerifiedSubMerchantRequest(uid, userSnap.data() ?? {}, existing.data() ?? {});
    const existingKey = text(existing.data() ?? {}, 'subMerchantKey');
    const config = (0, iyzico_config_1.readIyzicoConfig)();
    (0, iyzico_config_1.assertIyzicoConfigured)(config);
    const paymentEnvironment = (0, iyzico_config_1.assertIyzicoEnvironmentForRecord)(config, userSnap.data()?.isTestData === true, existing.data()?.environment);
    const client = (0, iyzico_client_1.createIyzicoClient)(config);
    const failureRef = privateRef.collection('iyzicoSubmerchantFailures').doc();
    const captureFailure = async (source, requestStage) => {
        const failure = sanitizeSubMerchantFailure(source, requestStage, failureRef.id);
        await failureRef.set({
            ...failure,
            providerId: uid,
            testRunId: text(existing.data() ?? {}, 'testRunId'),
            environment: paymentEnvironment,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        return failure;
    };
    const invoke = async (requestStage, operation, payload) => {
        try {
            const response = await operation(payload);
            if (response?.status !== 'success') {
                const failure = await captureFailure(response, requestStage);
                throw new https_1.HttpsError('failed-precondition', 'iyzico ödeme hesabı hazırlanamadı. Lütfen daha sonra tekrar deneyin.', { correlationId: failure.correlationId });
            }
            return response;
        }
        catch (error) {
            if (error instanceof https_1.HttpsError)
                throw error;
            const failure = await captureFailure(error, requestStage);
            throw new https_1.HttpsError('unavailable', 'iyzico ödeme hizmetine şu anda ulaşılamıyor. Lütfen daha sonra tekrar deneyin.', { correlationId: failure.correlationId });
        }
    };
    let result;
    if (existingKey) {
        const retrieved = await invoke('retrieve', (payload) => (0, iyzico_client_1.callIyzico)(client.subMerchant.retrieve.bind(client.subMerchant), payload), { locale: 'tr', conversationId: `submerchant_retrieve_${uid}`, subMerchantExternalId: body.subMerchantExternalId });
        if (retrieved.status !== 'success' || String(retrieved.subMerchantKey ?? '') !== existingKey)
            throw new https_1.HttpsError('failed-precondition', 'iyzico ödeme hesabı doğrulanamadı.');
        result = await invoke('update', (payload) => (0, iyzico_client_1.callIyzico)(client.subMerchant.update.bind(client.subMerchant), payload), { ...body, subMerchantKey: existingKey });
    }
    else
        result = await invoke('create', (payload) => (0, iyzico_client_1.callIyzico)(client.subMerchant.create.bind(client.subMerchant), payload), body);
    if (!(existingKey || result.subMerchantKey)) {
        const failure = await captureFailure({ status: 'failure', errorCode: 'MISSING_SUBMERCHANT_KEY', conversationId: result.conversationId }, 'response_validation');
        throw new https_1.HttpsError('failed-precondition', 'iyzico ödeme hesabı hazırlanamadı. Lütfen daha sonra tekrar deneyin.', { correlationId: failure.correlationId });
    }
    const now = admin.firestore.FieldValue.serverTimestamp();
    await privateRef.set({ providerId: uid, subMerchantKey: existingKey || result.subMerchantKey, subMerchantExternalId: body.subMerchantExternalId, subMerchantType: body.subMerchantType, environment: paymentEnvironment, status: 'active', createdAt: existing.data()?.createdAt ?? now, updatedAt: now }, { merge: true });
    return { ...(0, provider_finance_private_1.clientSafeFinanceResult)(paymentEnvironment), idempotent: Boolean(existingKey) };
}
exports.ensureIyzicoSubMerchant = (0, https_1.onCall)({ secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY], enforceAppCheck: true }, ensureIyzicoSubMerchantHandler);
