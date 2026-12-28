import {
  createNotificationForUser,
} from './notification_engine';
import { EVENT_COPY } from './event_catalog';
import { offerReceivedCopy } from './offer_received_copy';
import { NotificationEventKey } from './notification_types';
import * as admin from 'firebase-admin';
import { getNotifiableStaffUids, notifyStaffOfEvent } from './staff_alert';

/** Customer job-created notifications are suppressed (noise reduction). */
export async function notifyJobCreated(params: {
  customerId: string;
  jobId: string;
}) {
  console.log('NOTIFY_JOB_CREATED_SUPPRESSED', params);
}

export async function notifyOfferReceived(params: {
  customerId: string;
  jobId: string;
  offerId: string;
  offer: Record<string, unknown>;
  job: Record<string, unknown> | null | undefined;
}): Promise<string | null> {
  const copy = offerReceivedCopy(params);
  return createNotificationForUser(params.customerId, 'offerReceived', {
    title: copy.title,
    body: copy.body,
    relatedJobId: params.jobId,
    relatedOfferId: params.offerId,
    actionRoute: EVENT_COPY.offerReceived.actionRoute,
  }, {
    notificationId: `${params.customerId}_offerReceived_${params.offerId}`,
    smsOverride: copy.smsBody,
  });
}

export async function notifyOfferAccepted(params: {
  providerId: string;
  jobId: string;
  offerId?: string;
}) {
  const copy = EVENT_COPY.offerAccepted;
  await createNotificationForUser(params.providerId, 'offerAccepted', {
    title: copy.title,
    body: copy.body,
    relatedJobId: params.jobId,
    relatedOfferId: params.offerId,
    actionRoute: copy.actionRoute,
  }, {
    // Sent when the customer accepts; the payment that follows must not send it again.
    notificationId: `${params.providerId}_offerAccepted_${params.offerId || params.jobId}`,
  });
}

export async function notifyJobStatusChanged(params: {
  userId: string;
  jobId: string;
  newStatus?: string;
}) {
  console.log('NOTIFY_JOB_STATUS_CHANGED_SUPPRESSED', params);
}

export async function notifyMessageReceived(params: {
  receiverId: string;
  chatId: string;
}) {
  const copy = EVENT_COPY.messageReceived;
  await createNotificationForUser(params.receiverId, 'messageReceived', {
    title: copy.title,
    body: copy.body,
    relatedChatId: params.chatId,
    actionRoute: copy.actionRoute,
  });
}

export async function notifyProviderApplicationStatus(params: {
  providerId: string;
}) {
  const copy = EVENT_COPY.providerApplicationStatus;
  await createNotificationForUser(params.providerId, 'providerApplicationStatus', {
    title: copy.title,
    body: copy.body,
    actionRoute: copy.actionRoute,
  });
}

export async function notifyPaymentStatus(params: {
  customerId: string;
  jobId: string;
  paymentId?: string;
}) {
  const copy = EVENT_COPY.paymentStatus;
  await createNotificationForUser(params.customerId, 'paymentStatus', {
    title: copy.title,
    body: copy.body,
    relatedJobId: params.jobId,
    relatedPaymentId: params.paymentId,
    actionRoute: copy.actionRoute,
  });
}

/**
 * At most one of these per provider per UTC day — a customer can retry a
 * blocked checkout several times in a row (observed: two attempts 11s
 * apart), and createNotificationForUser's notificationId dedup (it no-ops
 * if that doc already exists) turns that into a single notification instead
 * of spamming the usta once per failed attempt.
 */
export async function notifyFinanceProfileIncomplete(params: {
  providerId: string;
}) {
  const copy = EVENT_COPY.financeProfileIncomplete;
  const day = new Date().toISOString().slice(0, 10);
  await createNotificationForUser(
    params.providerId,
    'financeProfileIncomplete',
    {
      title: copy.title,
      body: copy.body,
      actionRoute: copy.actionRoute,
    },
    { notificationId: `${params.providerId}_financeProfileIncomplete_${day}` },
  );
}

/** Active CRM staff plus every admin/super_admin account (the owner may have no staff doc). */
async function paymentAlertStaffUids(): Promise<string[]> {
  const uids = new Set<string>(await getNotifiableStaffUids().catch(() => []));
  const admins = await admin
    .firestore()
    .collection('users')
    .where('role', 'in', ['admin', 'super_admin'])
    .limit(20)
    .get()
    .catch(() => null);
  admins?.docs.forEach((doc) => uids.add(doc.id));
  return [...uids];
}

/**
 * Operational alert for staff (in-app + push), sent at most once per
 * `dedupeKey` - the marker doc is created atomically, so a repeated scheduler
 * run never re-notifies for the same problem on the same day.
 * Returns false when the alert was already sent.
 */
export async function notifyStaffAlert(params: {
  dedupeKey: string;
  title: string;
  body: string;
}): Promise<boolean> {
  try {
    await admin
      .firestore()
      .collection('systemHealthAlerts')
      .doc(params.dedupeKey)
      .create({ title: params.title, body: params.body, createdAt: admin.firestore.FieldValue.serverTimestamp() });
  } catch (error) {
    const code = (error as { code?: number | string }).code;
    if (code === 6 || code === 'already-exists') return false;
    throw error;
  }
  const staffUids = await paymentAlertStaffUids();
  await Promise.all(
    staffUids.map((uid) =>
      createNotificationForUser(
        uid,
        'paymentStatus',
        { title: params.title, body: params.body, actionRoute: '/crm/dashboard' },
        { notificationId: `${params.dedupeKey}_${uid}`, channelAllowlist: ['inApp'] },
      ).catch((error) =>
        console.error('STAFF_ALERT_INAPP_FAILED', {
          uid,
          message: error instanceof Error ? error.message : String(error),
        }),
      ),
    ),
  );
  await notifyStaffOfEvent(params.title, params.body, { type: 'system_health' });
  return true;
}

/**
 * A customer payment has just been verified and held. Tells all three sides
 * (customer, usta, staff) once; every send is best-effort so a notification
 * problem can never undo or fail the already-verified payment. Notification ids
 * are per payment, so a callback replay cannot notify twice.
 */
export async function notifyPaymentReceived(params: {
  paymentId: string;
  jobId: string;
  customerId: string;
  providerId: string;
  grossAmount: number;
  jobTitle?: string;
}): Promise<void> {
  const { paymentId, jobId, customerId, providerId, grossAmount, jobTitle } = params;
  const amountText = `${grossAmount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
  const title = jobTitle?.trim() || 'İş';
  const safe = async (label: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (error) {
      console.error('PAYMENT_RECEIVED_NOTIFY_FAILED', {
        label,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  await safe('customer', () =>
    createNotificationForUser(
      customerId,
      'paymentStatus',
      {
        title: 'Ödemeniz alındı',
        body: `${title} için ${amountText} ödemeniz güvenle alındı. Ustanız işe başlayacak.`,
        relatedJobId: jobId,
        relatedPaymentId: paymentId,
        actionRoute: '/job_detail',
      },
      { notificationId: `${paymentId}_paid_customer` },
    ),
  );

  await safe('provider', () =>
    createNotificationForUser(
      providerId,
      'paymentStatus',
      {
        title: 'Müşteri ödemeyi yaptı',
        body: `${title} için ödeme güvenle havuza alındı. İşe başlayabilirsiniz.`,
        relatedJobId: jobId,
        relatedPaymentId: paymentId,
        actionRoute: '/provider_job_detail',
      },
      { notificationId: `${paymentId}_paid_provider` },
    ),
  );

  await safe('staff', async () => {
    const staffUids = await paymentAlertStaffUids();
    await Promise.all(
      staffUids.map((uid) =>
        createNotificationForUser(
          uid,
          'paymentStatus',
          {
            title: 'Yeni ödeme alındı',
            body: `${title} • ${amountText} • iş ${jobId}. Usta atamasını ve takibi CRM'den yapın.`,
            relatedJobId: jobId,
            relatedPaymentId: paymentId,
            actionRoute: '/crm/dashboard',
          },
          { notificationId: `${paymentId}_paid_staff_${uid}`, channelAllowlist: ['inApp'] },
        ).catch((error) =>
          console.error('PAYMENT_RECEIVED_STAFF_INAPP_FAILED', {
            uid,
            message: error instanceof Error ? error.message : String(error),
          }),
        ),
      ),
    );
    await notifyStaffOfEvent('Yeni ödeme alındı', `${title} • ${amountText}`, { jobId, type: 'payment_received' });
  });
}

/**
 * iyzico confirmed a payment for a job the customer had already cancelled.
 * Staff always hear about it; when the automatic refund failed they must do it
 * by hand, so the text says so.
 */
export async function notifyLatePaymentRefund(params: {
  paymentId: string;
  jobId: string;
  customerId: string;
  refunded: boolean;
}): Promise<void> {
  const { paymentId, jobId, customerId, refunded } = params;
  await notifyStaffAlert({
    dedupeKey: `late_payment_${paymentId}_${refunded ? 'refunded' : 'failed'}`,
    title: refunded ? 'İptal edilen işe ödeme geldi, iade edildi' : 'ACİL: iptal edilen işin ödemesi iade edilemedi',
    body: refunded
      ? `İş ${jobId} iptal edilmişti; ödeme otomatik iade edildi. Yapmanız gereken bir şey yok.`
      : `İş ${jobId} iptal edilmişti ama ödeme geldi ve otomatik iade olmadı. iyzico panelinden iade edin (ödeme ${paymentId}).`,
  });
  if (!refunded || !customerId) return;
  await createNotificationForUser(
    customerId,
    'paymentStatus',
    {
      title: 'Ödemeniz iade edildi',
      body: 'İptal ettiğiniz iş için alınan ödeme iade edildi. Tutarın kartınıza yansıma süresi bankanıza bağlıdır.',
      emailSubject: 'Cleanza Company | Ödemeniz iade edildi',
      relatedJobId: jobId,
      relatedPaymentId: paymentId,
      actionRoute: '/job_detail',
    },
    { notificationId: `${paymentId}_late_refund_customer`, channelAllowlist: ['inApp', 'email'] },
  );
}

/**
 * Gentle, in-app-only nudge for ustas paid through gider pusulası to consider
 * forming a company (so they invoice with their own KDV). Rate limited by the
 * notification id: one introduction ever, then at most one reminder a month,
 * and only right after a voucher was actually issued for them.
 */
export async function notifyProviderCompanyNudge(params: {
  providerId: string;
  kind: 'intro' | 'voucher';
}): Promise<void> {
  const copy = EVENT_COPY.providerBusinessTip;
  const month = new Date().toISOString().slice(0, 7);
  const body =
    params.kind === 'voucher'
      ? 'Bu işin için gider pusulası düzenlendi. Şahıs şirketi açıp fatura ' +
        'kesersen KDV hesabı sende kalır. Karar vermeden önce mali müşavirinle ' +
        'görüş; hazır olduğunda şirket bilgilerini Vergi Ayarları\'ndan ekleyebilirsin.'
      : copy.body;
  await createNotificationForUser(
    params.providerId,
    'providerBusinessTip',
    { title: copy.title, body, actionRoute: copy.actionRoute },
    {
      notificationId:
        params.kind === 'intro'
          ? `${params.providerId}_companyNudge_intro`
          : `${params.providerId}_companyNudge_${month}`,
      channelAllowlist: ['inApp'],
    },
  );
}

export type { NotificationEventKey };
