import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { loadStaffContext, assertStaffPermission } from './staff_permissions';
import { readSellerApplicationFunnel, SELLER_APPLICATION_CONTACTS } from '../growth/seller_application_funnel';

async function loadSellerStaff(request: Parameters<typeof loadStaffContext>[0]) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'crm.access');
  assertStaffPermission(ctx, 'seller_prospects.work');
  if (ctx.environment !== 'live') throw new HttpsError('permission-denied', 'Canlı satıcı kayıtlarına erişim yok.');
  return ctx;
}

export const getCrmSellerApplications = onCall({ enforceAppCheck: true }, async request => {
  await loadSellerStaff(request);
  return readSellerApplicationFunnel(adminFirestore(), new Date(), { staffView: true });
});

export function sellerContactPatch(
  action: unknown, current: FirebaseFirestore.DocumentData, staffUid: string, now: Date,
) {
  if (action === 'contacted') return current.contactedAt ? {} : {
    contactedAt: now, contactedBy: staffUid,
  };
  if (action === 'product_promised') {
    if (!current.contactedAt) throw new HttpsError('failed-precondition', 'Önce görüşmeyi kaydedin.');
    return current.productPromisedAt ? {} : {
      productPromisedAt: now, productPromisedBy: staffUid,
    };
  }
  throw new HttpsError('invalid-argument', 'Geçersiz satıcı işlemi.');
}

/**
 * "Arandı" here also goes on the lead itself: the automated callers read it
 * there and leave this applicant alone.
 */
export function sellerLeadPatch(action: unknown, lead: FirebaseFirestore.DocumentData, now: Date) {
  return action === 'contacted' && !lead.calledAt ? { calledAt: now } : {};
}

export const updateCrmSellerApplication = onCall({ enforceAppCheck: true }, async request => {
  const ctx = await loadSellerStaff(request);
  const id = request.data?.leadId;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(id)) {
    throw new HttpsError('invalid-argument', 'Başvuru bulunamadı.');
  }
  const db = adminFirestore();
  const ref = db.collection('provider_quick_leads').doc(id);
  const contactRef = db.collection(SELLER_APPLICATION_CONTACTS).doc(id);
  await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    if (!data?.sellerApplicationAt || data.isTestData || data.isTestAccount || data.testRunId) {
      throw new HttpsError('not-found', 'Satıcı başvurusu bulunamadı.');
    }
    const current = (await tx.get(contactRef)).data() ?? {};
    const now = new Date();
    const patch = sellerContactPatch(request.data?.action, current, ctx.uid, now);
    if (Object.keys(patch).length) tx.set(contactRef, patch, { merge: true });
    const leadPatch = sellerLeadPatch(request.data?.action, data, now);
    if (Object.keys(leadPatch).length) tx.set(ref, leadPatch, { merge: true });
  });
  return { ok: true };
});
