"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkCorporateSlaBreaches = void 0;
exports.checkCorporateSlaBreachesCore = checkCorporateSlaBreachesCore;
/**
 * P1: corporate SLA monitoring — flags corporate job requests that sat in
 * approval_required/pending past their leadResponseDeadlineAt (see
 * defaultSlaPolicy in organization_membership.ts). Mirrors the onSchedule
 * pattern in notifications/reminder_worker.ts.
 */
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
async function checkCorporateSlaBreachesCore() {
    const now = firestore_1.Timestamp.now();
    const snapshot = await db()
        .collection('jobs')
        .where('approvalStatus', '==', 'pending')
        .where('slaBreached', '==', false)
        .where('leadResponseDeadlineAt', '<=', now)
        .limit(200)
        .get();
    let breached = 0;
    for (const doc of snapshot.docs) {
        const job = doc.data();
        try {
            await doc.ref.update({
                slaBreached: true,
                slaBreachedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
            await db()
                .collection('adminAuditEvents')
                .add({
                action: 'corporate_sla_breach',
                targetType: 'job',
                targetId: doc.id,
                organizationId: job.organizationId ?? null,
                serviceLocationId: job.serviceLocationId ?? null,
                leadResponseDeadlineAt: job.leadResponseDeadlineAt ?? null,
                isTestData: job.isTestData === true,
                testRunId: job.testRunId ?? null,
                serverTimestamp: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
            breached += 1;
            console.log('CORPORATE_SLA_BREACH', { jobId: doc.id, organizationId: job.organizationId });
        }
        catch (error) {
            console.log('CORPORATE_SLA_BREACH_CHECK_FAILED', { jobId: doc.id, error });
        }
    }
    return { checked: snapshot.size, breached };
}
exports.checkCorporateSlaBreaches = (0, scheduler_1.onSchedule)({
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
}, async () => {
    await checkCorporateSlaBreachesCore();
});
