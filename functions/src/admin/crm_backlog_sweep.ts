/**
 * Owner request 2026-10-13, found live while checking "6 destek kaydı": those
 * 6 turned out to be `provider_request` interview cases created by
 * createProviderApplicationCase (crm_workspace.ts) the moment a usta/keşif
 * operatörü application reaches pending_review — with no staff, "Mülakat
 * için arayın" in the case description is an instruction nobody ever reads,
 * so none of them had ever been called.
 *
 * One-time, explicitly-triggered sweep — deliberately NOT a cron, so it
 * never acts on an unknown-sized backlog unattended. Safe to press more than
 * once: skips anything already marked contacted.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertStaffPermission, loadStaffContext } from './staff_permissions';
import { matchAndBackfillProviderFromLead } from '../identity/phone_otp';
import { normalizePhoneE164 } from '../identity/phone_verification_core';
import { triggerProviderApplicationInterviewCall } from '../support/voice_outbound_satisfaction_call';
import { adminFirestore } from '../test_accounts/admin_sdk';

type Json = Record<string, unknown>;
type CaseRow = Json & { id: string };

const db = () => adminFirestore();

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function wasCaseContacted(data: Json): boolean {
  return (
    data.outboundCallTriggered === true ||
    Boolean(data.lastManualContactKind) ||
    data.source === 'voice_ai'
  );
}

export async function processPendingProviderApplicationCasesHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.update');
  if (ctx.roleTemplate !== 'super_admin') {
    throw new HttpsError('permission-denied', 'Bu işlem yalnızca super_admin rolüne açık.');
  }

  const snap = await db()
    .collection('crm_cases')
    .where('caseType', '==', 'provider_request')
    .limit(200)
    .get();

  const candidates = snap.docs
    .map((d): CaseRow => ({ id: d.id, ...(d.data() as Json) }))
    .filter((c) => c.isTestData !== true && Boolean(c.providerId) && !wasCaseContacted(c));

  let calledCount = 0;
  let skippedNoPhoneCount = 0;
  const processedCaseNumbers: string[] = [];

  for (const crmCase of candidates) {
    const providerId = text(crmCase.providerId);
    const userSnap = await db().collection('users').doc(providerId).get();
    const user = (userSnap.data() ?? {}) as Json;
    const toNumber = normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber);
    if (!toNumber) {
      skippedNoPhoneCount += 1;
      continue;
    }
    // Backfills the ad-lead name/trade onto providers who signed up before
    // the phone_otp.ts root-cause fix existed — closes the same
    // "İsimsiz başvuru" gap for the existing backlog, not just new signups.
    await matchAndBackfillProviderFromLead(providerId, toNumber, user).catch((error) =>
      console.error('PROVIDER_APPLICATION_SWEEP_LEAD_BACKFILL_FAILED', {
        providerId,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
    const refreshedSnap = await db().collection('users').doc(providerId).get();
    const refreshedUser = (refreshedSnap.data() ?? user) as Json;
    const providerName = text(refreshedUser.fullName) || text(refreshedUser.firstName) || 'Usta adayı';
    const category = text(refreshedUser.primaryCategory) || text(refreshedUser.profession) || 'kategori belirtilmedi';
    const city = text(user.serviceCity);

    void triggerProviderApplicationInterviewCall({
      caseId: crmCase.id,
      providerId,
      providerName,
      toNumber,
      category,
      city,
    });
    calledCount += 1;
    processedCaseNumbers.push(text(crmCase.caseNumber) || crmCase.id);
  }

  return {
    ok: true,
    scanned: candidates.length,
    calledCount,
    skippedNoPhoneCount,
    processedCaseNumbers,
  };
}

export const processPendingProviderApplicationCases = onCall(
  processPendingProviderApplicationCasesHandler,
);
