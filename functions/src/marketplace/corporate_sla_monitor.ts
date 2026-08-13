/**
 * P1: corporate SLA monitoring — flags corporate job requests that sat in
 * approval_required/pending past their leadResponseDeadlineAt (see
 * defaultSlaPolicy in organization_membership.ts). Mirrors the onSchedule
 * pattern in notifications/reminder_worker.ts.
 */
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { Timestamp } from 'firebase-admin/firestore';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

export async function checkCorporateSlaBreachesCore(): Promise<{ checked: number; breached: number }> {
  const now = Timestamp.now();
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
        slaBreachedAt: adminFieldValue().serverTimestamp(),
        updatedAt: adminFieldValue().serverTimestamp(),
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
          serverTimestamp: adminFieldValue().serverTimestamp(),
        });
      breached += 1;
      console.log('CORPORATE_SLA_BREACH', { jobId: doc.id, organizationId: job.organizationId });
    } catch (error) {
      console.log('CORPORATE_SLA_BREACH_CHECK_FAILED', { jobId: doc.id, error });
    }
  }

  return { checked: snapshot.size, breached };
}

export const checkCorporateSlaBreaches = onSchedule(
  {
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
  },
  async () => {
    await checkCorporateSlaBreachesCore();
  },
);
