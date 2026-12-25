"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachProductInvoice = exports.getProductInvoiceInfo = exports.INSTALL_INVOICE_LINE = void 0;
exports.invoiceLines = invoiceLines;
exports.productInvoiceInfo = productInvoiceInfo;
exports.storeProductInvoice = storeProductInvoice;
/**
 * Product orders: the seller invoices the buyer from their own e-Archive
 * account. Cleanza shows them the details to type in, keeps the PDF on the
 * order and passes it to the buyer. The payout never waits for it.
 */
const crypto_1 = require("crypto");
const storage_1 = require("firebase-admin/storage");
const https_1 = require("firebase-functions/v2/https");
const email_provider_1 = require("../notifications/email_provider");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const customer_identity_private_1 = require("../payments/customer_identity_private");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const product_order_core_1 = require("./product_order_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_PDF_BYTES = 5 * 1024 * 1024;
exports.INSTALL_INVOICE_LINE = 'Montaj hizmeti';
function text(value) {
    return String(value ?? '').trim();
}
/**
 * The buyer paid one total. It is split over the products and the installation
 * in proportion to the seller's own prices, to the kuruş, so the lines always
 * add up to what was charged.
 */
function invoiceLines(items, customerTotal) {
    const parts = [];
    let install = 0;
    for (const item of items) {
        const quantity = Math.max(1, Number(item.quantity ?? 1));
        parts.push({ title: text(item.title) || 'Ürün', quantity, weight: Number(item.unitProductPrice ?? 0) * quantity });
        install += (Number(item.unitInstallFee ?? 0) + Number(item.unitExtraInstallFee ?? 0)) * quantity;
    }
    if (install > 0)
        parts.push({ title: exports.INSTALL_INVOICE_LINE, quantity: 1, weight: install });
    const weightSum = parts.reduce((sum, p) => sum + p.weight, 0);
    const totalKurus = Math.round(customerTotal * 100);
    if (!(weightSum > 0) || !(totalKurus > 0))
        return [];
    let left = totalKurus;
    return parts.map((p, i) => {
        const kurus = i === parts.length - 1 ? left : Math.round((totalKurus * p.weight) / weightSum);
        left -= kurus;
        return { title: p.title, quantity: p.quantity, amount: kurus / 100 };
    });
}
/** The caller's own completed product order; nothing is shown before that. */
async function loadSellerOrder(uid, jobId) {
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(jobId))
        throw new https_1.HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
    const job = ((await db().collection('jobs').doc(jobId).get()).data() ?? {});
    if (!(0, product_order_core_1.isProductInstallJob)(job) || text(job.acceptedProviderId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    }
    if ((0, product_order_core_1.productOrderStage)(job) !== 'completed') {
        throw new https_1.HttpsError('failed-precondition', 'Fatura bilgileri sipariş tamamlanınca açılır.');
    }
    return job;
}
async function productInvoiceInfo(uid, jobId) {
    const job = await loadSellerOrder(uid, jobId);
    const customerId = text(job.customerId);
    const orderRef = db().collection('productOrderPrivate').doc(jobId);
    const [userSnap, summarySnap, addressSnap] = await Promise.all([
        db().collection('users').doc(customerId).get(),
        orderRef.collection('customer').doc('summary').get(),
        db().collection('jobs').doc(jobId).collection('private').doc('customer').get(),
    ]);
    const customer = (userSnap.data() ?? {});
    const total = Number(summarySnap.data()?.customerTotal ?? 0);
    const order = (job.productOrder ?? {});
    const identityNumber = await (0, customer_identity_private_1.readCustomerIdentityNumber)(customerId, customer);
    return {
        ok: true,
        customerName: text(customer.fullName),
        // A product buyer is not asked for a T.C. kimlik numarası: the seller then
        // invoices an undeclared final consumer, and is told so in the same field.
        identityNumber: identityNumber || customer_identity_private_1.UNDECLARED_BUYER_INVOICE_TEXT,
        identityDeclared: identityNumber !== '',
        address: text(addressSnap.data()?.fullAddress) || text(customer.verifiedAddress),
        lines: invoiceLines(Array.isArray(job.productItems) ? job.productItems : [], total),
        total,
        uploaded: !!order.invoice,
    };
}
const saveToStorage = (path, bytes) => (0, storage_1.getStorage)()
    .bucket()
    .file(path)
    .save(bytes, {
    resumable: false,
    contentType: 'application/pdf',
    metadata: { metadata: { firebaseStorageDownloadTokens: (0, crypto_1.randomUUID)() } },
});
async function storeProductInvoice(uid, data, deps = {
    saveFile: saveToStorage,
    sendEmail: email_provider_1.sendEmailNotification,
}) {
    const jobId = text(data.jobId);
    const job = await loadSellerOrder(uid, jobId);
    const encoded = text(data.pdfBase64);
    if (encoded.length > Math.ceil(MAX_PDF_BYTES / 3) * 4) {
        throw new https_1.HttpsError('invalid-argument', 'Fatura dosyası 5 MB’tan büyük olamaz.');
    }
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') {
        throw new https_1.HttpsError('invalid-argument', 'Faturayı PDF dosyası olarak yükleyin.');
    }
    // Same folder as the installation photo: the buyer, the seller and staff can
    // read it under the existing Storage rule; only the server writes PDFs.
    const path = `productOrders/${jobId}/${uid}/fatura_${Date.now()}.pdf`;
    await deps.saveFile(path, bytes);
    const first = !(job.productOrder ?? {}).invoice;
    await db().collection('jobs').doc(jobId).set({ productOrder: { invoice: { path, uploadedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() } } }, { merge: true });
    const customerId = text(job.customerId);
    const title = text(job.title) || 'Ürün siparişi';
    if (customerId && first) {
        await (0, notification_engine_1.createNotificationForUser)(customerId, 'paymentStatus', {
            title: 'Faturanız hazır',
            body: `${title}: satıcınız faturayı yükledi.`,
            relatedJobId: jobId,
            actionRoute: '/my_product_orders',
        }, { notificationId: `${customerId}_product_invoice_${jobId}` }).catch(() => null);
    }
    // Buyers from the ad page have no app, so the PDF also goes by e-mail.
    const email = text((await db().collection('users').doc(customerId).get()).data()?.email);
    let emailed = false;
    if (email && job.isTestData !== true) {
        const result = await deps.sendEmail({
            toEmail: email,
            subject: 'Cleanza siparişinizin faturası',
            body: `Merhaba,\n\n${title} siparişinizin faturasını satıcınız yükledi. Fatura ektedir.\n\nCleanza`,
            attachments: [{ filename: 'fatura.pdf', content: bytes }],
        });
        emailed = result.status === 'sent';
    }
    return { ok: true, emailed };
}
exports.getProductInvoiceInfo = (0, https_1.onCall)({ enforceAppCheck: true }, (request) => productInvoiceInfo(request.auth?.uid, text(request.data?.jobId)));
exports.attachProductInvoice = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, (request) => storeProductInvoice(request.auth?.uid, (request.data ?? {})));
