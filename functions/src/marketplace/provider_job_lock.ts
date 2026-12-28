import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';

/**
 * Frees the usta of a job that ended without being done (cancelled, expired,
 * closed by staff). Accepting an offer locks the usta to that job and takes
 * their calendar slot; without this a customer who cancelled before paying left
 * the usta unable to take any other work.
 *
 * Only a lock held by THIS job is removed, so it is safe to call twice and
 * never touches an usta who has moved on to another job.
 */
export async function releaseProviderFromJob(providerId: string, jobId: string): Promise<boolean> {
  if (!providerId || !jobId) return false;
  const db = adminFirestore();
  const lockRefs = ['users', 'providers'].map((name) => db.collection(name).doc(providerId));
  const scheduleRef = db.collection('job_scheduling').doc(jobId);
  return db.runTransaction(async (tx) => {
    const [user, provider, schedule] = await Promise.all([...lockRefs, scheduleRef].map((ref) => tx.get(ref)));
    const now = adminFieldValue().serverTimestamp();
    let released = false;
    for (const snap of [user, provider]) {
      if (!snap.exists || String(snap.data()?.activeJobId ?? '') !== jobId) continue;
      released = true;
      tx.set(
        snap.ref,
        {
          activeJobId: adminFieldValue().delete(),
          isLockedByActiveJob: false,
          lockReason: adminFieldValue().delete(),
          updatedAt: now,
        },
        { merge: true },
      );
    }
    if (schedule.exists && String(schedule.data()?.scheduleStatus ?? '') !== 'cancelled') {
      tx.set(scheduleRef, { scheduleStatus: 'cancelled', updatedAt: now }, { merge: true });
    }
    return released;
  });
}
