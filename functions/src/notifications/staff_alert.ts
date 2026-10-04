import * as admin from 'firebase-admin';
import { sendPushToUser } from './push_provider';

const db = () => admin.firestore();

/** Staff eligible for operational push alerts: active employment + CRM access
 * (mirrors the `crm.access` permission check in staff_permissions.ts), or
 * super_admin regardless of the permissions map (same fallback the client's
 * StaffAuthority uses — a super_admin is always allowed into the CRM).
 */
export async function getNotifiableStaffUids(): Promise<string[]> {
  const snap = await db()
    .collection('staff')
    .where('employmentStatus', '==', 'active')
    .get();

  return snap.docs
    .filter((doc) => {
      const data = doc.data();
      const perms = (data.permissions as Record<string, boolean> | undefined) ?? {};
      return perms['crm.access'] === true || data.role === 'super_admin';
    })
    .map((doc) => doc.id);
}

/** Pushes an operational alert (new signup, new job) to every notifiable
 * staff member. Best-effort: a missing/stale fcmToken just yields
 * `no_token`/`failed` per-recipient (see push_provider.ts), never throws.
 */
export async function notifyStaffOfEvent(
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  const uids = await getNotifiableStaffUids();
  await Promise.all(uids.map((uid) => sendPushToUser(uid, title, body, data)));
}
