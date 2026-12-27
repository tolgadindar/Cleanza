"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.declareProductWithdrawal = exports.TAKE_BACK_DAYS = exports.WITHDRAWAL_WINDOW_DAYS = void 0;
exports.checkWithdrawal = checkWithdrawal;
exports.recordProductWithdrawal = recordProductWithdrawal;
/**
 * "Cayma bildir" (ürün + montaj, Mesafeli Sözleşmeler Yönetmeliği). Montajdan
 * önce "Siparişi iptal et" tam iade yapar; bu kayıt montajdan sonrası içindir.
 *
 * Bildirim kaydedilir ve alıcıya hemen teyit edilir. Henüz satıcıya
 * aktarılmamış para bekletilir; aktarılmışsa satıcıdan geri alınır (satıcı
 * şartları). İade, ürün satıcıya dönünce ekip tarafından elle yapılır.
 */
const node_crypto_1 = require("node:crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const legal_company_config_1 = require("../config/legal_company_config");
const email_provider_1 = require("../notifications/email_provider");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const push_provider_1 = require("../notifications/push_provider");
const staff_alert_1 = require("../notifications/staff_alert");
const dispute_system_1 = require("./dispute_system");
const product_buyer_messages_1 = require("./product_buyer_messages");
const product_order_core_1 = require("./product_order_core");
const provider_quick_lead_1 = require("./provider_quick_lead");
const product_installation_1 = require("./product_installation");
const db = () => (0, admin_sdk_1.adminFirestore)();
const text = (value) => String(value ?? '').trim();
const millis = (value) => value?.toMillis?.() ?? 0;
/** Teslimden (montaj günü) sonra cayma süresi. */
exports.WITHDRAWAL_WINDOW_DAYS = 14;
/** Satıcının bildirimden sonra ürünü geri alma süresi. */
exports.TAKE_BACK_DAYS = 14;
function checkWithdrawal(input) {
    if (input.stage !== 'installed' && input.stage !== 'completed')
        return 'stage';
    if (!input.deliveredAtMs)
        return 'stage';
    return input.nowMs <= (0, product_order_core_1.endOfIstanbulDayAfter)(input.deliveredAtMs, exports.WITHDRAWAL_WINDOW_DAYS) ? 'ok' : 'expired';
}
/** Para hâlâ Cleanza'da bekliyorsa satıcıya gitmesin. */
async function holdUnreleasedPayment(jobId, job, uid, applyHold) {
    const paymentId = text(job.paymentIntentId);
    if (!paymentId)
        return 'none';
    const state = text((await db().collection('payments').doc(paymentId).get()).data()?.state);
    if (state === 'release_pending' || state === 'provider_release_approved')
        return 'released';
    if (state !== 'paid_held')
        return 'none';
    await applyHold({
        jobId,
        paymentId,
        providerId: text(job.acceptedProviderId),
        reason: 'finance_review',
        reasonText: 'Ürün siparişinde müşteri cayma bildirdi.',
        environment: job.isTestData === true ? 'sandbox' : 'live',
        testRunId: text(job.testRunId) || undefined,
        actorId: uid,
        correlationId: (0, node_crypto_1.randomUUID)(),
    });
    return 'held';
}
const PAYMENT_STATE_NOTE = {
    held: 'Satıcıya aktarım durduruldu (finans beklemesi).',
    released: 'Para satıcıya aktarılmış: aşağıdaki tutar satıcıdan geri alınacak.',
    none: 'Bekleyen iyzico aktarımı yok.',
    failed: 'DİKKAT: satıcıya aktarım durdurulamadı, elle kontrol edin.',
};
const SALE_NOTE = {
    included: 'Satış şekli: montaj dahil tek fiyat.',
    separate: 'Satış şekli: montaj ayrı hizmet, müşteri onayladı.',
    none: 'Satış şekli: montajsız, müşteri ürünü teslim aldı.',
};
async function recordProductWithdrawal(uid, jobId, deps = {}) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(jobId))
        throw new https_1.HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
    const nowMs = deps.nowMs ?? Date.now();
    const sendEmail = deps.sendEmail ?? email_provider_1.sendEmailNotification;
    const jobRef = db().collection('jobs').doc(jobId);
    const { job, noticeAtMs, idempotent } = await db().runTransaction(async (tx) => {
        const job = ((await tx.get(jobRef)).data() ?? {});
        if (!(0, product_order_core_1.isProductInstallJob)(job) || text(job.customerId) !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
        }
        const order = (job.productOrder ?? {});
        const existing = millis(order.withdrawal?.noticeAt);
        if (existing)
            return { job, noticeAtMs: existing, idempotent: true };
        if ((0, product_order_core_1.isCancelInProgress)(job, nowMs)) {
            throw new https_1.HttpsError('failed-precondition', 'Bu siparişte iptal ve iade işlemi sürüyor.');
        }
        const check = checkWithdrawal({
            stage: (0, product_order_core_1.productOrderStage)(job),
            deliveredAtMs: millis(order.installedAt) || millis(order.completedAt),
            nowMs,
        });
        if (check === 'stage') {
            throw new https_1.HttpsError('failed-precondition', 'Cayma bildirimi montajdan sonra yapılır. Montajdan önce "Siparişi iptal et" düğmesini kullanın.');
        }
        if (check === 'expired') {
            throw new https_1.HttpsError('failed-precondition', `Teslimden sonraki 14 günlük cayma süresi doldu. Bir sorun varsa ${legal_company_config_1.LegalCompanyConfig.legalEmail} adresine yazın.`);
        }
        tx.set(jobRef, {
            productOrder: { withdrawal: { noticeAt: firestore_1.Timestamp.fromMillis(nowMs), byUid: uid, channel: 'order_page' } },
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        return { job, noticeAtMs: nowMs, idempotent: false };
    });
    const takeBackByMs = (0, product_order_core_1.endOfIstanbulDayAfter)(noticeAtMs, exports.TAKE_BACK_DAYS);
    const receipt = { ok: true, orderNo: jobId, noticeAtMs, takeBackByMs, idempotent };
    if (idempotent)
        return { ...receipt, emailed: false };
    const title = text(job.title) || 'Ürün siparişi';
    const sellerId = text(job.acceptedProviderId);
    const isTestData = job.isTestData === true;
    const logFailure = (step) => (error) => console.error('PRODUCT_WITHDRAWAL_STEP_FAILED', { jobId, step, error: String(error) });
    const summary = await db().collection('productOrderPrivate').doc(jobId).collection('customer').doc('summary').get();
    const customerTotal = Number(summary.data()?.customerTotal ?? 0);
    const settlement = (0, product_installation_1.withdrawalSettlement)(job, customerTotal);
    const applyHold = deps.applyHold ?? dispute_system_1.applyProviderReleaseHoldInternal;
    const payment = await holdUnreleasedPayment(jobId, job, uid, applyHold).catch((error) => {
        logFailure('hold')(error);
        return 'failed';
    });
    let emailed = false;
    if (!isTestData) {
        const toEmail = text((await db().collection('users').doc(uid).get()).data()?.email);
        if (toEmail) {
            const mail = (0, product_buyer_messages_1.withdrawalReceiptEmail)({ orderNo: jobId, title, noticeAtMs, takeBackByMs, settlement });
            emailed = await sendEmail({ toEmail, ...mail })
                .then((r) => r.status === 'sent')
                .catch((error) => {
                logFailure('customer_email')(error);
                return false;
            });
        }
    }
    const seller = (0, product_buyer_messages_1.withdrawalSellerText)({ title, takeBackByMs, settlement });
    await Promise.all([
        (0, notification_engine_1.createNotificationForUser)(uid, 'paymentStatus', {
            title: 'Cayma bildiriminiz alındı',
            body: `${title}: bildiriminiz ${(0, product_buyer_messages_1.trDate)(noticeAtMs)} tarihinde alındı ve satıcıya iletildi.`,
            relatedJobId: jobId,
            actionRoute: '/my_product_orders',
        }, 
        // Teyit e-postası yukarıda ayrıca gider.
        { notificationId: `${jobId}_product_withdrawal_customer`, channelAllowlist: ['inApp'] }).catch(logFailure('customer_notification')),
        sellerId
            ? (0, notification_engine_1.createNotificationForUser)(sellerId, 'paymentStatus', { ...seller, relatedJobId: jobId, actionRoute: '/provider_product_orders' }, 
            // SMS yok: yeni bir SMS metni sahibin onayını ister.
            { notificationId: `${jobId}_product_withdrawal_seller`, channelAllowlist: ['inApp', 'email'] }).catch(logFailure('seller_notification'))
            : null,
        sellerId
            ? (0, push_provider_1.sendPushToUser)(sellerId, seller.title, seller.body, { jobId, type: 'product_order' }).catch(logFailure('seller_push'))
            : null,
        (0, staff_alert_1.notifyStaffOfEvent)('Ürün siparişinde cayma bildirimi', title, { type: 'product_order', jobId }).catch(logFailure('staff_push')),
        isTestData
            ? null
            : (0, provider_quick_lead_1.resolveLeadAlertRecipient)()
                .then((toEmail) => sendEmail({
                toEmail,
                subject: `Cleanza: Cayma bildirimi (${jobId})`,
                body: [
                    `${title} siparişinde müşteri cayma bildirdi.`,
                    `Sipariş no: ${jobId}`,
                    `Bildirim: ${(0, product_buyer_messages_1.trDate)(noticeAtMs)}. Satıcının ürünü geri alma sınırı: ${(0, product_buyer_messages_1.trDate)(takeBackByMs)}.`,
                    PAYMENT_STATE_NOTE[payment],
                    SALE_NOTE[settlement.mode],
                    `Müşteri vazgeçtiyse: müşteriye iade ${(0, product_buyer_messages_1.trMoney)(settlement.customerRefund)}, satıcıda kalan montaj ücreti ${(0, product_buyer_messages_1.trMoney)(settlement.installFeeKept)}, satıcının geri ödeyeceği ${(0, product_buyer_messages_1.trMoney)(settlement.sellerRepays)}.`,
                    settlement.mode === 'separate' && settlement.installFeeKept === 0
                        ? 'DİKKAT: montaj fotoğrafı yok, montaj ücreti satıcıda kalmaz.'
                        : '',
                    `Ürün ayıplı veya yanlışsa ya da montaj hatalıysa müşteriye ödemesinin tamamı (${(0, product_buyer_messages_1.trMoney)(customerTotal)}) iade edilir. İadeden önce montaj fotoğrafına ve müşterinin yazdıklarına bakın.`,
                    'Müşteri iadesi elle yapılır: ürün satıcıya teslim edildikten sonra en geç 14 gün içinde.',
                ].filter(Boolean).join('\n'),
            }))
                .catch(logFailure('staff_email')),
    ]);
    return { ...receipt, emailed };
}
exports.declareProductWithdrawal = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return recordProductWithdrawal(uid, text(request.data?.jobId));
});
