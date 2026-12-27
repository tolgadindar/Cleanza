/**
 * "Cayma bildir" (ürün + montaj, Mesafeli Sözleşmeler Yönetmeliği). Montajdan
 * önce "Siparişi iptal et" tam iade yapar; bu kayıt montajdan sonrası içindir.
 *
 * Bildirim kaydedilir ve alıcıya hemen teyit edilir. Henüz satıcıya
 * aktarılmamış para bekletilir; aktarılmışsa satıcıdan geri alınır (satıcı
 * şartları). İade, ürün satıcıya dönünce ekip tarafından elle yapılır.
 */
import { randomUUID } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { LegalCompanyConfig as company } from '../config/legal_company_config';
import { sendEmailNotification } from '../notifications/email_provider';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { sendPushToUser } from '../notifications/push_provider';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { applyProviderReleaseHoldInternal } from './dispute_system';
import { trDate, trMoney, withdrawalReceiptEmail, withdrawalSellerText } from './product_buyer_messages';
import {
  endOfIstanbulDayAfter,
  isCancelInProgress,
  isProductInstallJob,
  productOrderStage,
} from './product_order_core';
import { resolveLeadAlertRecipient } from './provider_quick_lead';
import { InstallationMode, withdrawalSettlement } from './product_installation';

type Json = Record<string, unknown>;
const db = () => adminFirestore();
const text = (value: unknown) => String(value ?? '').trim();
const millis = (value: unknown) => (value as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;

/** Teslimden (montaj günü) sonra cayma süresi. */
export const WITHDRAWAL_WINDOW_DAYS = 14;
/** Satıcının bildirimden sonra ürünü geri alma süresi. */
export const TAKE_BACK_DAYS = 14;

export type WithdrawalCheck = 'ok' | 'stage' | 'expired';

export function checkWithdrawal(input: { stage: string; deliveredAtMs: number; nowMs: number }): WithdrawalCheck {
  if (input.stage !== 'installed' && input.stage !== 'completed') return 'stage';
  if (!input.deliveredAtMs) return 'stage';
  return input.nowMs <= endOfIstanbulDayAfter(input.deliveredAtMs, WITHDRAWAL_WINDOW_DAYS) ? 'ok' : 'expired';
}

export type WithdrawalPaymentState = 'held' | 'released' | 'none' | 'failed';

/** Para hâlâ Cleanza'da bekliyorsa satıcıya gitmesin. */
async function holdUnreleasedPayment(
  jobId: string,
  job: Json,
  uid: string,
  applyHold: typeof applyProviderReleaseHoldInternal,
): Promise<WithdrawalPaymentState> {
  const paymentId = text(job.paymentIntentId);
  if (!paymentId) return 'none';
  const state = text((await db().collection('payments').doc(paymentId).get()).data()?.state);
  if (state === 'release_pending' || state === 'provider_release_approved') return 'released';
  if (state !== 'paid_held') return 'none';
  await applyHold({
    jobId,
    paymentId,
    providerId: text(job.acceptedProviderId),
    reason: 'finance_review',
    reasonText: 'Ürün siparişinde müşteri cayma bildirdi.',
    environment: job.isTestData === true ? 'sandbox' : 'live',
    testRunId: text(job.testRunId) || undefined,
    actorId: uid,
    correlationId: randomUUID(),
  });
  return 'held';
}

const PAYMENT_STATE_NOTE: Record<WithdrawalPaymentState, string> = {
  held: 'Satıcıya aktarım durduruldu (finans beklemesi).',
  released: 'Para satıcıya aktarılmış: aşağıdaki tutar satıcıdan geri alınacak.',
  none: 'Bekleyen iyzico aktarımı yok.',
  failed: 'DİKKAT: satıcıya aktarım durdurulamadı, elle kontrol edin.',
};

const SALE_NOTE: Record<InstallationMode, string> = {
  included: 'Satış şekli: montaj dahil tek fiyat.',
  separate: 'Satış şekli: montaj ayrı hizmet, müşteri onayladı.',
  none: 'Satış şekli: montajsız, müşteri ürünü teslim aldı.',
};

export async function recordProductWithdrawal(
  uid: string,
  jobId: string,
  deps: {
    sendEmail?: typeof sendEmailNotification;
    applyHold?: typeof applyProviderReleaseHoldInternal;
    nowMs?: number;
  } = {},
) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(jobId)) throw new HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
  const nowMs = deps.nowMs ?? Date.now();
  const sendEmail = deps.sendEmail ?? sendEmailNotification;
  const jobRef = db().collection('jobs').doc(jobId);
  const { job, noticeAtMs, idempotent } = await db().runTransaction(async (tx) => {
    const job = ((await tx.get(jobRef)).data() ?? {}) as Json;
    if (!isProductInstallJob(job) || text(job.customerId) !== uid) {
      throw new HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    }
    const order = (job.productOrder ?? {}) as Json;
    const existing = millis((order.withdrawal as Json | undefined)?.noticeAt);
    if (existing) return { job, noticeAtMs: existing, idempotent: true };
    if (isCancelInProgress(job, nowMs)) {
      throw new HttpsError('failed-precondition', 'Bu siparişte iptal ve iade işlemi sürüyor.');
    }
    const check = checkWithdrawal({
      stage: productOrderStage(job),
      deliveredAtMs: millis(order.installedAt) || millis(order.completedAt),
      nowMs,
    });
    if (check === 'stage') {
      throw new HttpsError(
        'failed-precondition',
        'Cayma bildirimi montajdan sonra yapılır. Montajdan önce "Siparişi iptal et" düğmesini kullanın.',
      );
    }
    if (check === 'expired') {
      throw new HttpsError(
        'failed-precondition',
        `Teslimden sonraki 14 günlük cayma süresi doldu. Bir sorun varsa ${company.legalEmail} adresine yazın.`,
      );
    }
    tx.set(
      jobRef,
      {
        productOrder: { withdrawal: { noticeAt: Timestamp.fromMillis(nowMs), byUid: uid, channel: 'order_page' } },
        updatedAt: adminFieldValue().serverTimestamp(),
      },
      { merge: true },
    );
    return { job, noticeAtMs: nowMs, idempotent: false };
  });

  const takeBackByMs = endOfIstanbulDayAfter(noticeAtMs, TAKE_BACK_DAYS);
  const receipt = { ok: true as const, orderNo: jobId, noticeAtMs, takeBackByMs, idempotent };
  if (idempotent) return { ...receipt, emailed: false };

  const title = text(job.title) || 'Ürün siparişi';
  const sellerId = text(job.acceptedProviderId);
  const isTestData = job.isTestData === true;
  const logFailure = (step: string) => (error: unknown) =>
    console.error('PRODUCT_WITHDRAWAL_STEP_FAILED', { jobId, step, error: String(error) });

  const summary = await db().collection('productOrderPrivate').doc(jobId).collection('customer').doc('summary').get();
  const customerTotal = Number(summary.data()?.customerTotal ?? 0);
  const settlement = withdrawalSettlement(job, customerTotal);

  const applyHold = deps.applyHold ?? applyProviderReleaseHoldInternal;
  const payment = await holdUnreleasedPayment(jobId, job, uid, applyHold).catch((error) => {
    logFailure('hold')(error);
    return 'failed' as const;
  });

  let emailed = false;
  if (!isTestData) {
    const toEmail = text((await db().collection('users').doc(uid).get()).data()?.email);
    if (toEmail) {
      const mail = withdrawalReceiptEmail({ orderNo: jobId, title, noticeAtMs, takeBackByMs, settlement });
      emailed = await sendEmail({ toEmail, ...mail })
        .then((r) => r.status === 'sent')
        .catch((error) => {
          logFailure('customer_email')(error);
          return false;
        });
    }
  }

  const seller = withdrawalSellerText({ title, takeBackByMs, settlement });
  await Promise.all([
    createNotificationForUser(
      uid,
      'paymentStatus',
      {
        title: 'Cayma bildiriminiz alındı',
        body: `${title}: bildiriminiz ${trDate(noticeAtMs)} tarihinde alındı ve satıcıya iletildi.`,
        relatedJobId: jobId,
        actionRoute: '/my_product_orders',
      },
      // Teyit e-postası yukarıda ayrıca gider.
      { notificationId: `${jobId}_product_withdrawal_customer`, channelAllowlist: ['inApp'] },
    ).catch(logFailure('customer_notification')),
    sellerId
      ? createNotificationForUser(
          sellerId,
          'paymentStatus',
          { ...seller, relatedJobId: jobId, actionRoute: '/provider_product_orders' },
          // SMS yok: yeni bir SMS metni sahibin onayını ister.
          { notificationId: `${jobId}_product_withdrawal_seller`, channelAllowlist: ['inApp', 'email'] },
        ).catch(logFailure('seller_notification'))
      : null,
    sellerId
      ? sendPushToUser(sellerId, seller.title, seller.body, { jobId, type: 'product_order' }).catch(
          logFailure('seller_push'),
        )
      : null,
    notifyStaffOfEvent('Ürün siparişinde cayma bildirimi', title, { type: 'product_order', jobId }).catch(
      logFailure('staff_push'),
    ),
    isTestData
      ? null
      : resolveLeadAlertRecipient()
          .then((toEmail) =>
            sendEmail({
              toEmail,
              subject: `Cleanza: Cayma bildirimi (${jobId})`,
              body: [
                `${title} siparişinde müşteri cayma bildirdi.`,
                `Sipariş no: ${jobId}`,
                `Bildirim: ${trDate(noticeAtMs)}. Satıcının ürünü geri alma sınırı: ${trDate(takeBackByMs)}.`,
                PAYMENT_STATE_NOTE[payment],
                SALE_NOTE[settlement.mode],
                `Müşteri vazgeçtiyse: müşteriye iade ${trMoney(settlement.customerRefund)}, satıcıda kalan montaj ücreti ${trMoney(settlement.installFeeKept)}, satıcının geri ödeyeceği ${trMoney(settlement.sellerRepays)}.`,
                settlement.mode === 'separate' && settlement.installFeeKept === 0
                  ? 'DİKKAT: montaj fotoğrafı yok, montaj ücreti satıcıda kalmaz.'
                  : '',
                `Ürün ayıplı veya yanlışsa ya da montaj hatalıysa müşteriye ödemesinin tamamı (${trMoney(customerTotal)}) iade edilir. İadeden önce montaj fotoğrafına ve müşterinin yazdıklarına bakın.`,
                'Müşteri iadesi elle yapılır: ürün satıcıya teslim edildikten sonra en geç 14 gün içinde.',
              ].filter(Boolean).join('\n'),
            }),
          )
          .catch(logFailure('staff_email')),
  ]);
  return { ...receipt, emailed };
}

export const declareProductWithdrawal = onCall(
  { enforceAppCheck: true, secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
    return recordProductWithdrawal(uid, text(request.data?.jobId));
  },
);
