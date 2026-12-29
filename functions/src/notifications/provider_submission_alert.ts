/**
 * Tells CRM staff when an usta hands something in for review: verification
 * documents ("Belgelerim") or IBAN and tax details. The records themselves are
 * listed in the CRM inbox (lib/screens/crm/crm_inbox.dart).
 */
import { REQUIRED_REVIEW_DOCS } from '../admin/provider_review_policy';
import { PENDING_FINANCE_REVIEW_STATUSES } from '../payments/provider_finance_private';
import { notifyStaffOfEvent } from './staff_alert';

type Json = Record<string, unknown>;

/** An usta uploads several documents in a row; staff hear about the first. */
export const DOCUMENT_ALERT_QUIET_MS = 30 * 60 * 1000;

const DOCUMENT_LABELS: Record<string, string> = {
  ...Object.fromEntries(REQUIRED_REVIEW_DOCS.map((doc) => [doc.docType, doc.label])),
  company_info_document: 'Şirket Bilgileri',
};

/** Upload time per document that waits for review. */
function pendingUploads(user: Json): Map<string, number> {
  const docs = user.verificationDocuments;
  const result = new Map<string, number>();
  if (!docs || typeof docs !== 'object') return result;
  for (const [docType, entry] of Object.entries(docs as Json)) {
    const doc = (entry && typeof entry === 'object' ? entry : {}) as Json;
    if (doc.status !== 'pending') continue;
    const uploadedAt = doc.uploadedAt as { toMillis?: () => number } | undefined;
    result.set(docType, uploadedAt?.toMillis?.() ?? 0);
  }
  return result;
}

/** Documents this save handed in, or [] when staff need no (new) alert. */
export function documentsToAnnounce(before: Json, after: Json): string[] {
  if (after.isTestData === true || after.isTestAccount === true) return [];
  const was = pendingUploads(before);
  const added = [...pendingUploads(after)].filter(([docType, at]) => was.get(docType) !== at);
  if (added.length === 0) return [];
  const newest = Math.max(...added.map(([, at]) => at));
  if ([...was.values()].some((at) => newest - at < DOCUMENT_ALERT_QUIET_MS)) return [];
  return added.map(([docType]) => DOCUMENT_LABELS[docType] ?? docType.replace(/_/g, ' '));
}

/** True when a save puts the profile in front of staff (again). */
export function startsFinanceReview(before: unknown, after: unknown): boolean {
  const waits = (status: unknown) => (PENDING_FINANCE_REVIEW_STATUSES as readonly unknown[]).includes(status);
  return waits(after) && !waits(before);
}

function nameOf(user: Json): string {
  return String(user.displayName ?? user.fullName ?? '').trim() || 'Bir usta';
}

export async function notifyStaffOfProviderDocuments(userId: string, before: Json, after: Json): Promise<void> {
  const labels = documentsToAnnounce(before, after);
  if (labels.length === 0) return;
  await notifyStaffOfEvent('Usta belge yükledi', `${nameOf(after)}: ${labels.join(', ')}`, {
    type: 'provider_documents',
    userId,
  }).catch((error) => console.error('notifyStaffOfEvent(provider_documents) failed', error));
}

export async function notifyStaffOfProviderFinance(userId: string, user: Json): Promise<void> {
  await notifyStaffOfEvent('Usta ödeme bilgilerini girdi', `${nameOf(user)}: IBAN ve vergi bilgileri onay bekliyor`, {
    type: 'provider_finance',
    userId,
  }).catch((error) => console.error('notifyStaffOfEvent(provider_finance) failed', error));
}
