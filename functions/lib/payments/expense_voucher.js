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
exports.listPayoutDocuments = exports.listMyExpenseVouchers = exports.getExpenseVoucherPrintDocument = exports.advanceExpenseVoucher = exports.createExpenseVoucher = exports.VOUCHER_STATES = void 0;
exports.calculateVoucher = calculateVoucher;
exports.voucherId = voucherId;
exports.assertVoucherTransition = assertVoucherTransition;
exports.assertIssueDeadline = assertIssueDeadline;
exports.createExpenseVoucherHandler = createExpenseVoucherHandler;
exports.advanceExpenseVoucherHandler = advanceExpenseVoucherHandler;
exports.listMyExpenseVouchersHandler = listMyExpenseVouchersHandler;
exports.getExpenseVoucherPrintDocumentHandler = getExpenseVoucherPrintDocumentHandler;
exports.listPayoutDocumentsHandler = listPayoutDocumentsHandler;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const provider_finance_private_1 = require("./provider_finance_private");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const staff_permissions_1 = require("../admin/staff_permissions");
const legal_company_config_1 = require("../config/legal_company_config");
exports.VOUCHER_STATES = ['draft', 'accounting_review', 'approved', 'issued', 'delivered_for_signature', 'signed', 'payment_authorized', 'cancelled'];
const NEXT = { draft: ['accounting_review', 'cancelled'], accounting_review: ['approved', 'cancelled'], approved: ['issued', 'cancelled'], issued: ['delivered_for_signature', 'cancelled'], delivered_for_signature: ['signed', 'cancelled'], signed: ['payment_authorized', 'cancelled'], payment_authorized: [], cancelled: [] };
function calculateVoucher(grossMinor, components) {
    if (!Number.isInteger(grossMinor) || grossMinor <= 0)
        throw new https_1.HttpsError('invalid-argument', 'Brüt tutar geçersiz.');
    const normalized = components.map((c) => {
        if (!c.code || !Number.isInteger(c.rateBasisPoints) || c.rateBasisPoints < 0 || c.rateBasisPoints > 10000)
            throw new https_1.HttpsError('invalid-argument', 'Muhasebe vergi kuralı geçersiz.');
        return { ...c, amountMinor: Math.round(grossMinor * c.rateBasisPoints / 10000) };
    });
    const withheldMinor = normalized.reduce((sum, c) => sum + (c.amountMinor ?? 0), 0);
    if (withheldMinor > grossMinor)
        throw new https_1.HttpsError('invalid-argument', 'Kesintiler brüt tutarı aşamaz.');
    return { grossMinor, taxComponents: normalized, withheldMinor, netPayableMinor: grossMinor - withheldMinor };
}
function voucherId(providerId, jobId, paymentId) { return `${providerId}_${jobId}_${paymentId}`; }
function assertVoucherTransition(from, to) {
    if (!(NEXT[from] ?? []).includes(to))
        throw new https_1.HttpsError('failed-precondition', 'Gider pusulası durum geçişi geçersiz.');
}
function assertIssueDeadline(deadlineMillis, nowMillis = Date.now()) {
    if (!Number.isFinite(deadlineMillis) || deadlineMillis < nowMillis) {
        throw new https_1.HttpsError('failed-precondition', 'Yasal düzenleme son tarihi geçmiş.');
    }
}
async function accountingActor(uid) {
    const user = (await admin.firestore().collection('users').doc(uid).get()).data() ?? {};
    if (user.isAdmin !== true && !['admin', 'staff', 'super_admin', 'accounting'].includes(String(user.role ?? '')))
        throw new https_1.HttpsError('permission-denied', 'Muhasebe yetkisi gerekli.');
}
// VUK md. 234: gider pusulası, hizmetin/malın teslim tarihinden itibaren en
// geç 7 gün içinde düzenlenmek zorunda, aksi halde hiç düzenlenmemiş sayılır.
// Tek kaynak burada — ne istemci ne de başka bir handler bu süreyi ayrıca
// hesaplamaz.
const ISSUE_DEADLINE_DAYS = 7;
async function createExpenseVoucherHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await accountingActor(request.auth.uid);
    const providerId = String(request.data?.providerId ?? ''), jobId = String(request.data?.jobId ?? ''), paymentId = String(request.data?.paymentId ?? '');
    const description = String(request.data?.description ?? '').trim();
    const testRunId = String(request.data?.testRunId ?? '').trim();
    if (!providerId || !jobId || !paymentId || !description)
        throw new https_1.HttpsError('invalid-argument', 'Gider pusulası bağlamı eksik.');
    // Callable RPC sadece JSON taşır — istemci bir Firestore Timestamp
    // gönderemez. Bu yüzden istemciden düz milisaniye sayısı alınır; Timestamp
    // dönüşümü ve 7 günlük yasal son tarih hesabı burada, sunucuda yapılır
    // (önceki haliyle bu alan istemciden ne gelirse direkt yazılıyordu —
    // sayı/ISO string gelince Firestore'da Timestamp OLMUYOR ve
    // assertIssueDeadline'daki `.toMillis?.()` her zaman undefined dönüp
    // "issued" geçişini sonsuza dek engelliyordu; hiç uçtan uca denenmemiş).
    const serviceCompletionAtMs = Number(request.data?.serviceCompletionAtMs);
    if (!Number.isFinite(serviceCompletionAtMs) || serviceCompletionAtMs <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Hizmet tamamlanma tarihi geçersiz.');
    }
    const serviceCompletionAt = admin.firestore.Timestamp.fromMillis(serviceCompletionAtMs);
    const issueDeadline = admin.firestore.Timestamp.fromMillis(serviceCompletionAtMs + ISSUE_DEADLINE_DAYS * 24 * 60 * 60 * 1000);
    const financeRef = admin.firestore().collection('providerFinancePrivate').doc(providerId);
    const finance = (await financeRef.get()).data() ?? {};
    if (!(0, provider_finance_private_1.isApprovedFinanceProfile)(finance) || finance.legalStatus !== 'PERSONAL_NON_TAXPAYER')
        throw new https_1.HttpsError('failed-precondition', 'Muhasebe onaylı bireysel profil gerekli.');
    if (finance.isTestData === true && (!testRunId || finance.testRunId !== testRunId))
        throw new https_1.HttpsError('permission-denied', 'Test izolasyonu eşleşmedi.');
    const totals = calculateVoucher(Number(request.data?.grossMinor), (request.data?.taxComponents ?? []));
    const id = voucherId(providerId, jobId, paymentId), ref = admin.firestore().collection('expenseVouchersPrivate').doc(id);
    await admin.firestore().runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists)
            throw new https_1.HttpsError('already-exists', 'Bu iş ve ödeme için gider pusulası zaten var.');
        const sequenceRef = admin.firestore().collection('privateCounters').doc('expenseVoucher');
        const sequenceSnap = await tx.get(sequenceRef);
        const sequence = Number(sequenceSnap.data()?.value ?? 0) + 1;
        tx.set(sequenceRef, { value: sequence }, { merge: true });
        tx.create(ref, { voucherId: id, serial: `GP-${new Date().getUTCFullYear()}-${String(sequence).padStart(8, '0')}`, sequence, providerId, providerIdentityRef: financeRef.path, jobId, paymentId, serviceDescription: description, serviceCompletionAt, issueDeadline, ...totals, state: 'draft', isTestData: finance.isTestData === true, testRunId: finance.testRunId ?? null, createdAt: admin.firestore.FieldValue.serverTimestamp(), createdBy: request.auth.uid, auditHistory: [{ from: null, to: 'draft', actorId: request.auth.uid, at: admin.firestore.Timestamp.now() }] });
    });
    return { ok: true, voucherId: id, state: 'draft', issueDeadlineMs: issueDeadline.toMillis() };
}
async function advanceExpenseVoucherHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await accountingActor(request.auth.uid);
    const id = String(request.data?.voucherId ?? ''), next = String(request.data?.state ?? '');
    const ref = admin.firestore().collection('expenseVouchersPrivate').doc(id);
    let voucherProviderId = '';
    await admin.firestore().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Gider pusulası bulunamadı.');
        const data = snap.data() ?? {};
        const from = String(data.state ?? '');
        voucherProviderId = String(data.providerId ?? '').trim();
        assertVoucherTransition(from, next);
        const update = { state: next, updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: request.auth.uid, auditHistory: admin.firestore.FieldValue.arrayUnion({ from, to: next, actorId: request.auth.uid, at: admin.firestore.Timestamp.now() }) };
        if (next === 'issued') {
            assertIssueDeadline(Number(data.issueDeadline?.toMillis?.() ?? NaN));
            update.issuedAt = admin.firestore.FieldValue.serverTimestamp();
        }
        if (next === 'delivered_for_signature') {
            const evidence = String(request.data?.deliveryEvidenceRef ?? '').trim();
            if (!evidence)
                throw new https_1.HttpsError('invalid-argument', 'Teslim kanıtı zorunludur.');
            update.deliveryEvidenceRef = evidence;
            update.deliveredAt = admin.firestore.FieldValue.serverTimestamp();
        }
        if (next === 'signed') {
            const evidence = String(request.data?.signatureEvidenceRef ?? '').trim();
            if (!evidence)
                throw new https_1.HttpsError('invalid-argument', 'İmza kanıtı zorunludur.');
            update.signatureEvidenceRef = evidence;
            update.signedAt = admin.firestore.FieldValue.serverTimestamp();
        }
        if (next === 'payment_authorized')
            update.paymentAuthorizedAt = admin.firestore.FieldValue.serverTimestamp();
        tx.update(ref, update);
    });
    if (next === 'issued' && voucherProviderId) {
        await (0, notification_triggers_helpers_1.notifyProviderCompanyNudge)({ providerId: voucherProviderId, kind: 'voucher' }).catch((error) => console.error('COMPANY_NUDGE_FAILED', { voucherId: id, message: error instanceof Error ? error.message : String(error) }));
    }
    return { ok: true, voucherId: id, state: next };
}
/**
 * Lets a provider see their own gider pusulası (expense voucher) history —
 * previously there was no way for a provider to discover past vouchers
 * without already knowing the document id (they are created by accounting,
 * not the provider), so "where are my past invoices" had no answer.
 */
async function listMyExpenseVouchersHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const snapshot = await admin.firestore().collection('expenseVouchersPrivate')
        .where('providerId', '==', request.auth.uid)
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get();
    const vouchers = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
            voucherId: doc.id,
            serial: data.serial ?? null,
            jobId: data.jobId ?? null,
            serviceDescription: data.serviceDescription ?? null,
            state: data.state ?? 'draft',
            grossMinor: data.grossMinor ?? 0,
            withheldMinor: data.withheldMinor ?? 0,
            netPayableMinor: data.netPayableMinor ?? 0,
            issuedAt: data.issuedAt ?? null,
            createdAt: data.createdAt ?? null,
        };
    });
    return { ok: true, vouchers };
}
async function getExpenseVoucherPrintDocumentHandler(request) {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const id = String(request.data?.voucherId ?? '').trim();
    const snap = await admin.firestore().collection('expenseVouchersPrivate').doc(id).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Gider pusulası bulunamadı.');
    const data = snap.data() ?? {};
    const user = (await admin.firestore().collection('users').doc(request.auth.uid).get()).data() ?? {};
    const privileged = user.isAdmin === true || ['admin', 'staff', 'super_admin', 'accounting'].includes(String(user.role ?? ''));
    if (!privileged && data.providerId !== request.auth.uid)
        throw new https_1.HttpsError('permission-denied', 'Bu belge için yetkiniz yok.');
    if (!['issued', 'delivered_for_signature', 'signed', 'payment_authorized'].includes(String(data.state ?? '')))
        throw new https_1.HttpsError('failed-precondition', 'Belge henüz yazdırılamaz.');
    // Basılı gider pusulası VUK 234 gereği satıcının (ustanın) adı, TC kimlik
    // no ve adresini taşımak zorunda — bu alanlar providerFinancePrivate'ta,
    // önceki sürümde hiç dahil edilmemişti (belge özet verisi dönüyordu, ama
    // kimlik alanları yoktu, yazdırılabilir hale hiç gelmemişti).
    const financeSnap = data.providerId
        ? await admin.firestore().collection('providerFinancePrivate').doc(String(data.providerId)).get()
        : null;
    const finance = financeSnap?.exists ? financeSnap.data() ?? {} : {};
    const toMs = (v) => v?.toMillis?.() ?? null;
    return {
        ok: true,
        document: {
            serial: data.serial,
            jobId: data.jobId,
            serviceDescription: data.serviceDescription,
            serviceCompletionAtMs: toMs(data.serviceCompletionAt),
            issuedAtMs: toMs(data.issuedAt),
            grossMinor: data.grossMinor,
            taxComponents: data.taxComponents,
            withheldMinor: data.withheldMinor,
            netPayableMinor: data.netPayableMinor,
            state: data.state,
            provider: {
                name: `${finance.contactName ?? ''} ${finance.contactSurname ?? ''}`.trim() || null,
                identityNumber: finance.identityNumber ?? null,
                address: finance.verifiedAddress ?? null,
            },
            payer: {
                title: legal_company_config_1.LegalCompanyConfig.legalEntityTitle,
                taxOffice: legal_company_config_1.LegalCompanyConfig.taxOffice,
                taxNumber: legal_company_config_1.LegalCompanyConfig.taxNumber,
                address: legal_company_config_1.LegalCompanyConfig.registeredAddress,
            },
        },
    };
}
const ISSUED_VOUCHER_STATES = ['issued', 'delivered_for_signature', 'signed', 'payment_authorized'];
/**
 * Staff "Faturalar" view (2026-10-07): for every REAL job whose payout has
 * actually left the platform (`payments.state == 'provider_release_approved'`
 * — the real trigger for owing paperwork, now decoupled from the release
 * itself, see iyzico_release.ts), show whether the required document is
 * still outstanding. PERSONAL_NON_TAXPAYER providers need a gider pusulası
 * (tracked in expenseVouchersPrivate); company/taxpayer providers issue
 * their own fatura, which this app has no data model for, so those rows are
 * informational only (tracked:false) — accounting reconciles them outside
 * the app for now.
 */
async function listPayoutDocumentsHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'payments.read_masked');
    const db = admin.firestore();
    // Sıralama Firestore'da değil JS'de yapılıyor — where+orderBy farklı
    // alanlarda composite index ister (yoktu, her çağrıda INTERNAL hatasıyla
    // çöküyordu, 2026-10-07 canlıda tespit edildi); limit küçük olduğu için
    // in-memory sıralamanın maliyeti önemsiz.
    const snap = await db.collection('payments')
        .where('state', '==', 'provider_release_approved')
        .limit(150)
        .get();
    const paymentDocs = snap.docs
        .filter((d) => d.data().isTestData !== true)
        .sort((a, b) => {
        const am = a.data().releasedAt?.toMillis?.() ?? 0;
        const bm = b.data().releasedAt?.toMillis?.() ?? 0;
        return bm - am;
    });
    const jobIds = [...new Set(paymentDocs.map((d) => String(d.data().jobId ?? '')).filter(Boolean))];
    const providerIds = [...new Set(paymentDocs.map((d) => String(d.data().providerId ?? '')).filter(Boolean))];
    const [jobSnaps, financeSnaps, voucherSnaps] = await Promise.all([
        jobIds.length ? db.getAll(...jobIds.map((id) => db.collection('jobs').doc(id))) : Promise.resolve([]),
        providerIds.length ? db.getAll(...providerIds.map((id) => db.collection('providerFinancePrivate').doc(id))) : Promise.resolve([]),
        paymentDocs.length
            ? db.getAll(...paymentDocs.map((d) => db.collection('expenseVouchersPrivate').doc(voucherId(String(d.data().providerId ?? ''), String(d.data().jobId ?? ''), d.id))))
            : Promise.resolve([]),
    ]);
    const jobsById = new Map(jobSnaps.map((s) => [s.id, s.data() ?? {}]));
    const financeById = new Map(financeSnaps.map((s) => [s.id, s.data() ?? {}]));
    const items = paymentDocs.map((d, i) => {
        const payment = d.data();
        const jobId = String(payment.jobId ?? '');
        const providerId = String(payment.providerId ?? '');
        const job = jobsById.get(jobId) ?? {};
        const finance = financeById.get(providerId) ?? {};
        const isPersonal = String(finance.legalStatus ?? '') === 'PERSONAL_NON_TAXPAYER';
        const voucherSnap = voucherSnaps[i];
        const voucherData = voucherSnap && voucherSnap.exists ? voucherSnap.data() ?? {} : null;
        const voucherState = voucherData ? String(voucherData.state ?? 'draft') : null;
        const workflow = (job.workflow ?? {});
        const serviceCompletedAtMs = workflow.workCompletedAt?.toMillis?.() ??
            job.completedAt?.toMillis?.() ??
            payment.releasedAt?.toMillis?.() ??
            null;
        return {
            paymentId: d.id,
            jobId,
            jobTitle: String(job.title ?? job.serviceName ?? job.categoryLabel ?? ''),
            providerId,
            providerName: `${finance.contactName ?? ''} ${finance.contactSurname ?? ''}`.trim() || null,
            docType: isPersonal ? 'gider_pusulasi' : 'fatura',
            tracked: isPersonal,
            voucherId: isPersonal ? voucherId(providerId, jobId, d.id) : null,
            voucherState: isPersonal ? (voucherState ?? 'eksik') : null,
            issued: isPersonal && voucherState != null && ISSUED_VOUCHER_STATES.includes(voucherState),
            netPayableMinor: Number(payment.providerAmountMinor ?? 0),
            grossMinor: Number(payment.grossMinor ?? 0),
            releasedAtMs: payment.releasedAt?.toMillis?.() ?? null,
            serviceCompletedAtMs,
        };
    });
    return { ok: true, items };
}
exports.createExpenseVoucher = (0, https_1.onCall)({ enforceAppCheck: true }, createExpenseVoucherHandler);
exports.advanceExpenseVoucher = (0, https_1.onCall)({ enforceAppCheck: true }, advanceExpenseVoucherHandler);
exports.getExpenseVoucherPrintDocument = (0, https_1.onCall)({ enforceAppCheck: true }, getExpenseVoucherPrintDocumentHandler);
exports.listMyExpenseVouchers = (0, https_1.onCall)({ enforceAppCheck: true }, listMyExpenseVouchersHandler);
exports.listPayoutDocuments = (0, https_1.onCall)({ enforceAppCheck: true }, listPayoutDocumentsHandler);
