/**
 * "Cleanza Halletsin": collect prices from several ustas, the customer picks one
 * (owner decision 2026-12-28).
 *
 * Staff ask up to MAX_OPEN_QUOTE_REQUESTS suitable ustas. Each answers without
 * seeing the open address or the customer's name and phone, and never sees the
 * other prices. The answers live in `cleanzaQuotes/{jobId}_{providerId}`, NOT in
 * `offers`: that collection is readable by every signed-in user and belongs to
 * the customer's list. When staff present the prices they become ordinary
 * pending offers in one go, with one message to the customer; from there
 * acceptOfferForJob, checkout, closing and payout are unchanged.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { isDispatchableJob } from '../admin/internal_team_dispatch';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from '../admin/staff_permissions';
import { redactSensitiveFragments } from '../ai/ai_core';
import { separateBuyerOwnerUid } from '../identity/phone_identity_registry';
import { assertProviderCanSubmitOffer as assertPhoneVerifiedForOffer } from '../identity/phone_verification_core';
import { assertLegalRequirements, LegalProtectedAction } from '../legal/legal_acceptance_assert';
import { EVENT_COPY } from '../notifications/event_catalog';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { customerJobLink, formatTl, offerCustomerTotal } from '../notifications/offer_received_copy';
import { sendPushToUser } from '../notifications/push_provider';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { calculateCleanzaPricing, pricingFieldsForCustomer } from '../pricing/cleanza_pricing';
import { observeAppCheckToken } from '../security/app_check_policy';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { isCancelledJobStatus } from './job_cancelled_statuses';
import { isProjectDeskMarketplaceBlocked } from './project_desk_core';
import { assertProviderCanSubmitOffer } from './provider_offer_eligibility';
import { resolveOfferEquipmentMatch } from './submit_provider_offer';

type Json = Record<string, unknown>;

export const CLEANZA_QUOTES = 'cleanzaQuotes';
export const MAX_OPEN_QUOTE_REQUESTS = 5;
export const PROVIDER_QUOTES_ROUTE = '/provider_quotes';
const PROVIDER_QUOTES_LINK = `https://cleanza-app-35ca2.web.app/#${PROVIDER_QUOTES_ROUTE}`;

/** Texts the usta receives. New wording needs the owner's approval. */
export const QUOTE_TEXTS = {
  requestTitle: 'Bir iş için fiyatınızı istiyoruz',
  requestBody: 'İşi inceleyip fiyatınızı yazın. Seçilirseniz size haber veririz.',
  requestSms: `Cleanza: Bir is icin fiyatinizi istiyoruz. Inceleyip fiyatinizi yazin: ${PROVIDER_QUOTES_LINK}`,
  notSelected: {
    title: 'Bu iş için başka bir teklif seçildi',
    body: 'Fiyat verdiğiniz için teşekkürler. Uygun bir iş olduğunda yine soracağız.',
    sms: 'Cleanza: Fiyat verdiginiz is icin baska bir teklif secildi. Tesekkurler, uygun bir iste yine soracagiz.',
  },
  jobCancelled: {
    title: 'Fiyat verdiğiniz iş iptal edildi',
    body: 'Bu iş için bir şey yapmanız gerekmiyor. Teşekkürler.',
    sms: 'Cleanza: Fiyat verdiginiz is iptal edildi. Bir sey yapmaniz gerekmiyor, tesekkurler.',
  },
} as const;

/** Marks an offer made from a collected price; onOfferCreated sends no message for it. */
export const CLEANZA_QUOTE_OFFER = 'cleanza_quote';

/** The usta can still answer or change the price here. */
const OPEN_QUOTE_STATUSES = new Set(['requested', 'quoted']);
/** Counts against the limit; `presented` lives on as a normal offer. */
const ACTIVE_QUOTE_STATUSES = new Set([...OPEN_QUOTE_STATUSES, 'presented']);

const db = () => adminFirestore();
const text = (value: unknown): string => String(value ?? '').trim();
const nameOf = (provider: Json | undefined): string =>
  text(provider?.publicDisplayName ?? provider?.displayName) || 'Usta';
const quoteRef = (jobId: string, providerId: string) =>
  db().collection(CLEANZA_QUOTES).doc(`${jobId}_${providerId}`);

/** Why prices cannot be collected (or presented) for this job; null when they can. */
export function quoteJobBlock(job: Json): string | null {
  if (job.cleanzaManaged !== true) return 'Bu iş "Cleanza Halletsin" işi değil.';
  if (text(job.organizationId)) return 'Kurumsal işte bu yol kullanılamaz.';
  if (text(job.invitedProviderId)) return 'Bu işe tek bir usta davet edilmiş.';
  if (text(job.providerId) || text(job.acceptedProviderId) || job.dispatchedToInternalTeam === true) {
    return 'Bu işe zaten bir usta atanmış.';
  }
  if (isProjectDeskMarketplaceBlocked(job)) return 'Bu iş Proje Masası incelemesinde.';
  if (!isDispatchableJob(job)) return 'Bu iş artık fiyat almıyor.';
  const paymentStatus = text(job.paymentStatus);
  if (paymentStatus && paymentStatus !== 'not_paid') return 'Ödeme süreci başlamış.';
  return null;
}

/** The normal offer gate, run as if this usta were the job's invitee. */
async function assertUstaSuitable(providerId: string, provider: Json | undefined, jobId: string, job: Json) {
  if (!provider) throw new HttpsError('not-found', 'Usta hesabı bulunamadı.');
  if ((job.isTestData === true) !== (provider.isTestAccount === true)) {
    throw new HttpsError('failed-precondition', 'Test ve gerçek hesap ayrımı uyuşmuyor.');
  }
  const customerId = text(job.customerId ?? job.userId);
  if (providerId === customerId || (await separateBuyerOwnerUid(customerId)) === providerId) {
    throw new HttpsError('failed-precondition', 'İş sahibi kendi işine fiyat veremez.');
  }
  await assertProviderCanSubmitOffer({
    providerId,
    provider,
    job: { ...job, id: jobId, invitedProviderId: providerId },
  });
}

function requireOpenJob(job: Json | undefined): Json {
  if (!job) throw new HttpsError('not-found', 'İş bulunamadı.');
  const block = quoteJobBlock(job);
  if (block) throw new HttpsError('failed-precondition', block);
  return job;
}

const readJob = async (jobId: string): Promise<Json> =>
  requireOpenJob((await db().collection('jobs').doc(jobId).get()).data() as Json | undefined);

export const requestCleanzaQuotes = onCall(
  { region: 'us-central1', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'emergency.reassign');

    const jobId = text(request.data?.jobId);
    const raw: unknown[] = Array.isArray(request.data?.providerIds) ? request.data.providerIds : [];
    const providerIds = [...new Set(raw.map(text).filter(Boolean))];
    if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli.');
    if (!providerIds.length || providerIds.length > MAX_OPEN_QUOTE_REQUESTS) {
      throw new HttpsError('invalid-argument', `1 ile ${MAX_OPEN_QUOTE_REQUESTS} arasında usta seçin.`);
    }
    const job = await readJob(jobId);

    const results: Json[] = [];
    // One by one: an unsuitable usta must not stop the others.
    for (const providerId of providerIds) {
      try {
        const provider = (await db().collection('users').doc(providerId).get()).data() as Json | undefined;
        await assertUstaSuitable(providerId, provider, jobId, job);
        const round = await openRequest({ jobId, providerId, provider: provider as Json, staffUid: ctx.uid });
        const notified = await createNotificationForUser(
          providerId,
          'jobInvitation',
          {
            title: QUOTE_TEXTS.requestTitle,
            body: QUOTE_TEXTS.requestBody,
            emailSubject: `Cleanza | ${QUOTE_TEXTS.requestTitle}`,
            actionRoute: PROVIDER_QUOTES_ROUTE,
          },
          {
            notificationId: `${providerId}_cleanzaQuote_${jobId}_${round}`,
            smsOverride: QUOTE_TEXTS.requestSms,
          },
        ).catch((error) => {
          console.error('CLEANZA_QUOTE_NOTIFY_FAILED', { jobId, providerId, error });
          return null;
        });
        results.push({ providerId, ok: true, notified: notified != null });
      } catch (error) {
        if (!(error instanceof HttpsError)) throw error;
        results.push({ providerId, ok: false, message: error.message });
      }
    }
    await writeStaffAudit({
      eventType: 'cleanza_quotes_requested',
      targetType: 'job',
      actorUid: ctx.uid,
      jobId,
      providerIds: results.filter((r) => r.ok).map((r) => r.providerId),
      isTestData: job.isTestData === true,
    });
    return { ok: true, jobId, results };
  },
);

/** Returns the round; asking an usta again whose request is open changes nothing. */
async function openRequest(input: {
  jobId: string;
  providerId: string;
  provider: Json;
  staffUid: string;
}): Promise<number> {
  const { jobId, providerId, provider } = input;
  const jobRef = db().collection('jobs').doc(jobId);
  const ref = quoteRef(jobId, providerId);
  const now = adminFieldValue().serverTimestamp();
  return db().runTransaction(async (tx) => {
    const [jobSnap, existing, all] = await Promise.all([
      tx.get(jobRef),
      tx.get(ref),
      tx.get(db().collection(CLEANZA_QUOTES).where('jobId', '==', jobId)),
    ]);
    const job = requireOpenJob(jobSnap.data() as Json | undefined);
    const previous = existing.data() as Json | undefined;
    const round = Number(previous?.round ?? 0);
    if (previous && ACTIVE_QUOTE_STATUSES.has(text(previous.status))) return round;
    const open = all.docs.filter((d) => ACTIVE_QUOTE_STATUSES.has(text(d.data().status))).length;
    if (open >= MAX_OPEN_QUOTE_REQUESTS) {
      throw new HttpsError(
        'failed-precondition',
        `Bir iş için aynı anda en çok ${MAX_OPEN_QUOTE_REQUESTS} ustadan fiyat istenir.`,
      );
    }
    tx.set(ref, {
      jobId,
      providerId,
      providerName: nameOf(provider),
      status: 'requested',
      round: round + 1,
      jobTitle: text(job.title) || text(job.category),
      jobCategory: text(job.category),
      // The customer may have typed a phone number into the description.
      jobDescription: redactSensitiveFragments(text(job.description)).text,
      jobCity: text(job.city),
      jobDistrict: text(job.district),
      jobIsEmergency: job.isEmergency === true,
      isTestData: job.isTestData === true,
      requestedByUid: input.staffUid,
      requestedAt: now,
      updatedAt: now,
    });
    return round + 1;
  });
}

async function ownOpenQuote(tx: FirebaseFirestore.Transaction, jobId: string, uid: string) {
  const ref = quoteRef(jobId, uid);
  const [jobSnap, snap] = await Promise.all([tx.get(db().collection('jobs').doc(jobId)), tx.get(ref)]);
  const quote = snap.data() as Json | undefined;
  if (!quote || text(quote.providerId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu iş için sizden fiyat istenmedi.');
  }
  if (quote.status === 'presented') {
    throw new HttpsError(
      'failed-precondition',
      'Fiyatınız müşteriye sunuldu. Teklifler bölümünden değiştirebilirsiniz.',
    );
  }
  if (!OPEN_QUOTE_STATUSES.has(text(quote.status))) {
    throw new HttpsError('failed-precondition', 'Bu iş artık fiyat almıyor.');
  }
  return { ref, job: requireOpenJob(jobSnap.data() as Json | undefined) };
}

/** The usta sends a price, or changes it while nothing is picked yet. */
export const submitCleanzaQuote = onCall({ region: 'us-central1' }, async (request) => {
  observeAppCheckToken(request, 'submitCleanzaQuote');
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  await assertUserRateLimit({ subjectId: uid, action: 'submitCleanzaQuote', ...RATE_LIMITS.submitProviderOffer });
  await assertPhoneVerifiedForOffer(uid, request.auth?.token?.phone_number as string | undefined);

  const jobId = text(request.data?.jobId);
  const price = Number(request.data?.price);
  const note = redactSensitiveFragments(text(request.data?.note)).text.slice(0, 500);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  if (!Number.isFinite(price) || price <= 0) throw new HttpsError('invalid-argument', 'Geçerli bir fiyat yazın.');

  const job = await readJob(jobId);
  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.providerOfferSubmit,
    isTestData: job.isTestData === true,
    testRunId: text(job.testRunId),
  });
  const provider = (await db().collection('users').doc(uid).get()).data() as Json | undefined;
  await assertUstaSuitable(uid, provider, jobId, job);

  await db().runTransaction(async (tx) => {
    const own = await ownOpenQuote(tx, jobId, uid);
    const pricing = calculateCleanzaPricing(price, undefined, { isEmergency: own.job.isEmergency === true });
    const now = adminFieldValue().serverTimestamp();
    tx.update(own.ref, {
      status: 'quoted',
      price: pricing.providerAmount,
      // For the CRM list, urgent fee included; the usta's screen never shows it.
      customerTotal: pricing.customerTotal,
      note: note || null,
      quotedAt: now,
      updatedAt: now,
    });
  });
  await notifyStaffOfEvent(
    'Ustadan fiyat geldi',
    `${text(job.title) || 'Halletsin işi'}: ${formatTl(price)} TL. CRM > İşler bölümünden bakın.`,
    { type: 'cleanza_quote', jobId },
  ).catch((error) => console.error('notifyStaffOfEvent(cleanza_quote) failed', error));
  return { ok: true, jobId };
});

export const declineCleanzaQuote = onCall({ region: 'us-central1' }, async (request) => {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  await db().runTransaction(async (tx) => {
    const own = await ownOpenQuote(tx, jobId, uid);
    const now = adminFieldValue().serverTimestamp();
    tx.update(own.ref, { status: 'declined', declinedAt: now, updatedAt: now });
  });
  return { ok: true, jobId };
});

/**
 * Staff open the chosen prices to the customer in one go (owner decision
 * 2026-12-28: the customer picks). Each becomes an ordinary pending offer, so
 * the customer's offer list and acceptOfferForJob work as for any job.
 */
export const presentCleanzaQuotes = onCall(
  { region: 'us-central1', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'emergency.reassign');

    const jobId = text(request.data?.jobId);
    const raw: unknown[] = Array.isArray(request.data?.quotes) ? request.data.quotes : [];
    const chosen = new Map(raw.map((q) => [text((q as Json)?.providerId), Number((q as Json)?.price)]));
    if (!jobId || !chosen.size || chosen.size > MAX_OPEN_QUOTE_REQUESTS || chosen.has('')) {
      throw new HttpsError('invalid-argument', 'Müşteriye sunulacak fiyatları seçin.');
    }

    const job = await readJob(jobId);
    const providerIds = [...chosen.keys()];
    for (const providerId of providerIds) {
      const provider = (await db().collection('users').doc(providerId).get()).data() as Json | undefined;
      await assertUstaSuitable(providerId, provider, jobId, job).catch((error) => {
        if (!(error instanceof HttpsError)) throw error;
        throw new HttpsError('failed-precondition', `${nameOf(provider)}: ${error.message}`);
      });
    }

    const jobRef = db().collection('jobs').doc(jobId);
    const now = adminFieldValue().serverTimestamp();
    const presented = await db().runTransaction(async (tx) => {
      const [jobSnap, quotes, offers, users, finances] = await Promise.all([
        tx.get(jobRef),
        tx.get(db().collection(CLEANZA_QUOTES).where('jobId', '==', jobId)),
        tx.get(db().collection('offers').where('jobId', '==', jobId)),
        Promise.all(providerIds.map((id) => tx.get(db().collection('users').doc(id)))),
        Promise.all(providerIds.map((id) => tx.get(db().collection('providerFinancePrivate').doc(id)))),
      ]);
      const fresh = requireOpenJob(jobSnap.data() as Json | undefined);
      const customerId = text(fresh.customerId ?? fresh.userId);
      const totals = offers.docs
        .map((d) => d.data())
        .filter((o) => o.status === 'pending')
        .map((o) => offerCustomerTotal(o, fresh))
        .filter((total): total is number => total != null);
      const offerIds: string[] = [];

      providerIds.forEach((providerId, index) => {
        const provider = (users[index].data() ?? {}) as Json;
        const name = nameOf(provider);
        const quoteDoc = quotes.docs.find((d) => d.data().providerId === providerId);
        const quote = quoteDoc?.data() as Json | undefined;
        if (!quoteDoc || text(quote?.status) !== 'quoted') {
          throw new HttpsError('failed-precondition', `${name}: sunulacak bir fiyatı yok.`);
        }
        // The usta may have changed the price while staff were looking at the list.
        if (Number(quote?.price) !== chosen.get(providerId)) {
          throw new HttpsError('aborted', `${name} fiyatını değiştirdi. Yeni fiyata bakıp tekrar sunun.`);
        }
        const activeJobId = text(provider.activeJobId);
        if (activeJobId && activeJobId !== jobId) {
          throw new HttpsError('failed-precondition', `${name}: devam eden başka bir işi var.`);
        }
        // Without an iyzico account the customer could not pay (seen 2026-10-03).
        if (!text(finances[index].data()?.subMerchantKey)) {
          throw new HttpsError(
            'failed-precondition',
            `${name}: ödeme hesabı hazır değil. Önce IBAN ve vergi bilgisini onaylayın.`,
          );
        }

        const pricing = calculateCleanzaPricing(Number(quote?.price), undefined, {
          isEmergency: fresh.isEmergency === true,
        });
        const offerRef = db().collection('offers').doc();
        offerIds.push(offerRef.id);
        totals.push(pricing.customerTotal);
        // No e-mail or phone here: the customer's app reads this document.
        tx.set(offerRef, {
          jobId,
          providerId,
          customerId,
          providerName: name,
          price: pricing.providerAmount,
          note: quote?.note ?? null,
          status: 'pending',
          offerType: CLEANZA_QUOTE_OFFER,
          createdAt: now,
          updatedAt: now,
          ...pricingFieldsForCustomer(pricing),
          providerEquipped: resolveOfferEquipmentMatch(provider.equipmentCapabilities, fresh),
          ...(provider.isTestAccount === true ? { isTestAccount: true } : {}),
        });
        tx.update(quoteDoc.ref, {
          status: 'presented',
          offerId: offerRef.id,
          presentedAt: now,
          presentedByUid: ctx.uid,
          updatedAt: now,
        });
      });

      tx.update(jobRef, {
        status: 'offer_received',
        offerStatus: 'offers_received',
        offerCount: totals.length,
        // The prices replace the site visit; the offer list stays hidden with these on.
        requiresDiscovery: false,
        discoveryRequired: false,
        visibleToDiscoveryProviders: false,
        visibleToDiscoveryOperators: false,
        discoveryStatus: adminFieldValue().delete(),
        lastStatusAt: now,
        updatedAt: now,
      });
      return { customerId, offerIds, count: totals.length, lowest: Math.min(...totals) };
    });

    await writeStaffAudit({
      eventType: 'cleanza_quotes_presented',
      targetType: 'job',
      actorUid: ctx.uid,
      jobId,
      providerIds,
      offerIds: presented.offerIds,
      isTestData: job.isTestData === true,
    });

    const copy = offersReadyCopy({ jobId, count: presented.count, lowest: presented.lowest });
    const notified = await createNotificationForUser(
      presented.customerId,
      'offerReceived',
      {
        title: copy.title,
        body: copy.body,
        relatedJobId: jobId,
        // Starts the same reminders as any other offer.
        relatedOfferId: presented.offerIds[0],
        actionRoute: EVENT_COPY.offerReceived.actionRoute,
      },
      {
        notificationId: `${presented.customerId}_offerReceived_${presented.offerIds[0]}`,
        smsOverride: copy.smsBody,
      },
    ).catch((error) => {
      console.error('CLEANZA_QUOTES_PRESENT_NOTIFY_FAILED', { jobId, error });
      return null;
    });
    await sendPushToUser(presented.customerId, copy.title, copy.body, { type: 'new_offer', jobId }).catch(
      (error) => console.error('CLEANZA_QUOTES_PRESENT_PUSH_FAILED', { jobId, error }),
    );
    return { ok: true, jobId, count: presented.count, notified: notified != null };
  },
);

/** One message for the whole list; `lowest` is what the customer pays. */
export function offersReadyCopy(input: { jobId: string; count: number; lowest: number }) {
  const amount = formatTl(input.lowest);
  const line =
    input.count === 1
      ? `İşiniz için 1 teklif hazır, toplam ${amount} TL`
      : `İşiniz için ${input.count} teklif hazır, en düşüğü toplam ${amount} TL`;
  return {
    title: 'Teklifleriniz hazır',
    body: `${line}. İnceleyip ustanızı seçin.`,
    smsBody: `Cleanza: ${line}. İnceleyip ustanızı seçin: ${customerJobLink(input.jobId)}`,
  };
}

/**
 * The job takes no more prices: the customer picked an usta, it went another
 * way, or it was cancelled. Everyone who gave a price and was not picked hears it.
 */
export async function closeCleanzaQuotes(jobId: string, job: Json): Promise<void> {
  const snap = await db().collection(CLEANZA_QUOTES).where('jobId', '==', jobId).get();
  const active = snap.docs.filter((d) => ACTIVE_QUOTE_STATUSES.has(text(d.data().status)));
  if (!active.length) return;
  const winner = text(job.acceptedProviderId ?? job.providerId);
  const cancelled = isCancelledJobStatus(job.status);
  const batch = db().batch();
  const losers: { providerId: string; round: number }[] = [];
  for (const doc of active) {
    const quote = doc.data();
    const providerId = text(quote.providerId);
    const won = !cancelled && providerId === winner;
    const priced = quote.status !== 'requested';
    if (priced && !won) losers.push({ providerId, round: Number(quote.round ?? 1) });
    batch.update(doc.ref, {
      status: won ? 'selected' : priced && !cancelled ? 'not_selected' : 'closed',
      updatedAt: adminFieldValue().serverTimestamp(),
    });
  }
  await batch.commit();
  const copy = cancelled ? QUOTE_TEXTS.jobCancelled : QUOTE_TEXTS.notSelected;
  await Promise.all(
    losers.map(({ providerId, round }) =>
      createNotificationForUser(
        providerId,
        'jobInvitation',
        {
          title: copy.title,
          body: copy.body,
          emailSubject: `Cleanza | ${copy.title}`,
          actionRoute: PROVIDER_QUOTES_ROUTE,
        },
        {
          notificationId: `${providerId}_cleanzaQuoteClosed_${jobId}_${round}`,
          smsOverride: copy.sms,
        },
      ).catch((error) => console.error('CLEANZA_QUOTE_CLOSED_NOTIFY_FAILED', { jobId, providerId, error })),
    ),
  );
}
