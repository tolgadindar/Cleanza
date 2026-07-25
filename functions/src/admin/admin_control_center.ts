import { randomUUID } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { onCall, CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { assertPanelAdmin } from '../test_accounts/panel_admin_auth';
import { assertStaffPermission, loadStaffContext, PermissionScope } from './staff_permissions';

type Json = Record<string, unknown>;
type Environment = 'sandbox' | 'live';

const db = () => adminFirestore();
const ADMIN_SAFE_KEYS = new Set([
  'id', 'providerId', 'customerId', 'jobId', 'paymentId', 'voucherId', 'status',
  'providerStatus', 'reviewStatus', 'paymentStatus', 'closureStatus', 'qualityStatus',
  'correctionStatus', 'otpStatus', 'isProviderApproved', 'paymentEligible',
  'invoiceCapable', 'expenseVoucherEligible', 'isTestData', 'testRunId', 'environment',
  'isProduction', 'legalStatus', 'subMerchantType', 'providerTier', 'primaryCategory',
  'serviceCategories', 'serviceCity', 'serviceDistricts', 'riskTags', 'failureCode',
  'failureStage', 'createdAt', 'updatedAt', 'closedAt', 'issuedAt', 'deadlineAt',
  'signatureStatus', 'evidenceStatus', 'currency', 'amount', 'counts', 'providers',
  'payments', 'paidHeld', 'failures', 'approved', 'pending', 'suspended',
]);

export function sanitizeAdminProjection(input: Json): Json {
  const output: Json = {};
  for (const [key, value] of Object.entries(input)) {
    if (!ADMIN_SAFE_KEYS.has(key)) continue;
    if (Array.isArray(value)) {
      output[key] = value.map((item) => item && typeof item === 'object'
        ? sanitizeAdminProjection(item as Json) : item);
    } else if (value && typeof value === 'object' && !(value instanceof Timestamp)) {
      output[key] = sanitizeAdminProjection(value as Json);
    } else {
      output[key] = value;
    }
  }
  return output;
}

export function assertEnvironmentIsolation(data: Json, requested: Environment, testRunId?: string): void {
  const isTest = data.isTestData === true;
  const environment = String(data.environment ?? (isTest ? 'sandbox' : 'live'));
  if (environment !== requested) throw new HttpsError('failed-precondition', 'Ortam eşleşmiyor.');
  if (requested === 'sandbox') {
    const actualRun = String(data.testRunId ?? '');
    if (!isTest || !testRunId || actualRun !== testRunId || data.isProduction === true) {
      throw new HttpsError('failed-precondition', 'Test izolasyonu doğrulanamadı.');
    }
  } else if (isTest || data.isProduction === false) {
    throw new HttpsError('failed-precondition', 'Canlı kayıt doğrulanamadı.');
  }
}

const PROVIDER_TRANSITIONS: Record<string, Set<string>> = {
  pending: new Set(['approved', 'rejected']),
  approved: new Set(['suspended']),
  suspended: new Set(['approved', 'rejected']),
  rejected: new Set(['pending']),
};
const FINANCE_TRANSITIONS: Record<string, Set<string>> = {
  pending_accounting_review: new Set(['approved_for_invoice', 'approved_for_expense_voucher', 'tax_registration_required', 'rejected']),
  approved_for_invoice: new Set(['suspended']),
  approved_for_expense_voucher: new Set(['suspended']),
  tax_registration_required: new Set(['pending_accounting_review', 'rejected']),
  suspended: new Set(['pending_accounting_review']),
  rejected: new Set(['pending_accounting_review']),
};
const PAYMENT_TRANSITIONS: Record<string, Set<string>> = {
  payment_missing: new Set(['paid_held', 'failed', 'cancelled']),
  paid_held: new Set(['provider_release_approved', 'refund_pending', 'fraud_review']),
  refund_pending: new Set(['refunded', 'refund_failed']),
  fraud_review: new Set(['paid_held', 'cancelled']),
  provider_release_approved: new Set(['release_failed']),
  release_failed: new Set(['provider_release_approved']),
};
const VOUCHER_TRANSITIONS: Record<string, Set<string>> = {
  pending_accounting_review: new Set(['approved', 'rejected']),
  approved: new Set(['issued']),
  issued: new Set(['payment_authorized']),
  payment_authorized: new Set([]),
  rejected: new Set(['pending_accounting_review']),
};

export function assertTransition(kind: string, before: string, after: string, target: Json): void {
  const graph = kind === 'provider' ? PROVIDER_TRANSITIONS
    : kind === 'finance' ? FINANCE_TRANSITIONS
      : kind === 'expense_voucher' ? VOUCHER_TRANSITIONS
        : PAYMENT_TRANSITIONS;
  if (!graph[before]?.has(after)) throw new HttpsError('failed-precondition', 'Durum geçişine izin verilmiyor.');
  if (kind === 'payment' && after === 'provider_release_approved' && target.closureStatus !== 'closed') {
    throw new HttpsError('failed-precondition', 'İş kapanmadan hakediş onaylanamaz.');
  }
}

function collectionFor(kind: string): string {
  if (kind === 'provider') return 'users';
  if (kind === 'finance') return 'providerFinancePrivate';
  if (kind === 'expense_voucher') return 'expenseVouchersPrivate';
  if (kind === 'payment') return 'payments';
  throw new HttpsError('invalid-argument', 'İşlem türü geçersiz.');
}

function permissionForControlAction(kind: string, nextStatus: string): PermissionScope {
  if (kind === 'provider') {
    if (nextStatus === 'suspended') return 'providers.suspend';
    if (nextStatus === 'approved') return 'providers.reactivate';
    return 'providers.approve';
  }
  if (kind === 'finance') return 'accounting.review';
  if (kind === 'payment') return 'accounting.review';
  if (kind === 'expense_voucher') return 'vouchers.manage';
  throw new HttpsError('invalid-argument', 'İşlem türü geçersiz.');
}

async function assertAdminPermission(request: CallableRequest, permission: PermissionScope): Promise<void> {
  try {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, permission);
    return;
  } catch (error) {
    if (error instanceof HttpsError && error.code !== 'permission-denied') throw error;
  }
  await assertPanelAdmin(request);
}

export async function executeControlAction(request: CallableRequest): Promise<Json> {
  const body = (request.data ?? {}) as Json;
  const kind = String(body.kind ?? '');
  const nextStatus = String(body.nextStatus ?? '').trim();
  await assertAdminPermission(request, permissionForControlAction(kind, nextStatus));
  const environment = String(body.environment ?? '') as Environment;
  const testRunId = String(body.testRunId ?? '').trim() || undefined;
  const reason = String(body.reason ?? '').trim();
  const targetId = String(body.targetId ?? '').trim();
  if (!targetId || !nextStatus || !reason || !['sandbox', 'live'].includes(environment)) {
    throw new HttpsError('invalid-argument', 'Zorunlu işlem bilgileri eksik.');
  }
  const targetRef = db().collection(collectionFor(kind)).doc(targetId);
  const correlationId = randomUUID();
  const auditRef = db().collection('adminAuditEvents').doc();
  let sanitizedBefore: Json = {};
  let sanitizedAfter: Json = {};
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(targetRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
    const before = snap.data() as Json;
    assertEnvironmentIsolation(before, environment, testRunId);
    const current = String(before.status ?? before.providerStatus ?? before.reviewStatus ?? '');
    assertTransition(kind, current, nextStatus, before);
    if (kind === 'expense_voucher' && before.issuedAt && nextStatus === 'issued') {
      throw new HttpsError('already-exists', 'Mükerrer gider pusulası işlemi engellendi.');
    }
    const statusField = kind === 'provider' ? 'providerStatus' : kind === 'finance' ? 'reviewStatus' : 'status';
    const patch: Json = { [statusField]: nextStatus, updatedAt: FieldValue.serverTimestamp() };
    if (kind === 'finance') {
      patch.paymentEligible = nextStatus === 'approved_for_invoice' || nextStatus === 'approved_for_expense_voucher';
      patch.invoiceCapable = nextStatus === 'approved_for_invoice';
      patch.expenseVoucherEligible = nextStatus === 'approved_for_expense_voucher';
    }
    if (kind === 'provider') patch.isProviderApproved = nextStatus === 'approved';
    sanitizedBefore = sanitizeAdminProjection(before);
    sanitizedAfter = sanitizeAdminProjection({ ...before, ...patch });
    tx.update(targetRef, patch);
    tx.create(auditRef, {
      actorUid: request.auth!.uid, action: `${kind}_status_change`, targetType: kind,
      targetId, before: sanitizedBefore, after: sanitizedAfter, reason, correlationId,
      testRunId: testRunId ?? null, environment, serverTimestamp: FieldValue.serverTimestamp(),
    });
  });
  return { ok: true, correlationId, target: sanitizedAfter };
}

async function count(query: FirebaseFirestore.Query): Promise<number> {
  return (await query.count().get()).data().count;
}

export async function getControlCenterSnapshot(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'dashboard.read');
  const body = (request.data ?? {}) as Json;
  const environment = String(body.environment ?? 'sandbox') as Environment;
  if (!['sandbox', 'live'].includes(environment)) throw new HttpsError('invalid-argument', 'Ortam geçersiz.');
  const isTest = environment === 'sandbox';
  const users = db().collection('users').where('isTestData', '==', isTest);
  const jobs = db().collection('jobs').where('isTestData', '==', isTest);
  const payments = db().collection('payments').where('isTestData', '==', isTest);
  const finance = db().collection('providerFinancePrivate').where('isTestData', '==', isTest);
  const vouchers = db().collection('expenseVouchersPrivate').where('isTestData', '==', isTest);
  const disputes = db().collection('legalDisputeCases').where('isTestData', '==', isTest);
  const alerts = db().collection('securityAlerts').where('isTestData', '==', isTest);
  const [customers, approved, pending, suspended, activeJobs, corrections, held, paymentFailures, accountingQueue, voucherQueue, disputeCount, securityAlertCount] = await Promise.all([
    count(users.where('userType', '==', 'customer')),
    count(users.where('providerStatus', '==', 'approved')),
    count(users.where('providerStatus', '==', 'pending')),
    count(users.where('providerStatus', '==', 'suspended')),
    count(jobs.where('status', 'in', ['accepted', 'in_progress', 'waiting_customer_confirmation'])),
    count(jobs.where('correctionStatus', '==', 'requested')),
    count(payments.where('status', '==', 'paid_held')),
    count(payments.where('status', 'in', ['failed', 'release_failed', 'refund_failed'])),
    count(finance.where('reviewStatus', '==', 'pending_accounting_review')),
    count(vouchers.where('reviewStatus', '==', 'pending_accounting_review')),
    count(disputes.where('status', 'in', ['open', 'under_review'])),
    count(alerts.where('status', '==', 'open')),
  ]);
  return { environment, generatedAt: new Date().toISOString(), counts: { customers, providers: { approved, pending, suspended }, activeJobs, corrections, payments: { paidHeld: held, failures: paymentFailures }, accountingQueue, expenseVoucherQueue: voucherQueue, disputes: disputeCount, securityAlerts: securityAlertCount } };
}

export const getAdminControlCenterSnapshot = onCall({ enforceAppCheck: true }, getControlCenterSnapshot);
export const executeAdminControlAction = onCall({ enforceAppCheck: true }, async (request) => {
  try {
    return await executeControlAction(request);
  } catch (error) {
    if (request.auth?.uid) {
      const body = (request.data ?? {}) as Json;
      await db().collection('adminAuditEvents').add({
        actorUid: request.auth.uid,
        action: 'denied_admin_action',
        targetType: String(body.kind ?? 'unknown').slice(0, 64),
        targetId: String(body.targetId ?? 'unknown').slice(0, 128),
        correlationId: randomUUID(),
        environment: String(body.environment ?? 'unknown').slice(0, 16),
        testRunId: String(body.testRunId ?? '').slice(0, 128) || null,
        serverTimestamp: FieldValue.serverTimestamp(),
      });
    }
    throw error;
  }
});
