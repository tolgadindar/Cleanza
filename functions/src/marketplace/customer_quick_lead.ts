/**
 * Anonymous, SMS-free "Cleanza Halletsin" request for the Müşteri ad funnel:
 * ad click -> service + phone -> CRM "Müşteriler" tab, where a human calls,
 * finds the usta and presents the price. Deliberately NOT a job: no job
 * document, no account and no usta visibility — createCustomerJobRequest stays
 * the only job creation path.
 *
 * 2026-11-30: ad traffic reached the 15-category picker + 7-step wizard and no
 * customer got as far as the SMS step.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { isValidTurkishMobileE164, normalizePhoneE164 } from '../identity/phone_verification_core';
import { sendEmailNotification } from '../notifications/email_provider';
import { NOTIFICATION_EMAIL_SECRETS } from '../notifications/notification_secrets';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { resolveLeadAlertRecipient, sanitizeAttribution } from './provider_quick_lead';

const db = () => adminFirestore();

export const CUSTOMER_QUICK_LEADS_COLLECTION = 'customer_quick_leads';

/** Open ('new') requests one phone may hold before further ones are ignored. */
export const MAX_OPEN_LEADS_PER_PHONE = 5;

const CATEGORY_MAX = 40;
const NAME_MAX = 120;
const NOTE_MAX = 500;
const ALERT_TIMEOUT_MS = 5000;

/** Canonical category labels come from the app; the backend only bounds them. */
export function sanitizeCategory(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^\p{L}\p{N} /\-.]/gu, '').trim().slice(0, CATEGORY_MAX);
}

/** Free text typed by an anonymous visitor: no control characters, bounded. */
export function sanitizeFreeText(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);
}

export function buildCustomerLeadAlertEmail(params: {
  category: string;
  phone: string;
  fullName: string;
  note: string;
  attribution: Record<string, string> | null;
}): { subject: string; body: string } {
  const digits = params.phone.replace(/\D/g, '');
  const campaign = params.attribution?.utm_campaign ?? 'bilinmiyor';
  const source = params.attribution?.utm_source ?? 'bilinmiyor';
  return {
    subject: `Yeni müşteri talebi: ${params.category}`,
    body: [
      '"Cleanza Halletsin" formundan yeni bir müşteri talebi geldi. Soğumadan arayın.',
      '',
      `Hizmet: ${params.category}`,
      `Telefon: ${params.phone}`,
      `Ad soyad: ${params.fullName || 'belirtmedi'}`,
      `Not: ${params.note || 'yok'}`,
      `WhatsApp: https://wa.me/${digits}`,
      `Kaynak: ${source} / kampanya: ${campaign}`,
      '',
      'CRM > Müşteriler sekmesinde "Halletsin talepleri" altında görünür.',
    ].join('\n'),
  };
}

async function emailTeam(params: Parameters<typeof buildCustomerLeadAlertEmail>[0]): Promise<void> {
  try {
    const toEmail = await resolveLeadAlertRecipient();
    const { subject, body } = buildCustomerLeadAlertEmail(params);
    const result = await Promise.race([
      sendEmailNotification({ toEmail, subject, body }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), ALERT_TIMEOUT_MS)),
    ]);
    if (!result || result.status !== 'sent') {
      console.error('CUSTOMER_QUICK_LEAD_ALERT_NOT_SENT', {
        status: result ? result.status : 'timeout',
      });
    }
  } catch (error) {
    console.error('CUSTOMER_QUICK_LEAD_ALERT_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

async function pushTeam(leadId: string, category: string, fullName: string): Promise<void> {
  try {
    await Promise.race([
      notifyStaffOfEvent(
        'Yeni müşteri talebi',
        fullName ? `${category} • ${fullName}` : category,
        { type: 'customer_quick_lead', leadId },
      ),
      new Promise<void>((resolve) => setTimeout(resolve, ALERT_TIMEOUT_MS)),
    ]);
  } catch (error) {
    console.error('CUSTOMER_QUICK_LEAD_PUSH_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function submitCustomerQuickLeadHandler(request: CallableRequest) {
  const category = sanitizeCategory(request.data?.category);
  const phone = normalizePhoneE164(request.data?.phone);

  if (!category) {
    throw new HttpsError('invalid-argument', 'Lütfen bir hizmet seçin.');
  }
  if (!phone || !isValidTurkishMobileE164(phone)) {
    throw new HttpsError('invalid-argument', 'Geçerli bir telefon numarası girin.');
  }

  const fullName = sanitizeFreeText(request.data?.fullName, NAME_MAX);
  const note = sanitizeFreeText(request.data?.note, NOTE_MAX);

  const col = db().collection(CUSTOMER_QUICK_LEADS_COLLECTION);
  const open = (await col.where('phone', '==', phone).limit(50).get()).docs.filter(
    (doc) => doc.data().status === 'new',
  );

  // Double-tap / retry for the same service: keep one row, fill the gaps only.
  const same = open.find((doc) => doc.data().category === category);
  if (same) {
    const current = same.data();
    const patch: Record<string, unknown> = {};
    if (fullName && !current.fullName) patch.fullName = fullName;
    if (note && !current.note) patch.note = note;
    if (Object.keys(patch).length > 0) await same.ref.update(patch);
    return { leadId: same.id, duplicate: true };
  }
  if (open.length >= MAX_OPEN_LEADS_PER_PHONE) {
    return { leadId: open[0].id, duplicate: true };
  }

  const attribution = sanitizeAttribution(request.data?.attribution);
  const ref = await col.add({
    category,
    phone,
    status: 'new',
    ...(fullName ? { fullName } : {}),
    ...(note ? { note } : {}),
    ...(attribution ? { attribution } : {}),
    createdAt: new Date(),
  });

  await Promise.all([
    emailTeam({ category, phone, fullName, note, attribution }),
    pushTeam(ref.id, category, fullName),
  ]);

  return { leadId: ref.id, duplicate: false };
}

// Public endpoint: maxInstances bounds the cost of a flood.
export const submitCustomerQuickLead = onCall(
  { secrets: [...NOTIFICATION_EMAIL_SECRETS], maxInstances: 5 },
  submitCustomerQuickLeadHandler,
);
