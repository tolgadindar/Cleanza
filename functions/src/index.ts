import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest, onCall } from 'firebase-functions/v2/https';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import {
  createSubMerchant,
  initializePayment,
  verifyPayment,
  approvePayment,
  getPaytrToken
} from './payment_functions';

export { createSubMerchant, initializePayment, verifyPayment, approvePayment, getPaytrToken };

admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();

type PricingStat = {
  category: string;
  city?: string;
  windowDays: number;
  sampleSize: number;
  median: number;
  p25: number;
  p75: number;
  avg: number;
  updatedAt: FirebaseFirestore.Timestamp;
};

const WINDOWS = [30, 90, 180, 365];
const MIN_SAMPLE = 10;

// Yardımcı: persentil
const percentile = (arr: number[], p: number) => {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
};

const median = (arr: number[]) => percentile(arr, 50);

async function computeForWindow(windowDays: number) {
  const cutoff = admin.firestore.Timestamp.fromDate(
    new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000),
  );

  // jobs.price > 0, status completed
  const snap = await db
    .collection('jobs')
    .where('status', '==', 'completed')
    // .where('paymentStatus', 'in', ['odemeAlindi', 'isTamamlandi']) // istersen aç
    .where('createdAt', '>=', cutoff)
    .get();

  // category + city bucket
  const buckets = new Map<string, { category: string; city?: string; prices: number[] }>();

  snap.docs.forEach((d) => {
    const data = d.data();
    const cat = data.category as string | undefined;
    if (!cat) return;
    const city = (data.city as string | undefined) || 'all';
    const price = Number(data.price);
    if (!price || price <= 0) return;

    const key = `${cat}__${city}`;
    const bucket = buckets.get(key) || { category: cat, city, prices: [] };
    bucket.prices.push(price);
    buckets.set(key, bucket);
  });

  const writes: Promise<any>[] = [];

  for (const [, bucket] of buckets) {
    const { category, city, prices } = bucket;
    if (prices.length < MIN_SAMPLE) continue;

    // outlier trim (IQR)
    const p25 = percentile(prices, 25);
    const p75 = percentile(prices, 75);
    const trimmed = prices.filter((v) => v >= p25 && v <= p75);
    const arr = trimmed.length >= MIN_SAMPLE ? trimmed : prices;

    const stat: PricingStat = {
      category,
      city: city === 'all' ? undefined : city,
      windowDays,
      sampleSize: arr.length,
      median: median(arr),
      p25: percentile(arr, 25),
      p75: percentile(arr, 75),
      avg: arr.reduce((a, b) => a + b, 0) / arr.length,
      updatedAt: admin.firestore.Timestamp.now(),
    };

    const docId = `${category}_${city}_${windowDays}`;
    writes.push(db.collection('pricing_stats').doc(docId).set(stat, { merge: true }));
  }

  if (writes.length) {
    await Promise.all(writes);
  }
}

export const pricingStatsCron = onSchedule(
  { schedule: '0 2 * * *', timeZone: 'Europe/Istanbul' }, // her gün 02:00
  async () => {
    for (const w of WINDOWS) {
      await computeForWindow(w);
    }
  },
);

export const pricingStatsManual = onRequest(async (req, res) => {
  const windowParam = req.query.windowDays ? Number(req.query.windowDays) : undefined;
  const windows = windowParam ? [windowParam] : WINDOWS;
  for (const w of windows) {
    await computeForWindow(w);
  }
  res.json({ ok: true, windows });
});

// Admin claims: set custom claims based on admin_whitelist (email -> roles)
export const syncAdminClaims = onRequest(async (req, res) => {
  // Optional: simple shared secret via header
  const secret = process.env.ADMIN_SYNC_SECRET;
  if (secret && req.headers['x-admin-sync-secret'] !== secret) {
    res.status(403).json({ error: 'forbidden' });
    return;
  }

  const snap = await db.collection('admin_whitelist').get();
  const results: { email: string; status: string; roles?: string[] }[] = [];

  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    const email = (data.email || '').toLowerCase();
    const roles = (data.roles as string[]) || [];
    if (!email || !roles.length) continue;

    // find user by email
    const userRecord = await admin.auth().getUserByEmail(email).catch(() => null);
    if (!userRecord) {
      results.push({ email, status: 'user_not_found' });
      continue;
    }
    const claims = userRecord.customClaims || {};
    const nextClaims = { ...claims, roles };
    await admin.auth().setCustomUserClaims(userRecord.uid, nextClaims);
    await db.collection('admin_claim_audit').add({
      email,
      uid: userRecord.uid,
      roles,
      updatedAt: admin.firestore.Timestamp.now(),
      actor: req.headers['x-admin-actor'] || 'api',
    });
    results.push({ email, status: 'updated', roles });
  }

  res.json({ ok: true, results });
});

// =====================================================
// PUSH NOTIFICATION FUNCTIONS
// =====================================================

// Helper: Get user's FCM token
async function getUserFcmToken(userId: string): Promise<string | null> {
  const userDoc = await db.collection('users').doc(userId).get();
  if (!userDoc.exists) return null;
  return userDoc.data()?.fcmToken || null;
}

// Helper: Send push notification
async function sendPushNotification(
  token: string,
  title: string,
  body: string,
  data?: Record<string, string>
): Promise<boolean> {
  try {
    await messaging.send({
      token,
      notification: { title, body },
      data: data || {},
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channelId: 'default',
        },
      },
      apns: {
        payload: {
          aps: { sound: 'default', badge: 1 },
        },
      },
    });
    return true;
  } catch (error: any) {
    console.error('FCM send error:', error);
    // Token geçersizse Firestore'dan sil
    if (error.code === 'messaging/invalid-registration-token' ||
      error.code === 'messaging/registration-token-not-registered') {
      console.log('Invalid token, will be cleaned up');
    }
    return false;
  }
}

// Callable: Send notification to specific user (admin panel'den kullanılabilir)
export const sendNotificationToUser = onCall(async (request) => {
  const { userId, title, body, data } = request.data;

  if (!userId || !title || !body) {
    throw new Error('Missing required fields: userId, title, body');
  }

  const token = await getUserFcmToken(userId);
  if (!token) {
    return { success: false, error: 'User has no FCM token' };
  }

  const success = await sendPushNotification(token, title, body, data);

  // Log notification
  await db.collection('notification_logs').add({
    userId,
    title,
    body,
    data,
    success,
    createdAt: admin.firestore.Timestamp.now(),
  });

  return { success };
});

// Callable: Send notification to a segment (Admin Panel)
export const sendNotificationToSegment = onCall(async (request) => {
  const { title, body, segment, deeplink } = request.data;
  // segment: { role: 'all' | 'customer' | 'provider', city?: string }

  if (!title || !body) {
    throw new Error('Missing required fields: title, body');
  }

  // 1. Build Query
  let query: FirebaseFirestore.Query = db.collection('users').where('status', '==', 'active');
  const role = segment?.role || 'all';
  if (role !== 'all') {
    query = query.where('userType', '==', role);
  }
  if (segment?.city) {
    query = query.where('city', '==', segment.city);
  }

  // 2. Fetch Users
  // Limit to 500 for safety in this version (can be improved with batches)
  const snap = await query.limit(500).get();

  if (snap.empty) {
    return { success: true, count: 0, message: 'No users found in segment' };
  }

  const tokens: string[] = [];
  snap.docs.forEach(doc => {
    const d = doc.data();
    if (d.fcmToken) tokens.push(d.fcmToken);
  });

  if (tokens.length === 0) {
    return { success: true, count: 0, message: 'Users found but no tokens available' };
  }

  // 3. Send Multicast (or loop if standard plan)
  // Basic loop for now to reuse helper
  const promises = tokens.map(token =>
    sendPushNotification(token, title, body, { type: 'marketing', deeplink: deeplink || '' })
  );

  const results = await Promise.all(promises);
  const successCount = results.filter(r => r === true).length;

  // 4. Log Action
  await db.collection('admin_action_logs').add({
    action: 'send_notification_segment',
    segment,
    title,
    successCount,
    totalTarget: tokens.length,
    createdAt: admin.firestore.Timestamp.now(),
    actor: request.auth?.uid || 'admin_api'
  });

  return { success: true, count: successCount, total: tokens.length };
});


// Trigger: New job created -> Notify matching providers
export const onJobCreated = onDocumentCreated('jobs/{jobId}', async (event) => {
  const job = event.data?.data();
  if (!job) return;

  const category = job.category;
  const city = job.city;

  // Find providers matching category and city
  let query: FirebaseFirestore.Query = db
    .collection('users')
    .where('userType', '==', 'provider')
    .where('status', '==', 'active');

  if (category) {
    query = query.where('categories', 'array-contains', category);
  }

  const providers = await query.limit(50).get();

  const notifications: Promise<any>[] = [];

  for (const provDoc of providers.docs) {
    const provider = provDoc.data();
    const token = provider.fcmToken;
    if (!token) continue;

    // City filter (if provider has city preference)
    if (provider.city && city && provider.city !== city) continue;

    notifications.push(
      sendPushNotification(
        token,
        'Yeni İş İlanı! 🔔',
        `${job.title || category} - ${city || 'Konum belirtilmedi'}`,
        { type: 'new_job', jobId: event.params.jobId }
      )
    );
  }

  await Promise.all(notifications);
  console.log(`Sent ${notifications.length} notifications for new job ${event.params.jobId}`);
});

// Trigger: New offer created -> Notify job owner
export const onOfferCreated = onDocumentCreated('offers/{offerId}', async (event) => {
  const offer = event.data?.data();
  if (!offer) return;

  const customerId = offer.customerId;
  if (!customerId) return;

  const token = await getUserFcmToken(customerId);
  if (!token) return;

  await sendPushNotification(
    token,
    'Yeni Teklif Aldınız! 💰',
    `${offer.providerName || 'Bir usta'} iş ilanınıza ₺${offer.price} teklif verdi.`,
    { type: 'new_offer', offerId: event.params.offerId, jobId: offer.jobId }
  );
});

// Trigger: Job status updated -> Notify relevant party
export const onJobStatusUpdated = onDocumentUpdated('jobs/{jobId}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  // Status değişmediyse çık
  if (before.status === after.status) return;

  const newStatus = after.status;
  const customerId = after.customerId;
  const providerId = after.providerId;

  // Müşteriye bildirim
  if (customerId && ['inProgress', 'completed'].includes(newStatus)) {
    const token = await getUserFcmToken(customerId);
    if (token) {
      const messages: Record<string, { title: string; body: string }> = {
        inProgress: { title: 'İş Başladı! 🚀', body: 'Ustanız işe başladı.' },
        completed: { title: 'İş Tamamlandı! ✅', body: 'İşiniz başarıyla tamamlandı.' },
      };
      const msg = messages[newStatus];
      if (msg) {
        await sendPushNotification(token, msg.title, msg.body, {
          type: 'job_status',
          jobId: event.params.jobId,
          status: newStatus,
        });
      }
    }
  }

  // Ustaya bildirim
  if (providerId && ['accepted', 'cancelled'].includes(newStatus)) {
    const token = await getUserFcmToken(providerId);
    if (token) {
      const messages: Record<string, { title: string; body: string }> = {
        accepted: { title: 'Teklifiniz Kabul Edildi! 🎉', body: 'Müşteri teklifinizi kabul etti.' },
        cancelled: { title: 'İş İptal Edildi ❌', body: 'Müşteri işi iptal etti.' },
      };
      const msg = messages[newStatus];
      if (msg) {
        await sendPushNotification(token, msg.title, msg.body, {
          type: 'job_status',
          jobId: event.params.jobId,
          status: newStatus,
        });
      }
    }
  }
});

// Trigger: New message -> Notify recipient
export const onMessageCreated = onDocumentCreated('messages/{messageId}', async (event) => {
  const message = event.data?.data();
  if (!message) return;

  const recipientId = message.receiverId || message.recipientId;
  if (!recipientId) return;

  const token = await getUserFcmToken(recipientId);
  if (!token) return;

  await sendPushNotification(
    token,
    'Yeni Mesaj 💬',
    message.text?.substring(0, 100) || 'Yeni bir mesajınız var',
    { type: 'new_message', chatId: message.chatId, messageId: event.params.messageId }
  );
});