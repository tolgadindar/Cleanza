/**
 * Office automation (Ofis İK) reviewing usta applications. Two endpoints,
 * both POST with the x-ofis-automation-key header (same key and pattern as
 * resolveCrmCaseAutomation):
 *   - providerReviewDocsAutomation: short-lived links to a pending usta's
 *     documents, so the office can look at them.
 *   - providerReviewAutomation: approve. There is no reject/suspend/undo.
 *
 * Writes go through the same core functions as the CRM callables
 * (provider_capability_admin.ts); the rules are in provider_review_policy.ts.
 * The approval notification comes from the existing users/{uid} trigger
 * (onUserProviderStatusUpdated). Daily limit:
 * system_settings/providerReviewAutomation.dailyApprovalLimit (default 15,
 * 0 switches approvals off).
 */
import { getStorage } from 'firebase-admin/storage';
import { onRequest, Request } from 'firebase-functions/v2/https';
import type { Response } from 'express';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { CRM_AUTOMATION_KEY, safeEqualStrings } from './crm_workspace';
import {
  applyProviderAccountStatus,
  applyProviderCapabilityStatus,
  applyVerificationDocumentStatus,
  ReviewActor,
} from './provider_capability_admin';
import {
  CapabilityRequest,
  dailyApprovalLimit,
  evaluateProviderReview,
  isOfficeReviewableCategory,
  istanbulDayKey,
  parseReviewChecks,
  planCategoryApprovals,
  REQUIRED_REVIEW_DOCS,
  reviewAccountRefusal,
  ReviewChecks,
  SkippedCategory,
} from './provider_review_policy';
import { writeStaffAudit } from './staff_permissions';

type Json = Record<string, unknown>;

const db = () => adminFirestore();

export const OFFICE_ACTOR_ID = 'ofis_automation';
const OFFICE_ACTOR_LABEL = 'Ofis İK';
const DOCUMENT_LINK_MINUTES = 10;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function officeActor(extra: Json): ReviewActor {
  return {
    uid: OFFICE_ACTOR_ID,
    email: null,
    audit: { actorType: OFFICE_ACTOR_ID, actorLabel: OFFICE_ACTOR_LABEL, ...extra },
  };
}

type StoredFile = ReturnType<ReturnType<ReturnType<typeof getStorage>['bucket']>['file']>;

/**
 * The usta's document files by document type, read from Storage itself — the
 * `url` on the user doc is written by the client and is never trusted.
 */
async function documentFiles(providerId: string): Promise<Map<string, StoredFile>> {
  const prefix = `users/${providerId}/verificationDocuments/`;
  const [files] = await getStorage().bucket().getFiles({ prefix });
  const newestFirst = [...files].sort((a, b) =>
    text(b.metadata.updated).localeCompare(text(a.metadata.updated)),
  );
  const byType = new Map<string, StoredFile>();
  for (const file of newestFirst) {
    const docType = file.name.slice(prefix.length).replace(/\.[^.]+$/, '');
    if (docType && !byType.has(docType)) byType.set(docType, file);
  }
  return byType;
}

async function capabilityRequests(providerId: string): Promise<CapabilityRequest[]> {
  const snap = await db().collection('providerCapabilities').where('providerId', '==', providerId).limit(50).get();
  return snap.docs.map((doc) => {
    const d = doc.data() as Json;
    return {
      categoryId: text(d.categoryId),
      subcategoryId: text(d.subcategoryId),
      status: text(d.status) || 'pending',
      requiredDocuments: Array.isArray(d.requiredDocuments) ? d.requiredDocuments.map(String) : [],
    };
  });
}

export type ReviewResult =
  | { approved: false; reason: string }
  | { approved: true; categoriesApproved: string[]; categoriesSkipped: SkippedCategory[] };

export async function reviewProviderByOffice(input: {
  providerId: string;
  checks: ReviewChecks;
  note: string;
  nowMs: number;
}): Promise<ReviewResult> {
  const { providerId, checks, note, nowMs } = input;
  const userRef = db().collection('users').doc(providerId);
  const settingsRef = db().collection('system_settings').doc('providerReviewAutomation');
  const files = await documentFiles(providerId);
  const uploadedFiles = new Set(files.keys());
  const day = istanbulDayKey(nowMs);

  // Decide and take one of today's slots in the same transaction.
  const claim = await db().runTransaction(async (tx) => {
    const settings = ((await tx.get(settingsRef)).data() ?? {}) as Json;
    const user = (await tx.get(userRef)).data() as Json | undefined;
    const today = settings.usageDay === day && Array.isArray(settings.usageProviderIds)
      ? settings.usageProviderIds.map(String)
      : [];
    const others = today.filter((id) => id !== providerId);
    const decision = evaluateProviderReview({
      user,
      uploadedFiles,
      checks,
      approvedToday: others.length,
      dailyLimit: dailyApprovalLimit(settings.dailyApprovalLimit),
    });
    if (decision.approve) {
      tx.set(settingsRef, { usageDay: day, usageProviderIds: [...others, providerId] }, { merge: true });
    }
    return { decision, user: user ?? {} };
  });
  if (!claim.decision.approve) return { approved: false, reason: claim.decision.reason };

  const categories = planCategoryApprovals({
    user: claim.user,
    uploadedFiles,
    requests: await capabilityRequests(providerId),
    checks,
  });

  const noteByDoc = new Map<string, string>(
    REQUIRED_REVIEW_DOCS.map((doc) => [doc.docType, checks[doc.check]?.note ?? '']),
  );
  for (const request of categories.approve) {
    for (const docType of request.requiredDocuments) {
      if (!noteByDoc.has(docType)) noteByDoc.set(docType, checks.professional?.note ?? '');
    }
  }
  for (const [docType, checkNote] of noteByDoc) {
    await applyVerificationDocumentStatus({
      providerId,
      docType,
      status: 'approved',
      actor: officeActor({ note: checkNote }),
    });
  }
  for (const request of categories.approve) {
    const checkNote = checks.professional?.note ?? '';
    await applyProviderCapabilityStatus({
      providerId,
      categoryId: request.categoryId,
      subcategoryId: request.subcategoryId,
      status: 'approved',
      expiryDate: null,
      notes: `${OFFICE_ACTOR_LABEL}: ${checkNote || 'belge kontrol edildi'}`,
      actor: officeActor({ note: checkNote }),
    });
  }
  // Last, so a failure above leaves the application pending and retryable.
  await applyProviderAccountStatus({
    providerId,
    status: 'approved',
    reason: '',
    actor: officeActor({ note, checks }),
  });

  return {
    approved: true,
    categoriesApproved: categories.approve.map((c) => c.categoryId),
    categoriesSkipped: categories.skipped,
  };
}

/** Method + shared key + providerId; answers the request itself when invalid. */
function readOfficeRequest(req: Request, res: Response): { providerId: string; body: Json } | null {
  if (req.method !== 'POST') {
    res.status(405).send('method_not_allowed');
    return null;
  }
  const providedKey = text(req.header('x-ofis-automation-key'));
  if (!providedKey || !safeEqualStrings(providedKey, CRM_AUTOMATION_KEY.value())) {
    res.status(401).json({ error: 'unauthorized' });
    return null;
  }
  const body = (req.body ?? {}) as Json;
  const providerId = text(body.providerId);
  if (!providerId || providerId.includes('/')) {
    res.status(400).json({ error: 'invalid_request' });
    return null;
  }
  return { providerId, body };
}

const OFFICE_ENDPOINT = { cors: false, invoker: 'public' as const, secrets: [CRM_AUTOMATION_KEY] };

/**
 * POST {providerId, action: 'approve', checks: {identity, residence,
 * criminalRecord, professional?}, note?}; each check is {ok, note?}.
 */
export const providerReviewAutomation = onRequest(OFFICE_ENDPOINT, async (req, res) => {
  const request = readOfficeRequest(req, res);
  if (!request) return;
  const { providerId, body } = request;
  if (body.action !== 'approve') {
    res.status(400).json({ error: 'invalid_request' });
    return;
  }
  try {
    const result = await reviewProviderByOffice({
      providerId,
      checks: parseReviewChecks(body.checks),
      note: text(body.note).slice(0, 500),
      nowMs: Date.now(),
    });
    console.log('PROVIDER_REVIEW_AUTOMATION', {
      providerId,
      approved: result.approved,
      reason: result.approved ? null : result.reason,
    });
    res.status(200).json(
      result.approved
        ? { ok: true, ...result }
        : { ok: true, approved: false, skipped: result.reason, reason: result.reason },
    );
  } catch (error) {
    console.error('PROVIDER_REVIEW_AUTOMATION_FAILED', {
      providerId,
      message: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({ error: 'internal' });
  }
});

/**
 * POST {providerId}. Only for an application waiting for review. The links
 * expire after 10 minutes and are never logged.
 */
export const providerReviewDocsAutomation = onRequest(OFFICE_ENDPOINT, async (req, res) => {
  const request = readOfficeRequest(req, res);
  if (!request) return;
  const { providerId } = request;
  res.set('Cache-Control', 'no-store');
  try {
    const user = (await db().collection('users').doc(providerId).get()).data() as Json | undefined;
    const refusal = reviewAccountRefusal(user);
    if (!user || refusal) {
      res.status(200).json({ ok: true, skipped: refusal, reason: refusal });
      return;
    }
    const files = await documentFiles(providerId);
    const entries = (user.verificationDocuments as Json | undefined) ?? {};
    const wanted: Array<{ docType: string; label: string; categoryId: string | null }> = REQUIRED_REVIEW_DOCS.map(
      (doc) => ({ docType: doc.docType, label: doc.label, categoryId: null }),
    );
    for (const category of (await capabilityRequests(providerId)).filter(isOfficeReviewableCategory)) {
      for (const docType of category.requiredDocuments) {
        if (!wanted.some((w) => w.docType === docType)) {
          wanted.push({ docType, label: docType.replace(/_/g, ' '), categoryId: category.categoryId });
        }
      }
    }

    const expires = Date.now() + DOCUMENT_LINK_MINUTES * 60_000;
    const documents: Json[] = [];
    const missing: string[] = [];
    for (const doc of wanted) {
      const file = files.get(doc.docType);
      const entry = entries[doc.docType] as Json | undefined;
      if (!file || !entry) {
        missing.push(doc.docType);
        continue;
      }
      const [url] = await file.getSignedUrl({ version: 'v4', action: 'read', expires });
      documents.push({
        ...doc,
        kind: doc.categoryId ? 'category' : 'required',
        status: text(entry.status) || 'pending',
        contentType: text(file.metadata.contentType),
        url,
      });
    }

    await writeStaffAudit({
      eventType: 'provider_documents_viewed_by_automation',
      actorUid: OFFICE_ACTOR_ID,
      actorType: OFFICE_ACTOR_ID,
      actorLabel: OFFICE_ACTOR_LABEL,
      targetType: 'provider',
      providerId,
      docTypes: documents.map((d) => d.docType),
      isTestData: false,
    });

    res.status(200).json({
      ok: true,
      name: text(user.fullName) || `${text(user.firstName)} ${text(user.lastName)}`.trim() || text(user.displayName),
      city: text(user.serviceCity) || text(user.city),
      categories: Array.isArray(user.serviceCategories) ? user.serviceCategories.map(String) : [],
      documents,
      missing,
      expiresAt: new Date(expires).toISOString(),
    });
  } catch (error) {
    console.error('PROVIDER_REVIEW_DOCS_FAILED', {
      providerId,
      message: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({ error: 'internal' });
  }
});
