"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitProviderCapabilityRequest = exports.__regulatedWorkGateTestHelpers = void 0;
exports.assertRegulatedWorkEligible = assertRegulatedWorkEligible;
/**
 * Generalized, catalog-driven regulated-work eligibility gate.
 *
 * Usta belge sistemi (operatör onayı 2026-08-03). Unlike regulated_credentials.ts
 * (hand-coded, domain-specific logic for pest_control / periodic_maintenance,
 * each with its own rich verification schema), this reads the category→
 * credential matrix directly from services/service_catalog.ts
 * (requiredProviderDocuments / regulatedWorkIndicators) so that adding a new
 * regulated category or sub-work-type is a data change, not a new function.
 *
 * pest_control and periodic_maintenance are explicitly excluded here — they
 * already have their own, more precise gates wired in provider_offer_eligibility.ts;
 * double-gating them here would just produce a second, less accurate check.
 *
 * Detection limitation: the persisted job document does not retain the
 * original structured intake answers (only a curated field whitelist —
 * see create_customer_job_request.ts's INTAKE_FIELD_KEYS), so conditional
 * indicators (e.g. "topraklama", "dogalgaz") are matched against the job's
 * free-text description/title, not a structured flag. This is a best-effort
 * signal, not a guarantee — a customer who doesn't mention the risky detail
 * in their description won't trigger the gate. A structured intake question
 * per regulated category would be a more reliable follow-up.
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const service_catalog_1 = require("../services/service_catalog");
const text_normalize_1 = require("./text_normalize");
const regulated_credentials_1 = require("./regulated_credentials");
const product_order_core_1 = require("./product_order_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
/** Categories with their own dedicated, more precise eligibility gate. */
const DEDICATED_DOMAINS = new Set(['pest_control', 'periodic_maintenance']);
/**
 * Rollout control (operatör talebi 2026-08-03): the gate launches in
 * 'grandfather' mode by default (no Firestore doc needed) so the first
 * cohort of providers can bid on regulated work without a pre-approved
 * credential, avoiding a launch-day provider-supply cliff. An admin flips
 * system_settings/regulatedWorkGate.mode to 'strict' via
 * setRegulatedWorkGateMode (provider_capability_admin.ts) once enough
 * providers have real approved credentials on file. Read failures (e.g.
 * doc doesn't exist yet) fall back to 'grandfather', never to 'strict'.
 */
async function regulatedWorkGateMode() {
    try {
        const snap = await db().collection('system_settings').doc('regulatedWorkGate').get();
        return snap.data()?.mode === 'strict' ? 'strict' : 'grandfather';
    }
    catch {
        return 'grandfather';
    }
}
function jobText(job) {
    const parts = [job.description, job.title].map((v) => (0, text_normalize_1.normalizeTr)(v));
    return ` ${parts.join(' ')} `;
}
/**
 * True if any regulatedWorkIndicator keyword appears in the job's free
 * text. Checks the spaced form ("dogal_gaz" -> "dogal gaz", matching
 * "doğal gaz"), the underscored form as-is, and a joined no-space form on
 * both sides ("dogalgaz" == "dogal gaz" with spaces stripped) so either
 * common Turkish spelling (one word or two) matches regardless of which
 * form the indicator constant happens to use.
 */
function matchIndicator(job, indicators) {
    const text = jobText(job);
    const textJoined = text.replace(/\s+/g, '');
    for (const raw of indicators) {
        const spaced = (0, text_normalize_1.normalizeTr)(raw.replace(/_/g, ' '));
        if (spaced && text.includes(spaced))
            return raw;
        const underscored = (0, text_normalize_1.normalizeTr)(raw);
        if (underscored && text.includes(underscored))
            return raw;
        const joined = (0, text_normalize_1.normalizeTr)(raw).replace(/_/g, '');
        if (joined && textJoined.includes(joined))
            return raw;
    }
    return null;
}
async function checkCapabilityDoc(input) {
    const { providerId, capId, job, now } = input;
    const reasons = [];
    const capSnap = await db().collection('providerCapabilities').doc(capId).get();
    if (!capSnap.exists) {
        reasons.push('capability_missing');
        return reasons;
    }
    const cap = (capSnap.data() || {});
    const status = String(cap.status ?? '');
    if (status !== 'approved') {
        reasons.push(status === 'rejected' ? 'capability_rejected' : 'capability_pending');
    }
    const expiry = (0, regulated_credentials_1.toDate)(cap.expiryDate ?? cap.expiresAt);
    if (expiry && expiry.getTime() <= now) {
        reasons.push('capability_expired');
    }
    if (cap.isTestData === true && job.isTestData !== true) {
        reasons.push('test_credential_in_production');
    }
    const jobRun = String(job.testRunId ?? '').trim();
    const capRun = String(cap.testRunId ?? '').trim();
    if (job.isTestData === true && jobRun && capRun && jobRun !== capRun) {
        reasons.push('credential_test_run_mismatch');
    }
    const owner = String(cap.providerId ?? '').trim();
    if (owner && owner !== providerId) {
        reasons.push('credential_wrong_owner');
    }
    return reasons;
}
/** Finds the first subcategory (if any) that applies to this job — the
 * first one whose requiredProviderDocuments is non-empty AND whose
 * indicators either match the job text or are empty (whole-subcategory
 * regulated). Returns null if the category doesn't branch, or no branch
 * applies to this particular job. */
function matchingSubcategory(job, subcategories) {
    for (const sub of subcategories) {
        if (!sub.requiredProviderDocuments || sub.requiredProviderDocuments.length === 0)
            continue;
        const indicators = sub.regulatedWorkIndicators ?? [];
        if (indicators.length === 0) {
            return { subcategory: sub, matchedIndicator: null };
        }
        const matched = matchIndicator(job, indicators);
        if (matched)
            return { subcategory: sub, matchedIndicator: matched };
    }
    return null;
}
/**
 * Asserts that a provider is eligible to submit an offer on a job, based on
 * the category→credential matrix. No-op (resolves) when the category has no
 * requiredProviderDocuments, when the job's category can't be resolved, when
 * the category is one of the dedicated domains handled elsewhere, or while
 * the gate is in 'grandfather' rollout mode.
 */
async function assertRegulatedWorkEligible(input) {
    const providerId = input.providerId.trim();
    const job = input.job;
    const config = (0, service_catalog_1.resolveServiceConfig)({
        serviceId: job.serviceId,
        serviceName: job.serviceName,
        categoryId: job.categoryId,
        categoryName: job.categoryName ?? job.category,
    });
    if (!config || DEDICATED_DOMAINS.has(config.serviceId)) {
        return { ok: true, categoryId: config?.serviceId ?? null, matchedIndicator: null, reasons: [] };
    }
    const subcategories = config.regulatedSubcategories ?? [];
    let subcategoryId = null;
    let matchedIndicator = null;
    if (subcategories.length > 0) {
        const match = matchingSubcategory(job, subcategories);
        if (!match) {
            return { ok: true, categoryId: config.serviceId, matchedIndicator: null, reasons: [] };
        }
        subcategoryId = match.subcategory.id;
        matchedIndicator = match.matchedIndicator;
    }
    else {
        const indicators = config.regulatedWorkIndicators ?? [];
        if (config.requiredProviderDocuments.length === 0) {
            return { ok: true, categoryId: config.serviceId, matchedIndicator: null, reasons: [] };
        }
        if (indicators.length > 0) {
            matchedIndicator = matchIndicator(job, indicators);
            if (!matchedIndicator) {
                // Basic work within this category — no credential required.
                return { ok: true, categoryId: config.serviceId, matchedIndicator: null, reasons: [] };
            }
        }
        // indicators.length === 0 means the whole category is regulated (no
        // conditional escape hatch), matchedIndicator stays null in that case.
    }
    if (await regulatedWorkGateMode() === 'grandfather') {
        return { ok: true, categoryId: config.serviceId, subcategoryId, matchedIndicator, reasons: [] };
    }
    const now = input.nowMs ?? Date.now();
    const capId = subcategoryId
        ? `${providerId}_${config.serviceId}_${subcategoryId}`
        : `${providerId}_${config.serviceId}`;
    const reasons = await checkCapabilityDoc({ providerId, capId, job, now });
    if (reasons.length > 0) {
        throw new https_1.HttpsError('failed-precondition', messageForReasons(reasons), {
            code: 'REGULATED_CREDENTIAL_DENIED',
            domain: config.serviceId,
            subcategoryId,
            matchedIndicator,
            reasons,
        });
    }
    return { ok: true, categoryId: config.serviceId, subcategoryId, matchedIndicator, reasons: [] };
}
function messageForReasons(reasons) {
    if (reasons.includes('capability_missing')) {
        return 'Bu iş türü için gerekli mesleki yeterlilik belgeniz sistemde onaylı değil. Belgenizi Hesabım bölümünden gönderip admin onayını bekleyin.';
    }
    if (reasons.includes('capability_pending')) {
        return 'Bu iş türü için gönderdiğiniz belge hâlâ inceleniyor. Onaylandıktan sonra teklif verebilirsiniz.';
    }
    if (reasons.includes('capability_rejected')) {
        return 'Bu iş türü için gönderdiğiniz belge reddedildi. Lütfen güncel belgenizi tekrar gönderin.';
    }
    if (reasons.includes('capability_expired')) {
        return 'Bu iş türü için yetki belgenizin süresi dolmuş.';
    }
    if (reasons.includes('test_credential_in_production')) {
        return 'Test yetki belgesi üretim işlemlerinde kullanılamaz.';
    }
    if (reasons.includes('credential_wrong_owner')) {
        return 'Bu işlem için yetkiniz bulunmuyor.';
    }
    return 'Bu hizmet için gerekli yetki belgesi doğrulanamadı.';
}
/**
 * Provider self-declares that they hold the required document(s) for a
 * regulated category. This ONLY ever creates a 'pending' record — the
 * client can never set status to 'approved' (that requires the admin
 * callable setProviderCapabilityStatus, see provider_capability_admin.ts).
 * No-op success if the category isn't actually regulated, so the client
 * doesn't need to duplicate the matrix logic to know when to call this.
 */
exports.__regulatedWorkGateTestHelpers = {
    matchIndicator,
    jobText,
    matchingSubcategory,
    DEDICATED_DOMAINS,
};
exports.submitProviderCapabilityRequest = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const categoryId = String(request.data?.categoryId ?? '').trim();
    if (!categoryId)
        throw new https_1.HttpsError('invalid-argument', 'categoryId gerekli.');
    const subcategoryIdInput = String(request.data?.subcategoryId ?? '').trim();
    // Ürün + montaj satıcısı: katalogda kategori değil, belge istemeyen bir
    // yetki. Açık pazaryeri (sahip kararı 2026-12-08): onaylı ustanın
    // başvurusu anında onaylanır (eski istemcilerdeki "Satıcı olarak başvur"
    // düğmesi tek dokunuşla Ürünlerim'i açar); onaysız ustanınki 'pending'
    // kalır; ekibin verdiği engel (reddet/askıya al) başvuruyla kalkmaz.
    if (categoryId === 'product_seller') {
        const userSnap = await db().collection('users').doc(uid).get();
        const user = (userSnap.data() ?? {});
        if (!(0, product_order_core_1.isProviderUserDoc)(user)) {
            throw new https_1.HttpsError('permission-denied', 'Ürün satıcılığı başvurusu yalnız usta hesaplarına açıktır.');
        }
        const capRef = db().collection('providerCapabilities').doc(`${uid}_product_seller`);
        const current = await capRef.get();
        const currentStatus = current.exists ? String(current.data()?.status ?? '') : null;
        if (currentStatus === 'approved') {
            return { ok: true, requiresReview: false, alreadyApproved: true };
        }
        const verdict = (0, product_order_core_1.productSellerAllowed)(user, currentStatus);
        if (!verdict.ok && verdict.reason === 'blocked') {
            throw new https_1.HttpsError('failed-precondition', 'Ürün satışınız Cleanza tarafından durduruldu. Destek ile iletişime geçin.');
        }
        if (currentStatus === 'pending' && !verdict.ok) {
            return { ok: true, requiresReview: true, alreadyApproved: false };
        }
        // Test işareti istemciden değil sunucudaki kullanıcı belgesinden gelir
        // (product_catalog.ts ile aynı kaynak) — sahte isTestData ile gerçek
        // bir usta test kuyruğuna, test ustası gerçek kuyruğa geçemez.
        const isTest = user.isTestAccount === true;
        const serverRunId = String(user.activeSuperTestRunId ?? user.testRunId ?? '').trim();
        await capRef.set({
            providerId: uid,
            categoryId: 'product_seller',
            subcategoryId: null,
            subcategoryLabel: 'Ürün + montaj satıcısı',
            requiredDocuments: [],
            status: verdict.ok ? 'approved' : 'pending',
            submittedAt: new Date(),
            ...(verdict.ok ? { approvedAt: new Date(), approvedBy: 'open_marketplace_auto' } : {}),
            isTestData: isTest,
            testRunId: isTest ? serverRunId || `legal_gate_${uid}` : null,
        }, { merge: true });
        return { ok: true, requiresReview: !verdict.ok, alreadyApproved: false };
    }
    const config = (0, service_catalog_1.resolveServiceConfig)({ serviceId: categoryId, categoryId });
    if (!config || DEDICATED_DOMAINS.has(config.serviceId)) {
        // pest_control / periodic_maintenance have their own dedicated
        // verification flows (pestControlVerifications / providerCapabilities
        // with domain-specific fields) — don't create a generic record that
        // the dedicated gate wouldn't even read.
        return { ok: true, requiresReview: false };
    }
    let requiredDocuments = config.requiredProviderDocuments;
    let subcategoryId = null;
    let subcategoryLabel = null;
    const subcategories = config.regulatedSubcategories ?? [];
    if (subcategories.length > 0) {
        const sub = subcategories.find((s) => s.id === subcategoryIdInput);
        if (!sub) {
            // Category branches but the provider didn't select a valid
            // sub-specialty — nothing concrete to put up for review yet.
            return { ok: true, requiresReview: false };
        }
        requiredDocuments = sub.requiredProviderDocuments;
        subcategoryId = sub.id;
        subcategoryLabel = sub.label;
    }
    if (requiredDocuments.length === 0) {
        return { ok: true, requiresReview: false };
    }
    const isTestAccount = request.data?.isTestData === true;
    const testRunId = String(request.data?.testRunId ?? '').trim();
    const capId = subcategoryId
        ? `${uid}_${config.serviceId}_${subcategoryId}`
        : `${uid}_${config.serviceId}`;
    const ref = db().collection('providerCapabilities').doc(capId);
    const existing = await ref.get();
    if (existing.exists && String(existing.data()?.status ?? '') === 'approved') {
        // Already approved — resubmitting is a no-op, don't downgrade to pending.
        return { ok: true, requiresReview: false, alreadyApproved: true };
    }
    await ref.set({
        providerId: uid,
        categoryId: config.serviceId,
        subcategoryId,
        subcategoryLabel,
        requiredDocuments,
        status: 'pending',
        submittedAt: new Date(),
        isTestData: isTestAccount,
        testRunId: isTestAccount ? testRunId || null : null,
    }, { merge: true });
    return { ok: true, requiresReview: true };
});
