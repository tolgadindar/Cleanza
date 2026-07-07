import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { ensureUserNotificationSettings } from './notification_settings_defaults';
import { NOTIFICATION_CHANNEL_SECRETS } from './notification_secrets';

const db = () => admin.firestore();

async function assertActiveAdmin(uid: string): Promise<void> {
  const adminDoc = await db().collection('admins').doc(uid).get();
  if (!adminDoc.exists || adminDoc.data()?.isActive !== true) {
    throw new HttpsError('permission-denied', 'Bu işlem için yönetici yetkisi gerekir');
  }
}

export const repairAllUserNotificationSettings = onCall(
  { secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli');
  }

  await assertActiveAdmin(request.auth.uid);

  let processed = 0;
  let repaired = 0;
  let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | undefined;

  while (true) {
    let query: FirebaseFirestore.Query = db().collection('users').orderBy(admin.firestore.FieldPath.documentId()).limit(100);
    if (lastDoc) {
      query = query.startAfter(lastDoc);
    }

    const snapshot = await query.get();
    if (snapshot.empty) break;

    for (const doc of snapshot.docs) {
      processed += 1;
      const result = await ensureUserNotificationSettings(doc.id);
      if (result.writeNeeded) repaired += 1;
    }

    lastDoc = snapshot.docs[snapshot.docs.length - 1];
    if (snapshot.size < 100) break;
  }

  return { processed, repaired };
});
