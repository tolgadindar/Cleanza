"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.processPendingProviderApplicationCases = void 0;
exports.processPendingProviderApplicationCasesHandler = processPendingProviderApplicationCasesHandler;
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
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("./staff_permissions");
const phone_otp_1 = require("../identity/phone_otp");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
function text(value) {
    return String(value ?? '').trim();
}
function wasCaseContacted(data) {
    return (data.outboundCallTriggered === true ||
        Boolean(data.lastManualContactKind) ||
        data.source === 'voice_ai');
}
async function processPendingProviderApplicationCasesHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.update');
    if (ctx.roleTemplate !== 'super_admin') {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca super_admin rolüne açık.');
    }
    const snap = await db()
        .collection('crm_cases')
        .where('caseType', '==', 'provider_request')
        .limit(200)
        .get();
    const candidates = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((c) => c.isTestData !== true && Boolean(c.providerId) && !wasCaseContacted(c));
    let calledCount = 0;
    let skippedNoPhoneCount = 0;
    const processedCaseNumbers = [];
    for (const crmCase of candidates) {
        const providerId = text(crmCase.providerId);
        const userSnap = await db().collection('users').doc(providerId).get();
        const user = (userSnap.data() ?? {});
        const toNumber = (0, phone_verification_core_1.normalizePhoneE164)(user.phoneNumberE164 ?? user.phoneNumber);
        if (!toNumber) {
            skippedNoPhoneCount += 1;
            continue;
        }
        // Backfills the ad-lead name/trade onto providers who signed up before
        // the phone_otp.ts root-cause fix existed — closes the same
        // "İsimsiz başvuru" gap for the existing backlog, not just new signups.
        await (0, phone_otp_1.matchAndBackfillProviderFromLead)(providerId, toNumber, user).catch((error) => console.error('PROVIDER_APPLICATION_SWEEP_LEAD_BACKFILL_FAILED', {
            providerId,
            message: error instanceof Error ? error.message : String(error),
        }));
        const refreshedSnap = await db().collection('users').doc(providerId).get();
        const refreshedUser = (refreshedSnap.data() ?? user);
        const providerName = text(refreshedUser.fullName) || text(refreshedUser.firstName) || 'Usta adayı';
        const category = text(refreshedUser.primaryCategory) || text(refreshedUser.profession) || 'kategori belirtilmedi';
        const city = text(user.serviceCity);
        void (0, voice_outbound_satisfaction_call_1.triggerProviderApplicationInterviewCall)({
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
exports.processPendingProviderApplicationCases = (0, https_1.onCall)(processPendingProviderApplicationCasesHandler);
