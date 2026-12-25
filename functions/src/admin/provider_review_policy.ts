/**
 * Pure rules for approvals made by the office automation (Ofis İK), owner
 * decision 2026-12-10. The office can only APPROVE; rejecting, suspending and
 * taking an approval back stay with the owner in the CRM. Anything doubtful
 * writes nothing and goes to a human.
 */

type Json = Record<string, unknown>;

export const DEFAULT_DAILY_APPROVAL_LIMIT = 15;

/** The three documents every usta needs, and the name the office checks each under. */
export const REQUIRED_REVIEW_DOCS = [
  { check: 'identity', docType: 'identity_document', label: 'Kimlik Belgesi' },
  { check: 'residence', docType: 'residence_address_document', label: 'İkamet Adresi Belgesi' },
  { check: 'criminalRecord', docType: 'criminal_record_document', label: 'Adli Sicil Kaydı' },
] as const;

/**
 * Never approved here: the product seller right has no document, and the two
 * dedicated domains have their own verification schemas.
 */
const NOT_OFFICE_CATEGORIES = new Set(['product_seller', 'pest_control', 'periodic_maintenance']);

export type CheckAnswer = { ok: boolean; note: string };

export type ReviewChecks = {
  identity: CheckAnswer | null;
  residence: CheckAnswer | null;
  criminalRecord: CheckAnswer | null;
  /** Category (regulated work) documents. Omitted = categories are left alone. */
  professional: CheckAnswer | null;
};

/** Only a literal `ok: true` counts as passed. */
export function parseReviewChecks(raw: unknown): ReviewChecks {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Json;
  const answer = (value: unknown): CheckAnswer | null => {
    if (value === undefined || value === null) return null;
    const v = (typeof value === 'object' ? value : {}) as Json;
    return { ok: v.ok === true, note: String(v.note ?? '').trim().slice(0, 500) };
  };
  return {
    identity: answer(source.identity),
    residence: answer(source.residence),
    criminalRecord: answer(source.criminalRecord),
    professional: answer(source.professional),
  };
}

export type ReviewRefusal =
  | 'not_provider'
  | 'test_account'
  | 'already_approved'
  | 'account_blocked'
  | 'not_pending_review'
  | 'documents_missing'
  | 'document_rejected'
  | 'needs_human'
  | 'daily_limit';

/** Whose application the office may look at at all. */
export function reviewAccountRefusal(user: Json | undefined): ReviewRefusal | null {
  if (!user || user.isProvider !== true) return 'not_provider';
  if (user.isTestAccount === true || user.isTestData === true) return 'test_account';
  const status = String(user.providerStatus ?? '').trim();
  if (status === 'pending_review') return null;
  if (status === 'approved') return 'already_approved';
  if (status === 'rejected' || status === 'suspended' || status === 'closed') return 'account_blocked';
  return 'not_pending_review';
}

/** A document counts only if the user doc lists it AND the file really exists. */
function documentProblem(
  user: Json,
  uploadedFiles: ReadonlySet<string>,
  docType: string,
): 'documents_missing' | 'document_rejected' | null {
  const entry = (user.verificationDocuments as Json | undefined)?.[docType] as Json | undefined;
  if (!entry || typeof entry !== 'object' || !uploadedFiles.has(docType)) return 'documents_missing';
  return entry.status === 'rejected' ? 'document_rejected' : null;
}

export function evaluateProviderReview(input: {
  user: Json | undefined;
  /** Document types that have a file in Storage. */
  uploadedFiles: ReadonlySet<string>;
  checks: ReviewChecks;
  /** Other ustas the office already approved today. */
  approvedToday: number;
  dailyLimit: number;
}): { approve: true } | { approve: false; reason: ReviewRefusal } {
  const { user, uploadedFiles, checks, approvedToday, dailyLimit } = input;
  const refuse = (reason: ReviewRefusal) => ({ approve: false as const, reason });

  const account = reviewAccountRefusal(user);
  if (account) return refuse(account);
  for (const doc of REQUIRED_REVIEW_DOCS) {
    const problem = documentProblem(user as Json, uploadedFiles, doc.docType);
    if (problem) return refuse(problem);
  }
  const allPassed = REQUIRED_REVIEW_DOCS.every((doc) => checks[doc.check]?.ok === true);
  if (!allPassed || checks.professional?.ok === false) return refuse('needs_human');
  if (approvedToday >= dailyLimit) return refuse('daily_limit');
  return { approve: true };
}

export type CapabilityRequest = {
  categoryId: string;
  subcategoryId: string;
  status: string;
  requiredDocuments: string[];
};

export function isOfficeReviewableCategory(request: CapabilityRequest): boolean {
  return (
    request.status === 'pending' &&
    request.requiredDocuments.length > 0 &&
    !NOT_OFFICE_CATEGORIES.has(request.categoryId)
  );
}

export type SkippedCategory = {
  categoryId: string;
  subcategoryId: string;
  reason: 'not_checked' | 'documents_missing' | 'document_rejected';
};

/**
 * Which pending category requests get approved along with the account. A
 * category without its document is left pending; the account can still be
 * approved (the CRM treats the two separately as well).
 */
export function planCategoryApprovals(input: {
  user: Json;
  uploadedFiles: ReadonlySet<string>;
  requests: CapabilityRequest[];
  checks: ReviewChecks;
}): { approve: CapabilityRequest[]; skipped: SkippedCategory[] } {
  const approve: CapabilityRequest[] = [];
  const skipped: SkippedCategory[] = [];
  for (const request of input.requests.filter(isOfficeReviewableCategory)) {
    const problem = request.requiredDocuments
      .map((docType) => documentProblem(input.user, input.uploadedFiles, docType))
      .find((p) => p !== null);
    const reason = problem ?? (input.checks.professional?.ok === true ? null : 'not_checked');
    if (!reason) approve.push(request);
    else skipped.push({ categoryId: request.categoryId, subcategoryId: request.subcategoryId, reason });
  }
  return { approve, skipped };
}

export function dailyApprovalLimit(configured: unknown): number {
  return typeof configured === 'number' && Number.isFinite(configured) && configured >= 0
    ? Math.floor(configured)
    : DEFAULT_DAILY_APPROVAL_LIMIT;
}

/** Istanbul calendar day (UTC+3 all year). */
export function istanbulDayKey(nowMs: number): string {
  return new Date(nowMs + 3 * 3600_000).toISOString().slice(0, 10);
}
