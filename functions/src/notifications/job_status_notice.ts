import { createCancellationRequestCase } from '../admin/crm_workspace';
import { isCancelledJobStatus } from '../marketplace/job_cancelled_statuses';
import { isProductInstallJob } from '../marketplace/product_order_core';
import { createNotificationForUser } from './notification_engine';
import { notifyStaffAlert } from './notification_triggers_helpers';
import { sendPushToUser } from './push_provider';

type Job = Record<string, unknown>;

export type JobStepNotice = {
  to: 'customer' | 'provider';
  title: string;
  body: string;
  /** Also kept in the notification list (and e-mailed where `email` is set); otherwise push only. */
  inApp?: boolean;
  email?: boolean;
};

function norm(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Who has to hear that a job moved to its next step, and what they are told.
 * No SMS is sent from here: the paid ones (offer, payment, reminder) have their
 * own senders. Product orders tell both sides themselves (product_orders.ts).
 */
export function jobStepNotices(before: Job, after: Job): JobStepNotice[] {
  const status = norm(after.status);
  if (status === norm(before.status)) return [];

  if (status === 'completed') {
    return [{ to: 'customer', title: 'İş Tamamlandı! ✅', body: 'İşiniz başarıyla tamamlandı.' }];
  }
  if (isCancelledJobStatus(status) && !isCancelledJobStatus(before.status)) {
    const list = !isProductInstallJob(after);
    return [
      {
        to: 'provider',
        title: 'İş iptal edildi',
        body: 'Bu iş iptal edildi. Yeni işlere teklif verebilirsiniz.',
        inApp: list,
        email: list,
      },
    ];
  }
  if (isProductInstallJob(after)) return [];

  switch (status) {
    case 'payment_pending':
      if (after.dispatchedToInternalTeam === true) {
        return [
          {
            to: 'provider',
            title: 'Cleanza size bir iş verdi',
            body: 'Müşteri ödeme yapınca işe başlayabilirsiniz. İşin ayrıntılarını inceleyin.',
            inApp: true,
            email: true,
          },
        ];
      }
      // The list entry, e-mail and SMS come from acceptOfferForJob.
      return norm(after.offerStatus) === 'accepted'
        ? [{ to: 'provider', title: 'Teklifiniz Kabul Edildi! 🎉', body: 'Müşteri teklifinizi kabul etti.' }]
        : [];
    case 'payment_received':
      return [
        {
          to: 'provider',
          title: 'Müşteri ödemeyi yaptı',
          body: 'Ödeme güvenle havuza alındı. İşe başlayabilirsiniz.',
        },
      ];
    case 'provider_on_the_way':
      return [{ to: 'customer', title: 'Ustanız yola çıktı', body: 'Ustanız adresinize doğru yola çıktı.' }];
    case 'provider_arrived':
      return [{ to: 'customer', title: 'Ustanız geldi', body: 'Ustanız adresinize ulaştığını bildirdi.' }];
    case 'work_started':
      return [{ to: 'customer', title: 'İş başladı', body: 'Ustanız işe başladı.' }];
    case 'work_completed':
      return [
        {
          to: 'customer',
          title: 'İşiniz onayınızı bekliyor',
          body: 'Ustanız işi bitirdiğini bildirdi. Kontrol edip onaylayın veya düzeltme isteyin.',
          inApp: true,
        },
      ];
    case 'correction_resubmitted':
      return [
        {
          to: 'customer',
          title: 'Düzeltme yapıldı',
          body: 'Ustanız istediğiniz düzeltmeyi yaptığını bildirdi. Kontrol edip onaylayın.',
          inApp: true,
          email: true,
        },
      ];
    case 'correction_required':
      return [
        {
          to: 'provider',
          title: 'Müşteri düzeltme istedi',
          body: 'Müşteri işte bir düzeltme istedi. Notunu okuyup düzeltmeyi yapın.',
          inApp: true,
          email: true,
        },
      ];
    case 'otp_pending':
      return [
        {
          to: 'provider',
          title: 'Müşteri işi onayladı',
          body: 'Müşterinin telefonuna gelen 6 haneli kodu isteyip girin; iş kapanır.',
          inApp: true,
        },
      ];
    default:
      return [];
  }
}

/** Sends the notices of one status change. Called from onJobStatusUpdated only. */
export async function notifyJobStatusStep(params: { jobId: string; before: Job; after: Job }): Promise<void> {
  const { jobId, before, after } = params;
  const status = norm(after.status);
  const uidOf = {
    customer: String(after.customerId ?? after.userId ?? '').trim(),
    provider: String(after.acceptedProviderId ?? after.providerId ?? '').trim(),
  };
  // The same step can happen twice (a second correction), so its time is part of the id.
  const step = (after.lastStatusAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;

  for (const notice of jobStepNotices(before, after)) {
    const uid = uidOf[notice.to];
    if (!uid) continue;
    if (notice.inApp) {
      await createNotificationForUser(
        uid,
        'paymentStatus',
        {
          title: notice.title,
          body: notice.body,
          emailSubject: `Cleanza Company | ${notice.title}`,
          relatedJobId: jobId,
          actionRoute: notice.to === 'provider' ? '/provider_job_detail' : '/job_detail',
        },
        {
          notificationId: `${uid}_${status}_${jobId}_${step}`,
          channelAllowlist: notice.email ? ['inApp', 'email'] : ['inApp'],
        },
      ).catch((error) => console.error('JOB_STEP_NOTICE_FAILED', { jobId, status, error }));
    }
    await sendPushToUser(uid, notice.title, notice.body, { type: 'job_status', jobId, status });
  }

  if (status === 'customer_cancel_requested' && norm(before.status) !== status && after.isTestData !== true) {
    const isNew = await notifyStaffAlert({
      dedupeKey: `cancel_request_${jobId}_${step}`,
      title: 'Ödemesi alınmış işte iptal talebi',
      body: `Müşteri iptal istedi (iş ${jobId}). İşi inceleyip iadeye karar verin; ayrıntı CRM destek kaydında.`,
    });
    if (isNew) await createCancellationRequestCase(jobId, after);
  }
}
