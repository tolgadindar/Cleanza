"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.institutionJobReminders = exports.institutionJobs = exports.files = void 0;
exports.sniffFile = sniffFile;
exports.payoutBlocker = payoutBlocker;
exports.institutionJobsHandler = institutionJobsHandler;
exports.runInstitutionJobReminders = runInstitutionJobReminders;
/**
 * Institution jobs: staff callable, documents and daily reminders. Rules and
 * amounts live in `institution_jobs_core.ts`.
 *
 * `institutionJobs` and its Storage folder have no client rule: everything goes
 * through this callable (`accounting.review`). It records money, never moves it.
 */
const crypto_1 = require("crypto");
const storage_1 = require("firebase-admin/storage");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const staff_permissions_1 = require("../admin/staff_permissions");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const institution_jobs_core_1 = require("./institution_jobs_core");
const provider_match_helpers_1 = require("./provider_match_helpers");
const db = () => (0, admin_sdk_1.adminFirestore)();
const COLLECTION = 'institutionJobs';
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const LINK_MS = 10 * 60 * 1000;
const LIST_LIMIT = 200;
function text(value) {
    return String(value ?? '').trim();
}
/** File type from its first bytes; the browser's claim is not used. */
function sniffFile(bytes) {
    if (bytes.subarray(0, 5).toString('latin1') === '%PDF-')
        return { contentType: 'application/pdf', extension: 'pdf' };
    if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
        return { contentType: 'image/jpeg', extension: 'jpg' };
    if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])))
        return { contentType: 'image/png', extension: 'png' };
    return null;
}
exports.files = {
    save: (path, bytes, contentType) => (0, storage_1.getStorage)().bucket().file(path).save(bytes, { resumable: false, contentType }),
    link: async (path) => {
        const [url] = await (0, storage_1.getStorage)().bucket().file(path).getSignedUrl({
            version: 'v4',
            action: 'read',
            expires: Date.now() + LINK_MS,
        });
        return url;
    },
};
async function loadProvider(providerId) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId))
        throw new https_1.HttpsError('invalid-argument', 'Ustayı seçin.');
    const [user, finance] = await Promise.all([
        db().collection('users').doc(providerId).get(),
        db().collection('providerFinancePrivate').doc(providerId).get(),
    ]);
    return { user: (user.data() ?? {}), finance: (finance.data() ?? {}) };
}
/** Why this usta cannot be paid on an institution job; empty when nothing is missing. */
function payoutBlocker(finance) {
    if (!(0, provider_finance_private_1.canInvoiceBuyer)(finance))
        return 'Ustanın vergi bilgileri fatura için onaylı değil.';
    if (!(0, provider_finance_private_1.isValidTurkishIban)(finance.iban))
        return 'Ustanın kayıtlı IBAN’ı geçerli değil.';
    return '';
}
function ustaTitle(finance) {
    return text(finance.legalStatus === 'PRIVATE_COMPANY' ? finance.registeredTitle : finance.legalCompanyTitle);
}
const isApproved = (id, user) => (0, provider_match_helpers_1.isApprovedProviderDoc)({ uid: id, ...user });
function jobRef(jobId) {
    const id = text(jobId);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id))
        throw new https_1.HttpsError('invalid-argument', 'İş seçin.');
    return db().collection(COLLECTION).doc(id);
}
function audit(tx, actorUid, action, jobId, reason) {
    tx.set(db().collection('adminAuditEvents').doc(), {
        actorUid,
        action,
        targetType: 'institutionJob',
        targetId: jobId,
        reason,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
}
async function listJobs(includeTest) {
    const snap = await db().collection(COLLECTION).orderBy('createdAt', 'desc').limit(LIST_LIMIT).get();
    const docs = snap.docs.filter((d) => (d.data().isTestData === true) === includeTest);
    const providers = new Map();
    await Promise.all([...new Set(docs.map((d) => text(d.data().providerId)))].map(async (id) => providers.set(id, await loadProvider(id))));
    return {
        ok: true,
        jobs: docs.map((d) => {
            const { createdAt, updatedAt, documents, createdByUid, ...job } = d.data();
            const { user, finance } = providers.get(text(job.providerId));
            const blocker = payoutBlocker(finance);
            return {
                ...job,
                id: d.id,
                documents: Object.keys((documents ?? {})),
                providerName: text(user.fullName) || 'Usta',
                payoutBlocker: blocker,
                // The full IBAN only at the step that needs it.
                payoutAccount: job.stage === 'payout' && !blocker ? { iban: (0, provider_finance_private_1.normalizeIban)(finance.iban), title: ustaTitle(finance) } : null,
            };
        }),
    };
}
async function listProviders(includeTest) {
    const snap = await db().collection('users').where('providerStatus', '==', 'approved').limit(1000).get();
    const providers = snap.docs
        .map((d) => ({ id: d.id, user: d.data() }))
        .filter(({ id, user }) => isApproved(id, user) && (user.isTestAccount === true) === includeTest)
        .map(({ id, user }) => ({ id, name: text(user.fullName) || 'Usta' }))
        .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    return { ok: true, providers };
}
async function createJob(uid, data) {
    const job = (0, institution_jobs_core_1.newInstitutionJob)(data);
    const { user } = await loadProvider(text(job.providerId));
    if (!isApproved(text(job.providerId), user))
        throw new https_1.HttpsError('failed-precondition', 'Yalnız onaylı usta seçilebilir.');
    // The id comes from the form, so a repeated tap cannot open a second job.
    const ref = jobRef(data.requestId);
    await db().runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists)
            return;
        const at = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        tx.set(ref, { ...job, isTestData: user.isTestAccount === true, createdByUid: uid, createdAt: at, updatedAt: at });
        audit(tx, uid, 'institution_job_created', ref.id, `${text(job.institutionName)}: ${text(job.title)}`);
    });
    return { ok: true, id: ref.id };
}
/** Runs one change on the job as it is now; `stage` is what the screen showed. */
async function change(uid, data, action, build) {
    const ref = jobRef(data.id);
    return db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
        const before = snap.data();
        if (before.stage !== data.stage) {
            throw new https_1.HttpsError('failed-precondition', 'Bu iş az önce değişti. Listeyi yenileyin.');
        }
        const { patch, reason } = await build(before);
        tx.update(ref, { ...patch, updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() });
        audit(tx, uid, action, ref.id, reason);
        return { id: ref.id, before, patch };
    });
}
/** Best effort: a failed notice never undoes the recorded step. */
async function notifyUsta(jobId, job, stage) {
    const copy = stage === 'payout'
        ? { title: 'Kurumun ödemesi geldi', body: `${text(job.title)}: ödemeniz en geç ertesi iş günü IBAN’ınıza gönderilir.` }
        : stage === 'paid'
            ? { title: 'Ödemeniz gönderildi', body: `${text(job.title)}: ödemeniz IBAN’ınıza gönderildi.` }
            : null;
    if (!copy)
        return;
    const providerId = text(job.providerId);
    await (0, notification_engine_1.createNotificationForUser)(providerId, 'providerApplicationStatus', copy, {
        notificationId: `${providerId}_institution_${text(stage)}_${jobId}`,
        channelAllowlist: ['inApp', 'email'],
    }).catch((error) => console.error('INSTITUTION_JOB_NOTICE_FAILED', { jobId, error }));
}
async function complete(uid, data, nowMs) {
    const { id, before, patch } = await change(uid, data, 'institution_job_step', async (job) => {
        if (job.stage === 'payout') {
            const blocker = payoutBlocker((await loadProvider(text(job.providerId))).finance);
            if (blocker)
                throw new https_1.HttpsError('failed-precondition', blocker);
        }
        const next = (0, institution_jobs_core_1.completeStage)(job, data, (0, institution_jobs_core_1.istanbulDay)(nowMs));
        return { patch: next, reason: `${text(job.stage)} -> ${text(next.stage)}` };
    });
    await notifyUsta(id, before, patch.stage);
    return { ok: true, stage: patch.stage };
}
async function undo(uid, data) {
    const reason = text(data.reason).slice(0, 300);
    if (!reason)
        throw new https_1.HttpsError('invalid-argument', 'Geri alma nedenini yazın.');
    const { patch } = await change(uid, data, 'institution_job_undo', (job) => ({
        patch: { stage: (0, institution_jobs_core_1.previousStage)(text(job.stage)) },
        reason,
    }));
    return { ok: true, stage: patch.stage };
}
async function close(uid, data) {
    const result = text(data.result);
    const reason = text(data.reason).slice(0, 300);
    if (!institution_jobs_core_1.INSTITUTION_CLOSED.includes(result))
        throw new https_1.HttpsError('invalid-argument', 'Sonucu seçin.');
    if (!reason)
        throw new https_1.HttpsError('invalid-argument', 'Nedenini yazın.');
    await change(uid, data, 'institution_job_closed', (job) => {
        // Once the institution's money is here, the usta must be paid first.
        if (['payout', 'paid', ...institution_jobs_core_1.INSTITUTION_CLOSED].includes(text(job.stage))) {
            throw new https_1.HttpsError('failed-precondition', 'Bu aşamada iş kapatılamaz.');
        }
        return { patch: { stage: result, closeReason: reason }, reason };
    });
    return { ok: true, stage: result };
}
async function setTaxClearance(uid, data, nowMs) {
    const date = text(data.taxClearanceDate);
    if (!/^20\d\d-\d\d-\d\d$/.test(date) || date > (0, institution_jobs_core_1.istanbulDay)(nowMs)) {
        throw new https_1.HttpsError('invalid-argument', 'Yazının tarihini seçin.');
    }
    await change(uid, data, 'institution_job_tax_clearance', () => ({ patch: { taxClearanceDate: date }, reason: date }));
    return { ok: true };
}
async function upload(uid, data) {
    const kind = text(data.kind);
    if (!institution_jobs_core_1.DOCUMENT_KINDS.includes(kind))
        throw new https_1.HttpsError('invalid-argument', 'Belge türü geçersiz.');
    const encoded = text(data.fileBase64);
    const bytes = encoded.length > Math.ceil(MAX_FILE_BYTES / 3) * 4 ? null : Buffer.from(encoded, 'base64');
    if (!bytes || bytes.length > MAX_FILE_BYTES)
        throw new https_1.HttpsError('invalid-argument', 'Dosya 5 MB’tan büyük olamaz.');
    const type = sniffFile(bytes);
    if (!type)
        throw new https_1.HttpsError('invalid-argument', 'PDF, JPG ya da PNG dosyası yükleyin.');
    const assertAllowed = (job) => {
        if (job.stage !== data.stage || !(0, institution_jobs_core_1.documentAllowed)(text(job.stage), kind)) {
            throw new https_1.HttpsError('failed-precondition', 'Bu belge şu anki aşamada yüklenemez. Listeyi yenileyin.');
        }
    };
    const ref = jobRef(data.id);
    assertAllowed(((await ref.get()).data() ?? {}));
    const path = `${COLLECTION}/${ref.id}/${kind}_${(0, crypto_1.randomUUID)()}.${type.extension}`;
    await exports.files.save(path, bytes, type.contentType);
    await change(uid, data, 'institution_job_document', (job) => {
        assertAllowed(job);
        return { patch: { documents: { ...(job.documents ?? {}), [kind]: path } }, reason: kind };
    });
    return { ok: true };
}
/** The bid form's totals before saving, so the sums exist only on the server. */
async function previewBid(data) {
    const job = ((await jobRef(data.id).get()).data() ?? {});
    if (job.stage !== 'bid')
        throw new https_1.HttpsError('failed-precondition', 'Bu iş teklif aşamasında değil.');
    return { ok: true, amounts: (0, institution_jobs_core_1.institutionAmounts)((0, institution_jobs_core_1.bidInput)(job, data)) };
}
async function documentLink(data) {
    const job = ((await jobRef(data.id).get()).data() ?? {});
    const path = text((job.documents ?? {})[text(data.kind)]);
    if (!path)
        throw new https_1.HttpsError('not-found', 'Belge bulunamadı.');
    return { ok: true, url: await exports.files.link(path) };
}
async function institutionJobsHandler(request, nowMs = Date.now()) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'accounting.review');
    const data = (request.data ?? {});
    try {
        switch (data.action) {
            case 'list': return await listJobs(data.includeTest === true);
            case 'providers': return await listProviders(data.includeTest === true);
            case 'create': return await createJob(ctx.uid, data);
            case 'preview': return await previewBid(data);
            case 'complete': return await complete(ctx.uid, data, nowMs);
            case 'undo': return await undo(ctx.uid, data);
            case 'close': return await close(ctx.uid, data);
            case 'taxClearance': return await setTaxClearance(ctx.uid, data, nowMs);
            case 'upload': return await upload(ctx.uid, data);
            case 'document': return await documentLink(data);
            default: throw new https_1.HttpsError('invalid-argument', 'İşlem geçersiz.');
        }
    }
    catch (error) {
        if (error instanceof institution_jobs_core_1.InstitutionJobError)
            throw new https_1.HttpsError('failed-precondition', error.message);
        throw error;
    }
}
exports.institutionJobs = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, (request) => institutionJobsHandler(request));
async function runInstitutionJobReminders(nowMs, alert = notification_triggers_helpers_1.notifyStaffAlert) {
    const today = (0, institution_jobs_core_1.istanbulDay)(nowMs);
    const snap = await db().collection(COLLECTION).where('stage', 'in', ['money', 'payout']).limit(LIST_LIMIT).get();
    let sent = 0;
    for (const doc of snap.docs) {
        const job = doc.data();
        if (job.isTestData === true)
            continue;
        for (const item of (0, institution_jobs_core_1.institutionAlerts)(job, today)) {
            const dedupeKey = `institution_${doc.id}_${item.key}_${today}`;
            // One failed notice must not hide the other jobs' reminders.
            const ok = await alert({ dedupeKey, title: item.title, body: item.body }).catch((error) => {
                console.error('INSTITUTION_JOB_ALERT_FAILED', { dedupeKey, error });
                return false;
            });
            if (ok)
                sent += 1;
        }
    }
    return sent;
}
/** 16:00 leaves time for a same-day bank transfer; 10:00 covers late arrivals. */
exports.institutionJobReminders = (0, scheduler_1.onSchedule)({ schedule: '0 10,16 * * *', timeZone: 'Europe/Istanbul', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async () => {
    console.log('INSTITUTION_JOB_REMINDERS', { sent: await runInstitutionJobReminders(Date.now()) });
});
