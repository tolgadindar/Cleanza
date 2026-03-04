"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.onMessageCreated = exports.onJobStatusUpdated = exports.onOfferCreated = exports.onJobCreated = exports.sendNotificationToUser = exports.syncAdminClaims = exports.pricingStatsManual = exports.pricingStatsCron = exports.getPaytrToken = exports.approvePayment = exports.verifyPayment = exports.initializePayment = exports.createSubMerchant = void 0;
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-functions/v2/firestore");
const payment_functions_1 = require("./payment_functions");
Object.defineProperty(exports, "createSubMerchant", { enumerable: true, get: function () { return payment_functions_1.createSubMerchant; } });
Object.defineProperty(exports, "initializePayment", { enumerable: true, get: function () { return payment_functions_1.initializePayment; } });
Object.defineProperty(exports, "verifyPayment", { enumerable: true, get: function () { return payment_functions_1.verifyPayment; } });
Object.defineProperty(exports, "approvePayment", { enumerable: true, get: function () { return payment_functions_1.approvePayment; } });
Object.defineProperty(exports, "getPaytrToken", { enumerable: true, get: function () { return payment_functions_1.getPaytrToken; } });
admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();
const WINDOWS = [30, 90, 180, 365];
const MIN_SAMPLE = 10;
// Yardımcı: persentil
const percentile = (arr, p) => {
    if (!arr.length)
        return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = (p / 100) * (sorted.length - 1);
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi)
        return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
};
const median = (arr) => percentile(arr, 50);
async function computeForWindow(windowDays) {
    const cutoff = admin.firestore.Timestamp.fromDate(new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000));
    // jobs.price > 0, status completed
    const snap = await db
        .collection('jobs')
        .where('status', '==', 'completed')
        // .where('paymentStatus', 'in', ['odemeAlindi', 'isTamamlandi']) // istersen aç
        .where('createdAt', '>=', cutoff)
        .get();
    // category + city bucket
    const buckets = new Map();
    snap.docs.forEach((d) => {
        const data = d.data();
        const cat = data.category;
        if (!cat)
            return;
        const city = data.city || 'all';
        const price = Number(data.price);
        if (!price || price <= 0)
            return;
        const key = `${cat}__${city}`;
        const bucket = buckets.get(key) || { category: cat, city, prices: [] };
        bucket.prices.push(price);
        buckets.set(key, bucket);
    });
    const writes = [];
    for (const [, bucket] of buckets) {
        const { category, city, prices } = bucket;
        if (prices.length < MIN_SAMPLE)
            continue;
        // outlier trim (IQR)
        const p25 = percentile(prices, 25);
        const p75 = percentile(prices, 75);
        const trimmed = prices.filter((v) => v >= p25 && v <= p75);
        const arr = trimmed.length >= MIN_SAMPLE ? trimmed : prices;
        const stat = {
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
exports.pricingStatsCron = (0, scheduler_1.onSchedule)({ schedule: '0 2 * * *', timeZone: 'Europe/Istanbul' }, // her gün 02:00
async () => {
    for (const w of WINDOWS) {
        await computeForWindow(w);
    }
});
exports.pricingStatsManual = (0, https_1.onRequest)(async (req, res) => {
    const windowParam = req.query.windowDays ? Number(req.query.windowDays) : undefined;
    const windows = windowParam ? [windowParam] : WINDOWS;
    for (const w of windows) {
        await computeForWindow(w);
    }
    res.json({ ok: true, windows });
});
// Admin claims: set custom claims based on admin_whitelist (email -> roles)
exports.syncAdminClaims = (0, https_1.onRequest)(async (req, res) => {
    // Optional: simple shared secret via header
    const secret = process.env.ADMIN_SYNC_SECRET;
    if (secret && req.headers['x-admin-sync-secret'] !== secret) {
        res.status(403).json({ error: 'forbidden' });
        return;
    }
    const snap = await db.collection('admin_whitelist').get();
    const results = [];
    for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const email = (data.email || '').toLowerCase();
        const roles = data.roles || [];
        if (!email || !roles.length)
            continue;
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
async function getUserFcmToken(userId) {
    const userDoc = await db.collection('users').doc(userId).get();
    if (!userDoc.exists)
        return null;
    return userDoc.data()?.fcmToken || null;
}
// Helper: Send push notification
async function sendPushNotification(token, title, body, data) {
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
    }
    catch (error) {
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
exports.sendNotificationToUser = (0, https_1.onCall)(async (request) => {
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
// Trigger: New job created -> Notify matching providers
exports.onJobCreated = (0, firestore_1.onDocumentCreated)('jobs/{jobId}', async (event) => {
    const job = event.data?.data();
    if (!job)
        return;
    const category = job.category;
    const city = job.city;
    // Find providers matching category and city
    let query = db
        .collection('users')
        .where('userType', '==', 'provider')
        .where('status', '==', 'active');
    if (category) {
        query = query.where('categories', 'array-contains', category);
    }
    const providers = await query.limit(50).get();
    const notifications = [];
    for (const provDoc of providers.docs) {
        const provider = provDoc.data();
        const token = provider.fcmToken;
        if (!token)
            continue;
        // City filter (if provider has city preference)
        if (provider.city && city && provider.city !== city)
            continue;
        notifications.push(sendPushNotification(token, 'Yeni İş İlanı! 🔔', `${job.title || category} - ${city || 'Konum belirtilmedi'}`, { type: 'new_job', jobId: event.params.jobId }));
    }
    await Promise.all(notifications);
    console.log(`Sent ${notifications.length} notifications for new job ${event.params.jobId}`);
});
// Trigger: New offer created -> Notify job owner
exports.onOfferCreated = (0, firestore_1.onDocumentCreated)('offers/{offerId}', async (event) => {
    const offer = event.data?.data();
    if (!offer)
        return;
    const customerId = offer.customerId;
    if (!customerId)
        return;
    const token = await getUserFcmToken(customerId);
    if (!token)
        return;
    await sendPushNotification(token, 'Yeni Teklif Aldınız! 💰', `${offer.providerName || 'Bir usta'} iş ilanınıza ₺${offer.price} teklif verdi.`, { type: 'new_offer', offerId: event.params.offerId, jobId: offer.jobId });
});
// Trigger: Job status updated -> Notify relevant party
exports.onJobStatusUpdated = (0, firestore_1.onDocumentUpdated)('jobs/{jobId}', async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after)
        return;
    // Status değişmediyse çık
    if (before.status === after.status)
        return;
    const newStatus = after.status;
    const customerId = after.customerId;
    const providerId = after.providerId;
    // Müşteriye bildirim
    if (customerId && ['inProgress', 'completed'].includes(newStatus)) {
        const token = await getUserFcmToken(customerId);
        if (token) {
            const messages = {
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
            const messages = {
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
exports.onMessageCreated = (0, firestore_1.onDocumentCreated)('messages/{messageId}', async (event) => {
    const message = event.data?.data();
    if (!message)
        return;
    const recipientId = message.receiverId || message.recipientId;
    if (!recipientId)
        return;
    const token = await getUserFcmToken(recipientId);
    if (!token)
        return;
    await sendPushNotification(token, 'Yeni Mesaj 💬', message.text?.substring(0, 100) || 'Yeni bir mesajınız var', { type: 'new_message', chatId: message.chatId, messageId: event.params.messageId });
});
