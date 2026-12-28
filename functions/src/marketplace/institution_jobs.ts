/**
 * Institution jobs: staff callable, documents and daily reminders. Rules and
 * amounts live in `institution_jobs_core.ts`.
 *
 * `institutionJobs` and its Storage folder have no client rule: everything goes
 * through this callable (`accounting.review`). It records money, never moves it.
 */
import { randomUUID } from 'crypto';
import { getStorage } from 'firebase-admin/storage';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { notifyStaffAlert } from '../notifications/notification_triggers_helpers';
import { canInvoiceBuyer, isValidTurkishIban, normalizeIban } from '../payments/provider_finance_private';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  bidInput,
  completeStage,
  documentAllowed,
  DocumentKind,
  DOCUMENT_KINDS,
  INSTITUTION_CLOSED,
  institutionAlerts,
  institutionAmounts,
  InstitutionJobError,
  istanbulDay,
  newInstitutionJob,
  previousStage,
} from './institution_jobs_core';
import { isApprovedProviderDoc } from './provider_match_helpers';

type Json = Record<string, unknown>;

const db = () => adminFirestore();
const COLLECTION = 'institutionJobs';
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const LINK_MS = 10 * 60 * 1000;
const LIST_LIMIT = 200;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

/** File type from its first bytes; the browser's claim is not used. */
export function sniffFile(bytes: Buffer): { contentType: string; extension: string } | null {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return { contentType: 'application/pdf', extension: 'pdf' };
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { contentType: 'image/jpeg', extension: 'jpg' };
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return { contentType: 'image/png', extension: 'png' };
  return null;
}

export const files = {
  save: (path: string, bytes: Buffer, contentType: string): Promise<void> =>
    getStorage().bucket().file(path).save(bytes, { resumable: false, contentType }),
  link: async (path: string): Promise<string> => {
    const [url] = await getStorage().bucket().file(path).getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + LINK_MS,
    });
    return url;
  },
};

type Provider = { user: Json; finance: Json };

async function loadProvider(providerId: string): Promise<Provider> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId)) throw new HttpsError('invalid-argument', 'Ustayı seçin.');
  const [user, finance] = await Promise.all([
    db().collection('users').doc(providerId).get(),
    db().collection('providerFinancePrivate').doc(providerId).get(),
  ]);
  return { user: (user.data() ?? {}) as Json, finance: (finance.data() ?? {}) as Json };
}

/** Why this usta cannot be paid on an institution job; empty when nothing is missing. */
export function payoutBlocker(finance: Json): string {
  if (!canInvoiceBuyer(finance)) return 'Ustanın vergi bilgileri fatura için onaylı değil.';
  if (!isValidTurkishIban(finance.iban)) return 'Ustanın kayıtlı IBAN’ı geçerli değil.';
  return '';
}

function ustaTitle(finance: Json): string {
  return text(finance.legalStatus === 'PRIVATE_COMPANY' ? finance.registeredTitle : finance.legalCompanyTitle);
}

const isApproved = (id: string, user: Json) =>
  isApprovedProviderDoc({ uid: id, ...user } as Parameters<typeof isApprovedProviderDoc>[0]);

function jobRef(jobId: unknown) {
  const id = text(jobId);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new HttpsError('invalid-argument', 'İş seçin.');
  return db().collection(COLLECTION).doc(id);
}

function audit(tx: FirebaseFirestore.Transaction, actorUid: string, action: string, jobId: string, reason: string) {
  tx.set(db().collection('adminAuditEvents').doc(), {
    actorUid,
    action,
    targetType: 'institutionJob',
    targetId: jobId,
    reason,
    createdAt: adminFieldValue().serverTimestamp(),
  });
}

async function listJobs(includeTest: boolean) {
  const snap = await db().collection(COLLECTION).orderBy('createdAt', 'desc').limit(LIST_LIMIT).get();
  const docs = snap.docs.filter((d) => (d.data().isTestData === true) === includeTest);
  const providers = new Map<string, Provider>();
  await Promise.all(
    [...new Set(docs.map((d) => text(d.data().providerId)))].map(async (id) => providers.set(id, await loadProvider(id))),
  );
  return {
    ok: true,
    jobs: docs.map((d) => {
      const { createdAt, updatedAt, documents, createdByUid, ...job } = d.data() as Json;
      const { user, finance } = providers.get(text(job.providerId))!;
      const blocker = payoutBlocker(finance);
      return {
        ...job,
        id: d.id,
        documents: Object.keys((documents ?? {}) as Json),
        providerName: text(user.fullName) || 'Usta',
        payoutBlocker: blocker,
        // The full IBAN only at the step that needs it.
        payoutAccount:
          job.stage === 'payout' && !blocker ? { iban: normalizeIban(finance.iban), title: ustaTitle(finance) } : null,
      };
    }),
  };
}

async function listProviders(includeTest: boolean) {
  const snap = await db().collection('users').where('providerStatus', '==', 'approved').limit(1000).get();
  const providers = snap.docs
    .map((d) => ({ id: d.id, user: d.data() as Json }))
    .filter(({ id, user }) => isApproved(id, user) && (user.isTestAccount === true) === includeTest)
    .map(({ id, user }) => ({ id, name: text(user.fullName) || 'Usta' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  return { ok: true, providers };
}

async function createJob(uid: string, data: Json) {
  const job = newInstitutionJob(data);
  const { user } = await loadProvider(text(job.providerId));
  if (!isApproved(text(job.providerId), user)) throw new HttpsError('failed-precondition', 'Yalnız onaylı usta seçilebilir.');
  // The id comes from the form, so a repeated tap cannot open a second job.
  const ref = jobRef(data.requestId);
  await db().runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return;
    const at = adminFieldValue().serverTimestamp();
    tx.set(ref, { ...job, isTestData: user.isTestAccount === true, createdByUid: uid, createdAt: at, updatedAt: at });
    audit(tx, uid, 'institution_job_created', ref.id, `${text(job.institutionName)}: ${text(job.title)}`);
  });
  return { ok: true, id: ref.id };
}

/** Runs one change on the job as it is now; `stage` is what the screen showed. */
async function change(
  uid: string,
  data: Json,
  action: string,
  build: (job: Json) => { patch: Json; reason: string } | Promise<{ patch: Json; reason: string }>,
): Promise<{ id: string; before: Json; patch: Json }> {
  const ref = jobRef(data.id);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
    const before = snap.data() as Json;
    if (before.stage !== data.stage) {
      throw new HttpsError('failed-precondition', 'Bu iş az önce değişti. Listeyi yenileyin.');
    }
    const { patch, reason } = await build(before);
    tx.update(ref, { ...patch, updatedAt: adminFieldValue().serverTimestamp() });
    audit(tx, uid, action, ref.id, reason);
    return { id: ref.id, before, patch };
  });
}

/** Best effort: a failed notice never undoes the recorded step. */
async function notifyUsta(jobId: string, job: Json, stage: unknown): Promise<void> {
  const copy =
    stage === 'payout'
      ? { title: 'Kurumun ödemesi geldi', body: `${text(job.title)}: ödemeniz en geç ertesi iş günü IBAN’ınıza gönderilir.` }
      : stage === 'paid'
        ? { title: 'Ödemeniz gönderildi', body: `${text(job.title)}: ödemeniz IBAN’ınıza gönderildi.` }
        : null;
  if (!copy) return;
  const providerId = text(job.providerId);
  await createNotificationForUser(providerId, 'providerApplicationStatus', copy, {
    notificationId: `${providerId}_institution_${text(stage)}_${jobId}`,
    channelAllowlist: ['inApp', 'email'],
  }).catch((error) => console.error('INSTITUTION_JOB_NOTICE_FAILED', { jobId, error }));
}

async function complete(uid: string, data: Json, nowMs: number) {
  const { id, before, patch } = await change(uid, data, 'institution_job_step', async (job) => {
    if (job.stage === 'payout') {
      const blocker = payoutBlocker((await loadProvider(text(job.providerId))).finance);
      if (blocker) throw new HttpsError('failed-precondition', blocker);
    }
    const next = completeStage(job, data, istanbulDay(nowMs));
    return { patch: next, reason: `${text(job.stage)} -> ${text(next.stage)}` };
  });
  await notifyUsta(id, before, patch.stage);
  return { ok: true, stage: patch.stage };
}

async function undo(uid: string, data: Json) {
  const reason = text(data.reason).slice(0, 300);
  if (!reason) throw new HttpsError('invalid-argument', 'Geri alma nedenini yazın.');
  const { patch } = await change(uid, data, 'institution_job_undo', (job) => ({
    patch: { stage: previousStage(text(job.stage)) },
    reason,
  }));
  return { ok: true, stage: patch.stage };
}

async function close(uid: string, data: Json) {
  const result = text(data.result);
  const reason = text(data.reason).slice(0, 300);
  if (!(INSTITUTION_CLOSED as readonly string[]).includes(result)) throw new HttpsError('invalid-argument', 'Sonucu seçin.');
  if (!reason) throw new HttpsError('invalid-argument', 'Nedenini yazın.');
  await change(uid, data, 'institution_job_closed', (job) => {
    // Once the institution's money is here, the usta must be paid first.
    if (['payout', 'paid', ...INSTITUTION_CLOSED].includes(text(job.stage))) {
      throw new HttpsError('failed-precondition', 'Bu aşamada iş kapatılamaz.');
    }
    return { patch: { stage: result, closeReason: reason }, reason };
  });
  return { ok: true, stage: result };
}

async function setTaxClearance(uid: string, data: Json, nowMs: number) {
  const date = text(data.taxClearanceDate);
  if (!/^20\d\d-\d\d-\d\d$/.test(date) || date > istanbulDay(nowMs)) {
    throw new HttpsError('invalid-argument', 'Yazının tarihini seçin.');
  }
  await change(uid, data, 'institution_job_tax_clearance', () => ({ patch: { taxClearanceDate: date }, reason: date }));
  return { ok: true };
}

async function upload(uid: string, data: Json) {
  const kind = text(data.kind) as DocumentKind;
  if (!DOCUMENT_KINDS.includes(kind)) throw new HttpsError('invalid-argument', 'Belge türü geçersiz.');
  const encoded = text(data.fileBase64);
  const bytes = encoded.length > Math.ceil(MAX_FILE_BYTES / 3) * 4 ? null : Buffer.from(encoded, 'base64');
  if (!bytes || bytes.length > MAX_FILE_BYTES) throw new HttpsError('invalid-argument', 'Dosya 5 MB’tan büyük olamaz.');
  const type = sniffFile(bytes);
  if (!type) throw new HttpsError('invalid-argument', 'PDF, JPG ya da PNG dosyası yükleyin.');
  const assertAllowed = (job: Json) => {
    if (job.stage !== data.stage || !documentAllowed(text(job.stage), kind)) {
      throw new HttpsError('failed-precondition', 'Bu belge şu anki aşamada yüklenemez. Listeyi yenileyin.');
    }
  };
  const ref = jobRef(data.id);
  assertAllowed(((await ref.get()).data() ?? {}) as Json);
  const path = `${COLLECTION}/${ref.id}/${kind}_${randomUUID()}.${type.extension}`;
  await files.save(path, bytes, type.contentType);
  await change(uid, data, 'institution_job_document', (job) => {
    assertAllowed(job);
    return { patch: { documents: { ...((job.documents ?? {}) as Json), [kind]: path } }, reason: kind };
  });
  return { ok: true };
}

/** The bid form's totals before saving, so the sums exist only on the server. */
async function previewBid(data: Json) {
  const job = ((await jobRef(data.id).get()).data() ?? {}) as Json;
  if (job.stage !== 'bid') throw new HttpsError('failed-precondition', 'Bu iş teklif aşamasında değil.');
  return { ok: true, amounts: institutionAmounts(bidInput(job, data)) };
}

async function documentLink(data: Json) {
  const job = ((await jobRef(data.id).get()).data() ?? {}) as Json;
  const path = text(((job.documents ?? {}) as Json)[text(data.kind)]);
  if (!path) throw new HttpsError('not-found', 'Belge bulunamadı.');
  return { ok: true, url: await files.link(path) };
}

export async function institutionJobsHandler(request: CallableRequest<Json>, nowMs: number = Date.now()) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'accounting.review');
  const data = (request.data ?? {}) as Json;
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
      default: throw new HttpsError('invalid-argument', 'İşlem geçersiz.');
    }
  } catch (error) {
    if (error instanceof InstitutionJobError) throw new HttpsError('failed-precondition', error.message);
    throw error;
  }
}

export const institutionJobs = onCall(
  { enforceAppCheck: true, secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  (request) => institutionJobsHandler(request),
);

export async function runInstitutionJobReminders(nowMs: number, alert = notifyStaffAlert): Promise<number> {
  const today = istanbulDay(nowMs);
  const snap = await db().collection(COLLECTION).where('stage', 'in', ['money', 'payout']).limit(LIST_LIMIT).get();
  let sent = 0;
  for (const doc of snap.docs) {
    const job = doc.data() as Json;
    if (job.isTestData === true) continue;
    for (const item of institutionAlerts(job, today)) {
      const dedupeKey = `institution_${doc.id}_${item.key}_${today}`;
      // One failed notice must not hide the other jobs' reminders.
      const ok = await alert({ dedupeKey, title: item.title, body: item.body }).catch((error) => {
        console.error('INSTITUTION_JOB_ALERT_FAILED', { dedupeKey, error });
        return false;
      });
      if (ok) sent += 1;
    }
  }
  return sent;
}

/** 16:00 leaves time for a same-day bank transfer; 10:00 covers late arrivals. */
export const institutionJobReminders = onSchedule(
  { schedule: '0 10,16 * * *', timeZone: 'Europe/Istanbul', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async () => {
    console.log('INSTITUTION_JOB_REMINDERS', { sent: await runInstitutionJobReminders(Date.now()) });
  },
);
