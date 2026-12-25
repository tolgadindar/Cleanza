import type { Firestore, DocumentData } from 'firebase-admin/firestore';

const LEAD_LIMIT = 250;
const LISTING_LIMIT = 100;
const DAY_MS = 86_400_000;
export const SELLER_APPLICATION_CONTACTS = 'seller_application_contacts';
type Stage = 'awaiting_account' | 'awaiting_product' | 'product_in_review' |
  'product_rejected' | 'first_published' | 'existing_seller' | 'unconfirmed';
type ProductEvidence = { id: string; data: DocumentData };

function millis(value: any): number | null {
  const n = value instanceof Date ? value.getTime() : value?.toMillis?.();
  return Number.isFinite(n) ? n : null;
}

function production(data: DocumentData): boolean {
  return !data.isTestData && !data.isTestAccount && !data.testRunId;
}

export function sellerProgress(
  applicationMs: number, providerId: string, listings: ProductEvidence[], incomplete = false,
): { stage: Stage; firstProductId?: string; firstPublishedAt?: string } {
  if (!providerId) return { stage: 'awaiting_account' };
  const rows = listings.filter(({ data }) => production(data));
  const approvals = rows.flatMap(({ id, data }) => {
    const at = millis(data.firstApprovedAt) ?? millis(data.approvedAt);
    return at == null ? [] : [{ id, at }];
  }).sort((a, b) => a.at - b.at);
  if (approvals[0]?.at < applicationMs) return { stage: 'existing_seller' };
  // Legacy active/paused rows without an approval timestamp cannot prove a
  // first publication. Never count a partial product history as a conversion.
  if (incomplete || rows.some(({ data }) =>
    ['active', 'paused'].includes(data.status) && (millis(data.firstApprovedAt) ?? millis(data.approvedAt)) == null)) {
    return { stage: 'unconfirmed' };
  }
  const first = approvals[0];
  if (first) return {
    stage: 'first_published', firstProductId: first.id, firstPublishedAt: new Date(first.at).toISOString(),
  };
  if (rows.some(({ data }) => data.status === 'pending_review')) return { stage: 'product_in_review' };
  if (rows.some(({ data }) => data.status === 'rejected')) return { stage: 'product_rejected' };
  return { stage: 'awaiting_product' };
}

export async function readSellerApplicationFunnel(db: Firestore, now: Date, options?: { staffView: true }) {
  const since = new Date(now.getTime() - 30 * DAY_MS);
  const leadsQuery = db.collection('provider_quick_leads');
  const snapshot = await (options?.staffView ? leadsQuery : leadsQuery.where('sellerApplicationAt', '>=', since))
    .where('sellerApplicationAt', '<=', now)
    .orderBy('sellerApplicationAt', 'desc').limit(LEAD_LIMIT + 1)
    .select('sellerApplicationAt', 'sellerAttribution.utm_campaign', 'sellerAttribution.utm_content',
      'registeredUid', 'isTestData', 'isTestAccount', 'testRunId',
      ...(options?.staffView ? ['fullName', 'phone'] : [])).get();
  const leads = snapshot.docs.slice(0, LEAD_LIMIT).filter(doc => production(doc.data()));
  const products = new Map<string, Promise<FirebaseFirestore.QuerySnapshot>>();
  async function readLead(doc: typeof leads[number]) {
    const data = doc.data();
    const applicationMs = millis(data.sellerApplicationAt);
    if (applicationMs == null) throw new Error('Invalid seller application date');
    const uid = typeof data.registeredUid === 'string' ? data.registeredUid : '';
    let history = uid ? products.get(uid) : undefined;
    if (uid && !history) {
      history = db.collection('productListings').where('providerId', '==', uid)
        .select('status', 'firstApprovedAt', 'approvedAt', 'isTestData', 'isTestAccount', 'testRunId')
        .limit(LISTING_LIMIT + 1).get();
      products.set(uid, history);
    }
    const [listingSnapshot, contact] = await Promise.all([
      history,
      options?.staffView ? db.collection(SELLER_APPLICATION_CONTACTS).doc(doc.id).get() : undefined,
    ]);
    const listingDocs = listingSnapshot?.docs ?? [];
    const progress = sellerProgress(applicationMs, uid,
      listingDocs.map(item => ({ id: item.id, data: item.data() })),
      listingDocs.length > LISTING_LIMIT);
    return {
      leadId: doc.id,
      applicationAt: new Date(applicationMs).toISOString(),
      campaign: data.sellerAttribution?.utm_campaign ?? null,
      content: data.sellerAttribution?.utm_content ?? null,
      ...(options?.staffView ? {
        fullName: typeof data.fullName === 'string' ? data.fullName : '',
        phone: typeof data.phone === 'string' && /^\+90\d{10}$/.test(data.phone) ? data.phone : '',
        contacted: millis(contact?.get('contactedAt')) !== null,
        productPromised: millis(contact?.get('productPromisedAt')) !== null,
      } : {}),
      ...progress,
    };
  }
  const rows: Awaited<ReturnType<typeof readLead>>[] = [];
  for (let i = 0; i < leads.length; i += 12) {
    rows.push(...await Promise.all(leads.slice(i, i + 12).map(readLead)));
  }
  return { since: since.toISOString(), limited: snapshot.size > LEAD_LIMIT, rows };
}

export function formatSellerApplicationFunnel(report: Awaited<ReturnType<typeof readSellerApplicationFunnel>>): string {
  const count = (stage: Stage) => report.rows.filter(row => row.stage === stage).length;
  return [
    'Satıcı başvurusundan ilk ürün yayınına · son 30 gün, yeni iki alanlı form (CRM, Meta atfı değildir)',
    `Ön başvuru: ${report.rows.length} · Hesabı eşleşen: ${report.rows.length - count('awaiting_account')} · İlk ürünü yayımlanan: ${count('first_published')}`,
    `Hesap eşleşmesi bekleyen: ${count('awaiting_account')} · Ürün bekleyen: ${count('awaiting_product')} · İncelemede: ${count('product_in_review')} · Reddedilen: ${count('product_rejected')}`,
    `Önceden ürünü yayımlanmış: ${count('existing_seller')} · Yayın geçmişi doğrulanamayan: ${count('unconfirmed')}`,
    ...(report.limited ? ['Not: Rapor kayıt sınırına ulaştı; sayılar yalnızca incelenen grubu kapsar.'] : []),
  ].join('\n');
}
