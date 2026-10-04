/**
 * Leftover test-account cleanup (2026-10-04, operatör talebi: "geçmişten kalan
 * test hesaplarını sil - usta müşteri hepsi").
 *
 * Permanent and irreversible, so it is deliberately two-step and conservative:
 *  1. `purgeTestAccounts` with `dryRun` (default) only LISTS the candidates.
 *  2. Execution needs the exact `uids` the operator chose from that list plus
 *     the confirmation token, and re-checks every account server-side.
 * A candidate must carry the server-written test markers (`isTestAccount` or
 * `isTestData` === true). Staff, the protected super admin, the caller, Cleanza
 * Ekibi members and any account with real (non-test) jobs or payments are never
 * candidates. Only the account itself (users / providers / providerFinancePrivate
 * docs + the Auth user) is removed; test jobs/offers/payments are left to the
 * existing transactional reset (reset_prelaunch_transactional.ts).
 */
import * as admin from 'firebase-admin';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  assertRecentSignIn,
  assertStaffPermission,
  loadStaffContext,
  PROTECTED_SUPER_ADMIN_UID,
  writeStaffAudit,
} from '../admin/staff_permissions';
import { adminFirestore } from './admin_sdk';

const db = () => adminFirestore();

export const PURGE_TEST_ACCOUNTS_CONFIRMATION = 'CONFIRM_DELETE_TEST_ACCOUNTS';

export type PurgeFacts = {
  uid: string;
  user: Record<string, unknown>;
  callerUid: string;
  hasStaffDoc: boolean;
  hasRealActivity: boolean;
};

export type PurgeDecision = { eligible: true } | { eligible: false; reason: string };

export function evaluateTestAccountPurge(f: PurgeFacts): PurgeDecision {
  const no = (reason: string): PurgeDecision => ({ eligible: false, reason });
  if (f.user.isTestAccount !== true && f.user.isTestData !== true) return no('Test işareti yok.');
  if (f.uid === PROTECTED_SUPER_ADMIN_UID) return no('Korumalı süper yönetici.');
  if (f.uid === f.callerUid) return no('Kendi hesabınız.');
  if (f.hasStaffDoc) return no('Personel hesabı.');
  if (f.user.isCleanzaInternalTeam === true) return no('Cleanza Ekibi üyesi.');
  if (f.hasRealActivity) return no('Gerçek iş veya ödeme geçmişi var.');
  return { eligible: true };
}

function labelFor(uid: string, d: Record<string, unknown>): string {
  const name = String(d.legalName ?? d.fullName ?? d.displayName ?? '').trim() ||
    `${String(d.firstName ?? '')} ${String(d.lastName ?? '')}`.trim();
  const role = d.isProvider === true ? 'usta' : 'müşteri';
  return `${name || uid} (${role})`;
}

async function hasRealActivity(uid: string): Promise<boolean> {
  const [asCustomer, asProvider, payments] = await Promise.all([
    db().collection('jobs').where('customerId', '==', uid).limit(20).get(),
    db().collection('jobs').where('providerId', '==', uid).limit(20).get(),
    db().collection('payments').where('providerId', '==', uid).limit(20).get(),
  ]);
  const real = (d: FirebaseFirestore.QueryDocumentSnapshot) => d.data().isTestData !== true;
  const customerPayments = await db().collection('payments').where('customerId', '==', uid).limit(20).get();
  return [...asCustomer.docs, ...asProvider.docs, ...payments.docs, ...customerPayments.docs].some(real);
}

async function loadCandidates(callerUid: string) {
  const [byAccount, byData] = await Promise.all([
    db().collection('users').where('isTestAccount', '==', true).limit(500).get(),
    db().collection('users').where('isTestData', '==', true).limit(500).get(),
  ]);
  const docs = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
  [...byAccount.docs, ...byData.docs].forEach((d) => docs.set(d.id, d));
  const out: Array<{ uid: string; label: string; eligible: boolean; reason: string | null }> = [];
  for (const doc of docs.values()) {
    const user = doc.data();
    const [staffSnap, real] = await Promise.all([db().collection('staff').doc(doc.id).get(), hasRealActivity(doc.id)]);
    const decision = evaluateTestAccountPurge({
      uid: doc.id,
      user,
      callerUid,
      hasStaffDoc: staffSnap.exists,
      hasRealActivity: real,
    });
    out.push({
      uid: doc.id,
      label: labelFor(doc.id, user),
      eligible: decision.eligible,
      reason: decision.eligible ? null : decision.reason,
    });
  }
  out.sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.label.localeCompare(b.label));
  return out;
}

export const purgeTestAccounts = onCall(
  { region: 'us-central1', enforceAppCheck: true, timeoutSeconds: 540, memory: '512MiB' },
  async (request) => {
    const ctx = await loadStaffContext(request);
    if (!ctx.isProtectedSuperAdmin && ctx.roleTemplate !== 'super_admin') {
      throw new HttpsError('permission-denied', 'Bu işlem yalnızca süper yönetici içindir.');
    }
    assertStaffPermission(ctx, 'providers.suspend');

    const candidates = await loadCandidates(ctx.uid);
    const executing = request.data?.dryRun === false;
    if (!executing) {
      return { dryRun: true, candidates, confirmationToken: PURGE_TEST_ACCOUNTS_CONFIRMATION };
    }

    assertRecentSignIn(request);
    if (String(request.data?.confirmationToken ?? '') !== PURGE_TEST_ACCOUNTS_CONFIRMATION) {
      throw new HttpsError('failed-precondition', 'Onay jetonu gerekli.');
    }
    const requested: string[] = Array.isArray(request.data?.uids)
      ? [...new Set((request.data.uids as unknown[]).map((u) => String(u).trim()).filter(Boolean))]
      : [];
    if (requested.length === 0) throw new HttpsError('invalid-argument', 'Silinecek hesap seçilmedi.');
    if (requested.length > 200) throw new HttpsError('invalid-argument', 'En fazla 200 hesap silinebilir.');

    const eligible = new Map(candidates.filter((c) => c.eligible).map((c) => [c.uid, c]));
    const deleted: string[] = [];
    const skipped: Array<{ uid: string; reason: string }> = [];
    for (const uid of requested) {
      if (!eligible.has(uid)) {
        skipped.push({ uid, reason: 'Silinebilir aday değil.' });
        continue;
      }
      try {
        const batch = db().batch();
        batch.delete(db().collection('users').doc(uid));
        batch.delete(db().collection('providers').doc(uid));
        batch.delete(db().collection('providerFinancePrivate').doc(uid));
        await batch.commit();
        try {
          await admin.auth().deleteUser(uid);
        } catch (error) {
          if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
        }
        deleted.push(uid);
      } catch (error) {
        skipped.push({ uid, reason: error instanceof Error ? error.message : 'Silinemedi.' });
      }
    }
    await writeStaffAudit({
      eventType: 'test_accounts_purged',
      actorUid: ctx.uid,
      deletedCount: deleted.length,
      skippedCount: skipped.length,
    });
    return { dryRun: false, deleted, skipped };
  },
);
