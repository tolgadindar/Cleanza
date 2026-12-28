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
exports.notifyJobCreated = notifyJobCreated;
exports.notifyOfferReceived = notifyOfferReceived;
exports.notifyOfferAccepted = notifyOfferAccepted;
exports.notifyJobStatusChanged = notifyJobStatusChanged;
exports.notifyMessageReceived = notifyMessageReceived;
exports.notifyProviderApplicationStatus = notifyProviderApplicationStatus;
exports.notifyPaymentStatus = notifyPaymentStatus;
exports.notifyFinanceProfileIncomplete = notifyFinanceProfileIncomplete;
exports.notifyStaffAlert = notifyStaffAlert;
exports.notifyPaymentReceived = notifyPaymentReceived;
exports.notifyLatePaymentRefund = notifyLatePaymentRefund;
exports.notifyProviderCompanyNudge = notifyProviderCompanyNudge;
const notification_engine_1 = require("./notification_engine");
const event_catalog_1 = require("./event_catalog");
const offer_received_copy_1 = require("./offer_received_copy");
const admin = __importStar(require("firebase-admin"));
const staff_alert_1 = require("./staff_alert");
/** Customer job-created notifications are suppressed (noise reduction). */
async function notifyJobCreated(params) {
    console.log('NOTIFY_JOB_CREATED_SUPPRESSED', params);
}
async function notifyOfferReceived(params) {
    const copy = (0, offer_received_copy_1.offerReceivedCopy)(params);
    return (0, notification_engine_1.createNotificationForUser)(params.customerId, 'offerReceived', {
        title: copy.title,
        body: copy.body,
        relatedJobId: params.jobId,
        relatedOfferId: params.offerId,
        actionRoute: event_catalog_1.EVENT_COPY.offerReceived.actionRoute,
    }, {
        notificationId: `${params.customerId}_offerReceived_${params.offerId}`,
        smsOverride: copy.smsBody,
    });
}
async function notifyOfferAccepted(params) {
    const copy = event_catalog_1.EVENT_COPY.offerAccepted;
    await (0, notification_engine_1.createNotificationForUser)(params.providerId, 'offerAccepted', {
        title: copy.title,
        body: copy.body,
        relatedJobId: params.jobId,
        relatedOfferId: params.offerId,
        actionRoute: copy.actionRoute,
    }, {
        // Sent when the customer accepts; the payment that follows must not send it again.
        notificationId: `${params.providerId}_offerAccepted_${params.offerId || params.jobId}`,
    });
}
async function notifyJobStatusChanged(params) {
    console.log('NOTIFY_JOB_STATUS_CHANGED_SUPPRESSED', params);
}
async function notifyMessageReceived(params) {
    const copy = event_catalog_1.EVENT_COPY.messageReceived;
    await (0, notification_engine_1.createNotificationForUser)(params.receiverId, 'messageReceived', {
        title: copy.title,
        body: copy.body,
        relatedChatId: params.chatId,
        actionRoute: copy.actionRoute,
    });
}
async function notifyProviderApplicationStatus(params) {
    const copy = event_catalog_1.EVENT_COPY.providerApplicationStatus;
    await (0, notification_engine_1.createNotificationForUser)(params.providerId, 'providerApplicationStatus', {
        title: copy.title,
        body: copy.body,
        actionRoute: copy.actionRoute,
    });
}
async function notifyPaymentStatus(params) {
    const copy = event_catalog_1.EVENT_COPY.paymentStatus;
    await (0, notification_engine_1.createNotificationForUser)(params.customerId, 'paymentStatus', {
        title: copy.title,
        body: copy.body,
        relatedJobId: params.jobId,
        relatedPaymentId: params.paymentId,
        actionRoute: copy.actionRoute,
    });
}
/**
 * At most one of these per provider per UTC day — a customer can retry a
 * blocked checkout several times in a row (observed: two attempts 11s
 * apart), and createNotificationForUser's notificationId dedup (it no-ops
 * if that doc already exists) turns that into a single notification instead
 * of spamming the usta once per failed attempt.
 */
async function notifyFinanceProfileIncomplete(params) {
    const copy = event_catalog_1.EVENT_COPY.financeProfileIncomplete;
    const day = new Date().toISOString().slice(0, 10);
    await (0, notification_engine_1.createNotificationForUser)(params.providerId, 'financeProfileIncomplete', {
        title: copy.title,
        body: copy.body,
        actionRoute: copy.actionRoute,
    }, { notificationId: `${params.providerId}_financeProfileIncomplete_${day}` });
}
/** Active CRM staff plus every admin/super_admin account (the owner may have no staff doc). */
async function paymentAlertStaffUids() {
    const uids = new Set(await (0, staff_alert_1.getNotifiableStaffUids)().catch(() => []));
    const admins = await admin
        .firestore()
        .collection('users')
        .where('role', 'in', ['admin', 'super_admin'])
        .limit(20)
        .get()
        .catch(() => null);
    admins?.docs.forEach((doc) => uids.add(doc.id));
    return [...uids];
}
/**
 * Operational alert for staff (in-app + push), sent at most once per
 * `dedupeKey` - the marker doc is created atomically, so a repeated scheduler
 * run never re-notifies for the same problem on the same day.
 * Returns false when the alert was already sent.
 */
async function notifyStaffAlert(params) {
    try {
        await admin
            .firestore()
            .collection('systemHealthAlerts')
            .doc(params.dedupeKey)
            .create({ title: params.title, body: params.body, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    }
    catch (error) {
        const code = error.code;
        if (code === 6 || code === 'already-exists')
            return false;
        throw error;
    }
    const staffUids = await paymentAlertStaffUids();
    await Promise.all(staffUids.map((uid) => (0, notification_engine_1.createNotificationForUser)(uid, 'paymentStatus', { title: params.title, body: params.body, actionRoute: '/crm/dashboard' }, { notificationId: `${params.dedupeKey}_${uid}`, channelAllowlist: ['inApp'] }).catch((error) => console.error('STAFF_ALERT_INAPP_FAILED', {
        uid,
        message: error instanceof Error ? error.message : String(error),
    }))));
    await (0, staff_alert_1.notifyStaffOfEvent)(params.title, params.body, { type: 'system_health' });
    return true;
}
/**
 * A customer payment has just been verified and held. Tells all three sides
 * (customer, usta, staff) once; every send is best-effort so a notification
 * problem can never undo or fail the already-verified payment. Notification ids
 * are per payment, so a callback replay cannot notify twice.
 */
async function notifyPaymentReceived(params) {
    const { paymentId, jobId, customerId, providerId, grossAmount, jobTitle } = params;
    const amountText = `${grossAmount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
    const title = jobTitle?.trim() || 'İş';
    const safe = async (label, work) => {
        try {
            await work();
        }
        catch (error) {
            console.error('PAYMENT_RECEIVED_NOTIFY_FAILED', {
                label,
                message: error instanceof Error ? error.message : String(error),
            });
        }
    };
    await safe('customer', () => (0, notification_engine_1.createNotificationForUser)(customerId, 'paymentStatus', {
        title: 'Ödemeniz alındı',
        body: `${title} için ${amountText} ödemeniz güvenle alındı. Ustanız işe başlayacak.`,
        relatedJobId: jobId,
        relatedPaymentId: paymentId,
        actionRoute: '/job_detail',
    }, { notificationId: `${paymentId}_paid_customer` }));
    await safe('provider', () => (0, notification_engine_1.createNotificationForUser)(providerId, 'paymentStatus', {
        title: 'Müşteri ödemeyi yaptı',
        body: `${title} için ödeme güvenle havuza alındı. İşe başlayabilirsiniz.`,
        relatedJobId: jobId,
        relatedPaymentId: paymentId,
        actionRoute: '/provider_job_detail',
    }, { notificationId: `${paymentId}_paid_provider` }));
    await safe('staff', async () => {
        const staffUids = await paymentAlertStaffUids();
        await Promise.all(staffUids.map((uid) => (0, notification_engine_1.createNotificationForUser)(uid, 'paymentStatus', {
            title: 'Yeni ödeme alındı',
            body: `${title} • ${amountText} • iş ${jobId}. Usta atamasını ve takibi CRM'den yapın.`,
            relatedJobId: jobId,
            relatedPaymentId: paymentId,
            actionRoute: '/crm/dashboard',
        }, { notificationId: `${paymentId}_paid_staff_${uid}`, channelAllowlist: ['inApp'] }).catch((error) => console.error('PAYMENT_RECEIVED_STAFF_INAPP_FAILED', {
            uid,
            message: error instanceof Error ? error.message : String(error),
        }))));
        await (0, staff_alert_1.notifyStaffOfEvent)('Yeni ödeme alındı', `${title} • ${amountText}`, { jobId, type: 'payment_received' });
    });
}
/**
 * iyzico confirmed a payment for a job the customer had already cancelled.
 * Staff always hear about it; when the automatic refund failed they must do it
 * by hand, so the text says so.
 */
async function notifyLatePaymentRefund(params) {
    const { paymentId, jobId, customerId, refunded } = params;
    await notifyStaffAlert({
        dedupeKey: `late_payment_${paymentId}_${refunded ? 'refunded' : 'failed'}`,
        title: refunded ? 'İptal edilen işe ödeme geldi, iade edildi' : 'ACİL: iptal edilen işin ödemesi iade edilemedi',
        body: refunded
            ? `İş ${jobId} iptal edilmişti; ödeme otomatik iade edildi. Yapmanız gereken bir şey yok.`
            : `İş ${jobId} iptal edilmişti ama ödeme geldi ve otomatik iade olmadı. iyzico panelinden iade edin (ödeme ${paymentId}).`,
    });
    if (!refunded || !customerId)
        return;
    await (0, notification_engine_1.createNotificationForUser)(customerId, 'paymentStatus', {
        title: 'Ödemeniz iade edildi',
        body: 'İptal ettiğiniz iş için alınan ödeme iade edildi. Tutarın kartınıza yansıma süresi bankanıza bağlıdır.',
        emailSubject: 'Cleanza Company | Ödemeniz iade edildi',
        relatedJobId: jobId,
        relatedPaymentId: paymentId,
        actionRoute: '/job_detail',
    }, { notificationId: `${paymentId}_late_refund_customer`, channelAllowlist: ['inApp', 'email'] });
}
/**
 * Gentle, in-app-only nudge for ustas paid through gider pusulası to consider
 * forming a company (so they invoice with their own KDV). Rate limited by the
 * notification id: one introduction ever, then at most one reminder a month,
 * and only right after a voucher was actually issued for them.
 */
async function notifyProviderCompanyNudge(params) {
    const copy = event_catalog_1.EVENT_COPY.providerBusinessTip;
    const month = new Date().toISOString().slice(0, 7);
    const body = params.kind === 'voucher'
        ? 'Bu işin için gider pusulası düzenlendi. Şahıs şirketi açıp fatura ' +
            'kesersen KDV hesabı sende kalır. Karar vermeden önce mali müşavirinle ' +
            'görüş; hazır olduğunda şirket bilgilerini Vergi Ayarları\'ndan ekleyebilirsin.'
        : copy.body;
    await (0, notification_engine_1.createNotificationForUser)(params.providerId, 'providerBusinessTip', { title: copy.title, body, actionRoute: copy.actionRoute }, {
        notificationId: params.kind === 'intro'
            ? `${params.providerId}_companyNudge_intro`
            : `${params.providerId}_companyNudge_${month}`,
        channelAllowlist: ['inApp'],
    });
}
