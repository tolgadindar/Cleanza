import * as admin from 'firebase-admin';
import {CallableRequest, HttpsError, onCall} from 'firebase-functions/v2/https';
import {
  FINANCE_REVIEW_STATUSES, holderNameMatch, ibanBankName, isApprovedFinanceProfile, isCompleteFinanceProfile,
  PENDING_FINANCE_REVIEW_STATUSES, isValidTurkishIban, isValidTurkishIdentityNumber, LEGAL_STATUSES, maskedFinanceProfile, normalizeIban, ProviderLegalStatus,
} from './provider_finance_private';
import {plainLetters} from '../identity/person_name';
import {assertStaffPermission, loadStaffContext} from '../admin/staff_permissions';
import {IYZICO_API_KEY, IYZICO_SECRET_KEY} from './iyzico_config';
import {notifyProviderCompanyNudge} from '../notifications/notification_triggers_helpers';
import {createNotificationForUser} from '../notifications/notification_engine';
import {NOTIFICATION_EMAIL_SECRETS} from '../notifications/notification_secrets';
import {notifyStaffOfProviderFinance, startsFinanceReview} from '../notifications/provider_submission_alert';
import {ensureIyzicoSubMerchantForUid} from './iyzico_submerchant';

const db = () => admin.firestore();
const OWNER_FIELDS = new Set([
  'legalStatus', 'legalCompanyTitle', 'registeredTitle', 'taxOffice', 'taxNumber',
  'identityNumber', 'iban', 'verifiedAddress', 'contactName', 'contactSurname',
  'email', 'phoneNumber', 'expenseVoucherDeclaration', 'expenseVoucherConsent',
]);

function requireAuth(request: CallableRequest<unknown>): string {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return request.auth.uid;
}

async function assertAccounting(request: CallableRequest): Promise<void> {
  const staff = await loadStaffContext(request);
  assertStaffPermission(staff, 'accounting.review');
}

export async function getProviderFinanceProfileHandler(request: CallableRequest) {
  const uid = requireAuth(request);
  const snap = await db().collection('providerFinancePrivate').doc(uid).get();
  return {ok: true, profile: maskedFinanceProfile(snap.data() ?? {})};
}

export async function listProviderFinanceReviewsHandler(request: CallableRequest) {
  requireAuth(request);
  await assertAccounting(request);
  const snapshot = await db().collection('providerFinancePrivate')
    .where('reviewStatus', 'in', [...PENDING_FINANCE_REVIEW_STATUSES])
    .limit(100)
    .get();
  const reviews = await Promise.all(snapshot.docs.map(async (doc) => {
    const data = doc.data();
    const user = (await db().collection('users').doc(doc.id).get()).data() ?? {};
    const masked = maskedFinanceProfile(data);
    return {
      providerId: doc.id,
      providerName: String(user.fullName ?? `${data.contactName ?? ''} ${data.contactSurname ?? ''}`).trim(),
      providerEmail: String(user.email ?? data.email ?? ''),
      legalStatus: data.legalStatus ?? null,
      reviewStatus: data.reviewStatus ?? 'draft',
      paymentEligible: masked.paymentEligible,
      identityNumberMasked: masked.identityNumberMasked,
      ibanMasked: masked.ibanMasked,
      ibanValid: masked.ibanValid,
      ibanBank: masked.ibanBank,
      holderNameMatch: holderNameMatch(data, user),
      verifiedAddress: String(data.verifiedAddress ?? ''),
      phoneNumber: String(data.phoneNumber ?? ''),
      submittedAt: data.updatedAt ?? null,
      isTestData: data.isTestData === true || user.isTestData === true || user.isTestAccount === true,
    };
  }));
  return {ok: true, reviews};
}

/**
 * Full-roster view for admin/accounting — listProviderFinanceReviews only
 * surfaces docs already in a pending review state, so an approved provider
 * who never even started the form (no providerFinancePrivate doc at all)
 * was invisible to staff. This is the "who still hasn't filled in IBAN/tax
 * info" question the owner actually needs answered.
 */
export async function listAllProviderFinanceStatusesHandler(request: CallableRequest) {
  requireAuth(request);
  await assertAccounting(request);
  const usersSnap = await db().collection('users')
    .where('isProvider', '==', true)
    .where('providerStatus', '==', 'approved')
    .limit(300)
    .get();
  const financeSnaps = await db().getAll(
    ...usersSnap.docs.map((doc) => db().collection('providerFinancePrivate').doc(doc.id)),
  );
  const financeById = new Map(financeSnaps.map((snap) => [snap.id, snap.data()]));

  const providers = usersSnap.docs.map((doc) => {
    const user = doc.data();
    const finance = financeById.get(doc.id);
    const masked = finance ? maskedFinanceProfile(finance) : null;
    return {
      providerId: doc.id,
      providerName: String(
        user.fullName ??
          (`${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || doc.id),
      ),
      providerEmail: String(user.email ?? ''),
      hasProfile: finance != null,
      legalStatus: finance?.legalStatus ?? null,
      reviewStatus: finance?.reviewStatus ?? 'not_started',
      paymentEligible: masked?.paymentEligible ?? false,
      ibanMasked: masked?.ibanMasked ?? null,
    };
  });

  // Not-started / incomplete first — that's the actionable list for staff.
  providers.sort((a, b) => {
    const rank = (s: string) => (s === 'approved_for_expense_voucher' ? 2 : s === 'not_started' ? 0 : 1);
    return rank(a.reviewStatus) - rank(b.reviewStatus);
  });

  return {ok: true, providers};
}

export async function saveProviderFinanceProfileHandler(request: CallableRequest<Record<string, unknown>>) {
  const uid = requireAuth(request);
  const input = request.data ?? {};
  const legalStatus = String(input.legalStatus ?? '') as ProviderLegalStatus;
  if (!LEGAL_STATUSES.includes(legalStatus)) throw new HttpsError('invalid-argument', 'Geçerli yasal statü zorunludur.');
  const user = (await db().collection('users').doc(uid).get()).data() ?? {};
  if (user.isProviderApproved !== true && String(user.providerStatus ?? '') !== 'approved') {
    throw new HttpsError('failed-precondition', 'Onaylı usta hesabı gerekli.');
  }
  const ref = db().collection('providerFinancePrivate').doc(uid);
  const current = (await ref.get()).data() ?? {};
  const update: Record<string, unknown> = {providerId: uid, legalStatus};
  for (const [key, value] of Object.entries(input)) if (OWNER_FIELDS.has(key)) update[key] = value;
  // These go to iyzico and on invoices: no decorated letters, spelling untouched.
  for (const key of ['contactName', 'contactSurname', 'registeredTitle', 'legalCompanyTitle']) {
    if (typeof update[key] === 'string') update[key] = plainLetters(update[key] as string);
  }
  if ('iban' in update) {
    const iban = normalizeIban(update.iban);
    if (iban && !isValidTurkishIban(iban)) {
      throw new HttpsError('invalid-argument', 'IBAN geçersiz. TR ile başlayan 26 haneli, doğru bir IBAN girin.');
    }
    update.iban = iban;
  }
  // The gider pusulası is issued in this person's name, so a mistyped TC kimlik
  // number would make the voucher invalid. Sandbox accounts use placeholder ids.
  if (user.isTestData !== true && String(update.identityNumber ?? '').trim() &&
      !isValidTurkishIdentityNumber(update.identityNumber)) {
    throw new HttpsError('invalid-argument', 'TC Kimlik No geçersiz. Lütfen kimliğinizdeki numarayı kontrol edin.');
  }
  if (user.isTestData === true) {
    const runId = String(user.activeSuperTestRunId ?? user.testRunId ?? '').trim();
    if (!runId) throw new HttpsError('permission-denied', 'Test izolasyonu doğrulanamadı.');
    Object.assign(update, {isTestData: true, testRunId: runId, environment: 'sandbox'});
  }
  const merged = {...current, ...update};
  update.reviewStatus = isCompleteFinanceProfile(merged) ?
    (legalStatus === 'PERSONAL_NON_TAXPAYER' ? 'pending_accounting_review' : 'pending_document_review') :
    'information_incomplete';
  update.paymentEligible = false;
  update.holderNameMatch = holderNameMatch({...merged, ...update}, user);
  update.updatedAt = admin.firestore.FieldValue.serverTimestamp();
  await ref.set(update, {merge: true});
  if (update.isTestData !== true && user.isTestAccount !== true &&
      startsFinanceReview(current.reviewStatus, update.reviewStatus)) {
    await notifyStaffOfProviderFinance(uid, user);
  }
  return {ok: true, profile: maskedFinanceProfile({...merged, ...update})};
}

export async function reviewProviderFinanceProfileHandler(request: CallableRequest<Record<string, unknown>>) {
  const actor = requireAuth(request);
  await assertAccounting(request);
  const providerId = String(request.data?.providerId ?? '').trim();
  const status = String(request.data?.status ?? '');
  if (!providerId || !FINANCE_REVIEW_STATUSES.includes(status as never)) throw new HttpsError('invalid-argument', 'Geçersiz inceleme kararı.');
  const ref = db().collection('providerFinancePrivate').doc(providerId);
  const snap = await ref.get();
  if (!snap.exists || !isCompleteFinanceProfile(snap.data() ?? {})) throw new HttpsError('failed-precondition', 'Profil eksik.');
  const legal = String(snap.data()?.legalStatus ?? '');
  if (status === 'approved_for_expense_voucher' && legal !== 'PERSONAL_NON_TAXPAYER') throw new HttpsError('failed-precondition', 'Gider pusulası onayı yalnızca uygun bireysel hesap içindir.');
  if (status === 'approved_for_invoice' && legal === 'PERSONAL_NON_TAXPAYER') throw new HttpsError('failed-precondition', 'Bireysel hesap için fatura onayı kullanılamaz.');
  const paymentEligible = ['approved_for_invoice', 'approved_for_expense_voucher'].includes(status);
  if (paymentEligible) {
    const finance = snap.data() ?? {};
    if (!isValidTurkishIban(finance.iban)) {
      throw new HttpsError('failed-precondition', 'IBAN geçersiz. Usta IBAN bilgisini düzeltmeli.');
    }
    const user = (await db().collection('users').doc(providerId).get()).data() ?? {};
    if (holderNameMatch(finance, user) === 'mismatch' && request.data?.acknowledgeHolderMismatch !== true) {
      throw new HttpsError(
        'failed-precondition',
        'HOLDER_NAME_MISMATCH: Ödeme profilindeki ad soyad, hesap adıyla eşleşmiyor. IBAN başka birine ait olabilir.',
        {reasonCode: 'holder_name_mismatch', bank: ibanBankName(finance.iban)},
      );
    }
  }
  await ref.update({reviewStatus: status, paymentEligible, reviewedBy: actor, reviewedAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp()});
  // Approval also opens the usta's iyzico payout account right away, so the
  // usta never has to find and press a "prepare payout" button. Best effort:
  // checkout retries it, and the usta's own button still works.
  let payoutAccountReady = false;
  if (paymentEligible) {
    try {
      await ensureIyzicoSubMerchantForUid(providerId);
      payoutAccountReady = true;
    } catch (error) {
      console.error('FINANCE_APPROVAL_SUBMERCHANT_FAILED', {providerId, message: error instanceof Error ? error.message : String(error)});
    }
  }
  if (status === 'approved_for_expense_voucher') {
    await notifyProviderCompanyNudge({providerId, kind: 'intro'}).catch((error) =>
      console.error('COMPANY_NUDGE_FAILED', {providerId, message: error instanceof Error ? error.message : String(error)}),
    );
  }
  if (status === 'approved_for_invoice' && snap.data()?.reviewStatus !== status) {
    await createNotificationForUser(providerId, 'providerApplicationStatus', INVOICE_APPROVED_NOTICE,
      {channelAllowlist: ['inApp', 'email']}).catch((error) =>
      console.error('FINANCE_APPROVAL_NOTICE_FAILED', {providerId, message: error instanceof Error ? error.message : String(error)}),
    );
  }
  return {ok: true, reviewStatus: status, paymentEligible, payoutAccountReady};
}

export const INVOICE_APPROVED_NOTICE = {
  title: 'Fatura için onaylandınız',
  body: "Vergi bilgileriniz onaylandı. Artık Ürünlerim'den ürün ekleyebilirsiniz.",
  emailSubject: 'Cleanza: Fatura için onaylandınız',
  actionRoute: '/provider_products',
};

function isStrictSandboxIdentity(user: Record<string, unknown>, runId: string): boolean {
  return user.isTestAccount === true && user.isSuperTestAccount === true &&
    user.isTestData === true && runId.length > 0 &&
    String(user.activeSuperTestRunId ?? '') === runId &&
    user.production !== true && user.isProduction !== true;
}

function companyFieldFormatsValid(finance: Record<string, unknown>): boolean {
  const tax = String(finance.taxNumber ?? '').replace(/\s/g, '');
  const iban = String(finance.iban ?? '').replace(/\s/g, '').toUpperCase();
  const email = String(finance.email ?? '');
  const phone = String(finance.phoneNumber ?? '').replace(/\s/g, '');
  return /^\d{10}$/.test(tax) && /^TR\d{24}$/.test(iban) &&
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && /^\+?\d{10,15}$/.test(phone);
}

export async function reviewStrictSandboxCompanyHandler(request: CallableRequest<Record<string, unknown>>) {
  const actor = requireAuth(request);
  const providerId = String(request.data?.providerId ?? '').trim();
  const expectedRunId = String(request.data?.expectedTestRunId ?? '').trim();
  if (!providerId || providerId !== actor) throw new HttpsError('permission-denied', 'Yalnızca kendi izole test kaydınız incelenebilir.');
  const userRef = db().collection('users').doc(providerId);
  const financeRef = db().collection('providerFinancePrivate').doc(providerId);
  const auditRef = db().collection('providerFinanceReviewAudit').doc(providerId + '_' + expectedRunId + '_approved_for_invoice');
  return db().runTransaction(async (tx) => {
    const [userSnap, financeSnap, auditSnap] = await Promise.all([tx.get(userRef), tx.get(financeRef), tx.get(auditRef)]);
    const user = userSnap.data() ?? {}; const finance = financeSnap.data() ?? {};
    const approvedProvider = user.isProviderApproved === true || String(user.providerStatus ?? '') === 'approved';
    if (!approvedProvider || !isStrictSandboxIdentity(user, expectedRunId)) throw new HttpsError('permission-denied', 'İzole Sandbox hesabı doğrulanamadı.');
    if (finance.providerId !== providerId || finance.isTestData !== true || finance.environment !== 'sandbox' ||
        String(finance.testRunId ?? '') !== expectedRunId || finance.production === true || finance.isProduction === true) {
      throw new HttpsError('permission-denied', 'Özel finans kaydı izolasyonu doğrulanamadı.');
    }
    if (finance.legalStatus !== 'LIMITED_OR_JOINT_STOCK_COMPANY' || !isCompleteFinanceProfile(finance) || !companyFieldFormatsValid(finance)) {
      throw new HttpsError('failed-precondition', 'Şirket profili eksik veya biçim doğrulaması başarısız.');
    }
    const alreadyApproved = finance.reviewStatus === 'approved_for_invoice' &&
      finance.paymentEligible === true && finance.invoiceCapable === true;
    if (!alreadyApproved) {
      const now = admin.firestore.FieldValue.serverTimestamp();
      tx.update(financeRef, {reviewStatus: 'approved_for_invoice', paymentEligible: true, invoiceCapable: true, reviewedBy: actor, reviewedAt: now, updatedAt: now});
      if (!auditSnap.exists) tx.create(auditRef, {providerId, testRunId: expectedRunId, action: 'approved_for_invoice', actorId: actor, isTestData: true, environment: 'sandbox', createdAt: now});
    }
    return {ok: true, changed: !alreadyApproved, idempotent: alreadyApproved, reviewStatus: 'approved_for_invoice', paymentEligible: true, invoiceCapable: true, isolationValid: true, auditRecorded: auditSnap.exists || !alreadyApproved};
  });
}

export async function repairStrictSandboxFinanceIsolationHandler(request: CallableRequest<Record<string, unknown>>) {
  const actor = requireAuth(request);
  const providerId = String(request.data?.providerId ?? '').trim();
  if (!providerId || providerId !== actor) throw new HttpsError('permission-denied', 'Yalnızca kendi izole test kaydınız onarılabilir.');
  const userRef = db().collection('users').doc(providerId);
  const financeRef = db().collection('providerFinancePrivate').doc(providerId);
  const auditRef = db().collection('providerFinanceReviewAudit').doc(providerId + '_isolation_repair');
  return db().runTransaction(async (tx) => {
    const [userSnap, financeSnap] = await Promise.all([tx.get(userRef), tx.get(financeRef)]);
    if (!userSnap.exists || !financeSnap.exists) throw new HttpsError('not-found', 'İzole hesap kaydı bulunamadı.');
    const user = userSnap.data() ?? {}; const finance = financeSnap.data() ?? {};
    const runId = String(user.activeSuperTestRunId ?? '').trim();
    const deterministicLimitedMigration =
      finance.subMerchantType === 'LIMITED_OR_JOINT_STOCK_COMPANY' &&
      (finance.legalStatus == null || finance.legalStatus === 'LIMITED_OR_JOINT_STOCK_COMPANY');
    if (!isStrictSandboxIdentity(user, runId) || user.isProviderApproved !== true ||
        finance.production === true || finance.isProduction === true ||
        !deterministicLimitedMigration) {
      throw new HttpsError('permission-denied', 'İzolasyon onarımı bu kayıt için güvenli değil.');
    }
    if (finance.providerId != null && String(finance.providerId) !== providerId) {
      throw new HttpsError('permission-denied', 'Finans kaydı farklı sağlayıcıya ait.');
    }
    if (finance.environment != null && !['', 'sandbox'].includes(String(finance.environment))) {
      throw new HttpsError('permission-denied', 'Üretim ortamı kaydı onarılamaz.');
    }
    const mismatches = [
      ...(finance.providerId === providerId ? [] : ['providerId']),
      ...(finance.isTestData === true ? [] : ['isTestData']),
      ...(String(finance.testRunId ?? '') === runId ? [] : ['testRunId']),
      ...(finance.environment === 'sandbox' ? [] : ['environment']),
      ...(finance.legalStatus == null ? ['legalStatus'] : []),
      ...(finance.reviewStatus == null ? ['reviewStatus'] : []),
      ...(finance.paymentEligible == null ? ['paymentEligible'] : []),
      ...(finance.invoiceCapable == null ? ['invoiceCapable'] : []),
    ];
    if (mismatches.length) {
      const now = admin.firestore.FieldValue.serverTimestamp();
      const update: Record<string, unknown> = {
        providerId, isTestData: true, testRunId: runId, environment: 'sandbox', updatedAt: now,
      };
      if (finance.legalStatus == null) update.legalStatus = 'LIMITED_OR_JOINT_STOCK_COMPANY';
      if (finance.reviewStatus == null) update.reviewStatus = 'pending_accounting_review';
      if (finance.paymentEligible == null) update.paymentEligible = false;
      if (finance.invoiceCapable == null) update.invoiceCapable = false;
      tx.update(financeRef, update);
      tx.set(auditRef, {providerId, testRunId: runId, action: 'sandbox_isolation_metadata_repaired', fields: mismatches, actorId: actor, isTestData: true, environment: 'sandbox', createdAt: now}, {merge: true});
    }
    return {ok: true, changed: mismatches.length > 0, repairedFields: mismatches, providerIdMatches: true, isTestData: true, testRunMatches: true, environment: 'sandbox', productionMarker: false, legalStatus: 'LIMITED_OR_JOINT_STOCK_COMPANY', reviewStatus: finance.reviewStatus ?? 'pending_accounting_review', paymentEligible: finance.paymentEligible ?? false, invoiceCapable: finance.invoiceCapable ?? false};
  });
}

export async function createProviderWithdrawalRequestHandler(request: CallableRequest<Record<string, unknown>>) {
  const uid = requireAuth(request);
  const amount = Number(request.data?.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new HttpsError('invalid-argument', 'Geçerli tutar zorunludur.');
  const financeRef = db().collection('providerFinancePrivate').doc(uid);
  const finance = (await financeRef.get()).data() ?? {};
  if (!isApprovedFinanceProfile(finance)) throw new HttpsError('failed-precondition', 'Onaylı vergi ve ödeme profili gerekli.');
  if (finance.isTestData === true && (!String(finance.testRunId ?? '').trim() || finance.environment !== 'sandbox')) throw new HttpsError('permission-denied', 'Test izolasyonu doğrulanamadı.');
  const ref = db().collection('withdrawal_requests').doc();
  await ref.create({providerId: uid, amount, financeRef: financeRef.path, status: 'pending', isTestData: finance.isTestData === true, testRunId: finance.testRunId ?? null, createdAt: admin.firestore.FieldValue.serverTimestamp(), processedAt: null, adminNote: null});
  return {ok: true, requestId: ref.id, status: 'pending'};
}

export const getProviderFinanceProfile = onCall({enforceAppCheck: true}, getProviderFinanceProfileHandler);
export const listProviderFinanceReviews = onCall({enforceAppCheck: true}, listProviderFinanceReviewsHandler);
export const listAllProviderFinanceStatuses = onCall({enforceAppCheck: true}, listAllProviderFinanceStatusesHandler);
export const saveProviderFinanceProfile = onCall({enforceAppCheck: true}, saveProviderFinanceProfileHandler);
export const reviewProviderFinanceProfile = onCall({enforceAppCheck: true, secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_EMAIL_SECRETS]}, reviewProviderFinanceProfileHandler);
export const createProviderWithdrawalRequest = onCall({enforceAppCheck: true}, createProviderWithdrawalRequestHandler);
export const reviewStrictSandboxCompany = onCall({enforceAppCheck: false}, reviewStrictSandboxCompanyHandler);
export const repairStrictSandboxFinanceIsolation = onCall({enforceAppCheck: false}, repairStrictSandboxFinanceIsolationHandler);
