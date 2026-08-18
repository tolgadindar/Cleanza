import * as admin from 'firebase-admin';

const db = () => admin.firestore();
const messaging = () => admin.messaging();

export type PushSendResult = {
  status: 'sent' | 'failed' | 'no_token';
  errorCode?: string;
};

async function getUserFcmToken(userId: string): Promise<string | null> {
  const userDoc = await db().collection('users').doc(userId).get();
  if (!userDoc.exists) return null;
  return (userDoc.data()?.fcmToken as string | undefined) || null;
}

export async function sendPushToUser(
  userId: string,
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<PushSendResult> {
  const token = await getUserFcmToken(userId);
  if (!token) return { status: 'no_token' };

  try {
    await messaging().send({
      token,
      notification: { title, body },
      data: data || {},
      android: {
        priority: 'high',
        notification: { sound: 'default', channelId: 'default' },
      },
      apns: {
        payload: { aps: { sound: 'default', badge: 1 } },
      },
    });
    return { status: 'sent' };
  } catch (error: unknown) {
    const errorCode = (error as { code?: string } | undefined)?.code ?? 'unknown';
    console.error('PUSH_SEND_FAILED', { userId, errorCode });
    return { status: 'failed', errorCode };
  }
}
