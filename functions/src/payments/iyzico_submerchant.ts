import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { callIyzico, createIyzicoClient } from './iyzico_client';
import { assertIyzicoConfigured, assertIyzicoEnvironmentForRecord, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { isStrictIsolatedTest } from './phase12_domain';
import { assertLiveFinanceOwnership, assertPrivateFinanceIsolation, clientSafeFinanceResult, iyzicoTypeForApprovedProfile, PRIVATE_FINANCE_FIELDS } from './provider_finance_private';

export type SubMerchantType = 'PERSONAL' | 'PRIVATE_COMPANY' | 'LIMITED_OR_JOINT_STOCK_COMPANY';
export const SUBMERCHANT_SENSITIVE_FIELDS = [...PRIVATE_FINANCE_FIELDS, 'identityNumber'] as const;

export type SanitizedSubMerchantFailure = {
  httpStatus: number | null;
  iyzicoStatus: string;
  errorCode: string;
  errorMessage: string;
  conversationId: string;
  requestStage: string;
  correlationId: string;
};

function safeScalar(value: unknown, maxLength = 120): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).replace(/[\r\n\t]/g, ' ').trim().slice(0, maxLength);
}

export function sanitizeSubMerchantFailure(
  source: unknown,
  requestStage: string,
  correlationId: string,
): SanitizedSubMerchantFailure {
  const data = source && typeof source === 'object'
    ? source as Record<string, unknown>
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

function text(data: Record<string, unknown>, key: string): string {
  return String(data[key] ?? '').trim();
}

export function buildVerifiedSubMerchantRequest(providerId: string, user: Record<string, unknown>, finance: Record<string, unknown>) {
  const approved = user.isProviderApproved === true || user.isApprovedProvider === true || user.providerApproved === true;
  if (!approved || String(user.providerStatus ?? user.status ?? '') !== 'approved') throw new HttpsError('failed-precondition', 'Usta hesabı ödeme almaya uygun değil.');
  const runId = text(finance, 'testRunId');
  if (user.isTestData === true) {
    if (!isStrictIsolatedTest(user, runId)) throw new HttpsError('permission-denied', 'Sandbox ödeme hesabı izolasyonu doğrulanamadı.');
    assertPrivateFinanceIsolation(finance, providerId, runId);
  } else {
    assertLiveFinanceOwnership(finance, providerId);
  }
  const type = iyzicoTypeForApprovedProfile(finance) as SubMerchantType;
  const request: Record<string, unknown> = {
    locale: 'tr', conversationId: `submerchant_${providerId}`, subMerchantExternalId: `cleanza_${providerId}`,
    subMerchantType: type, name: text(finance, 'legalCompanyTitle') || text(finance, 'registeredTitle') || `${text(finance, 'contactName')} ${text(finance, 'contactSurname')}`.trim(),
    email: text(finance, 'email'), gsmNumber: text(finance, 'phoneNumber'), address: text(finance, 'verifiedAddress'),
    iban: text(finance, 'iban').replace(/\s+/g, '').toUpperCase(), currency: 'TRY',
    contactName: text(finance, 'contactName'), contactSurname: text(finance, 'contactSurname'),
  };
  if (type === 'PERSONAL') request.identityNumber = text(finance, 'identityNumber');
  if (type !== 'PERSONAL') {
    request.taxOffice = text(finance, 'taxOffice'); request.taxNumber = text(finance, 'taxNumber');
    request.legalCompanyTitle = text(finance, 'legalCompanyTitle') || text(finance, 'registeredTitle');
    if (type === 'PRIVATE_COMPANY') request.identityNumber = text(finance, 'identityNumber');
  }
  const required = ['name', 'email', 'gsmNumber', 'address', 'iban', 'contactName', 'contactSurname'];
  if (type === 'PERSONAL') required.push('identityNumber');
  if (type !== 'PERSONAL') required.push('taxOffice', 'taxNumber', 'legalCompanyTitle');
  const missing = required.filter((key) => !String(request[key] ?? '').trim());
  if (missing.length) throw new HttpsError('failed-precondition', `Ödeme hesabı için eksik alanlar: ${missing.join(', ')}.`);
  return request;
}

export async function ensureIyzicoSubMerchantHandler(request: CallableRequest<Record<string, never>>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return ensureIyzicoSubMerchantForUid(request.auth.uid);
}

/**
 * Creates/refreshes the usta's iyzico sub-merchant from their approved finance
 * profile. Callable by the usta themselves (button) and, so nobody has to tap
 * anything, by staff approval (reviewProviderFinanceProfile) and by checkout
 * when an approved usta has no key yet.
 */
export async function ensureIyzicoSubMerchantForUid(uid: string) {
  const privateRef = admin.firestore().collection('providerFinancePrivate').doc(uid);
  const [userSnap, existing] = await Promise.all([admin.firestore().collection('users').doc(uid).get(), privateRef.get()]);
  if (!userSnap.exists) throw new HttpsError('not-found', 'Usta hesabı bulunamadı.');
  if (!existing.exists) throw new HttpsError('failed-precondition', 'Ödeme hesabı bilgileri eksik.');
  const body = buildVerifiedSubMerchantRequest(uid, userSnap.data() ?? {}, existing.data() ?? {});
  const existingKey = text(existing.data() ?? {}, 'subMerchantKey');
  const config = readIyzicoConfig(); assertIyzicoConfigured(config);
  const paymentEnvironment = assertIyzicoEnvironmentForRecord(
    config,
    userSnap.data()?.isTestData === true,
    existing.data()?.environment,
  );
  const client = createIyzicoClient(config);
  const failureRef = privateRef.collection('iyzicoSubmerchantFailures').doc();
  const captureFailure = async (source: unknown, requestStage: string) => {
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
  const invoke = async (
    requestStage: string,
    operation: (payload: Record<string, unknown>) => Promise<any>,
    payload: Record<string, unknown>,
  ) => {
    try {
      const response = await operation(payload);
      if (response?.status !== 'success') {
        const failure = await captureFailure(response, requestStage);
        throw new HttpsError(
          'failed-precondition',
          'iyzico ödeme hesabı hazırlanamadı. Lütfen daha sonra tekrar deneyin.',
          {correlationId: failure.correlationId},
        );
      }
      return response;
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      const failure = await captureFailure(error, requestStage);
      throw new HttpsError(
        'unavailable',
        'iyzico ödeme hizmetine şu anda ulaşılamıyor. Lütfen daha sonra tekrar deneyin.',
        {correlationId: failure.correlationId},
      );
    }
  };
  let result: any;
  if (existingKey) {
    const retrieved: any = await invoke('retrieve', (payload) => callIyzico(client.subMerchant.retrieve.bind(client.subMerchant), payload), {locale: 'tr', conversationId: `submerchant_retrieve_${uid}`, subMerchantExternalId: body.subMerchantExternalId});
    if (retrieved.status !== 'success' || String(retrieved.subMerchantKey ?? '') !== existingKey) throw new HttpsError('failed-precondition', 'iyzico ödeme hesabı doğrulanamadı.');
    result = await invoke('update', (payload) => callIyzico(client.subMerchant.update.bind(client.subMerchant), payload), {...body, subMerchantKey: existingKey});
  } else result = await invoke('create', (payload) => callIyzico(client.subMerchant.create.bind(client.subMerchant), payload), body);
  if (!(existingKey || result.subMerchantKey)) {
    const failure = await captureFailure({status: 'failure', errorCode: 'MISSING_SUBMERCHANT_KEY', conversationId: result.conversationId}, 'response_validation');
    throw new HttpsError('failed-precondition', 'iyzico ödeme hesabı hazırlanamadı. Lütfen daha sonra tekrar deneyin.', {correlationId: failure.correlationId});
  }
  const now = admin.firestore.FieldValue.serverTimestamp();
  await privateRef.set({providerId: uid, subMerchantKey: existingKey || result.subMerchantKey, subMerchantExternalId: body.subMerchantExternalId, subMerchantType: body.subMerchantType, environment: paymentEnvironment, status: 'active', createdAt: existing.data()?.createdAt ?? now, updatedAt: now}, {merge: true});
  return {...clientSafeFinanceResult(paymentEnvironment), idempotent: Boolean(existingKey)};
}

export const ensureIyzicoSubMerchant = onCall({secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY], enforceAppCheck: true}, ensureIyzicoSubMerchantHandler);
