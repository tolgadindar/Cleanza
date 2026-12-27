"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendProductOrderInfoEmail = sendProductOrderInfoEmail;
/**
 * Ödeme alınınca ön bilgiler ve satış koşulları alıcıya e-postayla gider.
 * Sandbox siparişinde ve e-postası olmayan alıcıda gönderilmez; sonuç
 * siparişin üstüne yazılır (kime ulaşmadığı görülsün).
 */
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const email_provider_1 = require("../notifications/email_provider");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const product_buyer_messages_1 = require("./product_buyer_messages");
const db = () => (0, admin_sdk_1.adminFirestore)();
const text = (value) => String(value ?? '').trim();
async function sendProductOrderInfoEmail(jobId, deps = {}) {
    const jobRef = db().collection('jobs').doc(jobId);
    const job = ((await jobRef.get()).data() ?? {});
    if (job.isTestData === true)
        return 'test';
    const sellerId = text(job.acceptedProviderId);
    const [userSnap, summarySnap, financeSnap] = await Promise.all([
        db().collection('users').doc(text(job.customerId)).get(),
        db().collection('productOrderPrivate').doc(jobId).collection('customer').doc('summary').get(),
        db().collection('providerFinancePrivate').doc(sellerId).get(),
    ]);
    const user = (userSnap.data() ?? {});
    const toEmail = text(user.email);
    let outcome = 'no_email';
    if (toEmail) {
        const order = (job.productOrder ?? {});
        const createdAt = order.createdAt;
        const items = Array.isArray(job.productItems) ? job.productItems : [];
        const { subject, body } = (0, product_buyer_messages_1.orderInfoEmail)({
            orderNo: jobId,
            customerName: text(job.customerName),
            orderedAtMs: createdAt?.toMillis?.() ?? Date.now(),
            lines: items.map((i) => ({ title: text(i.title) || 'Ürün', quantity: Math.max(1, Number(i.quantity ?? 1)) })),
            total: Number(summarySnap.data()?.customerTotal ?? 0),
            district: text(job.district),
            city: text(job.city),
            installWish: text(order.preferredDate),
            seller: (0, provider_finance_private_1.buyerFacingSeller)((financeSnap.data() ?? {})),
            sellerName: text(job.providerName) || 'Cleanza Satıcısı',
            installation: (summarySnap.data()?.installation ?? null),
        });
        outcome = (await (deps.sendEmail ?? email_provider_1.sendEmailNotification)({ toEmail, subject, body })).status;
    }
    await jobRef.set({ productOrder: { infoEmail: { status: outcome, at: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() } } }, { merge: true });
    if (outcome !== 'sent')
        console.warn('PRODUCT_ORDER_INFO_EMAIL_NOT_SENT', { jobId, outcome });
    return outcome;
}
