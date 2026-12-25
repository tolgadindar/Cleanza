/**
 * Meta Conversions API (server-side) — corroborates the browser Pixel
 * (web/index.html `cleanzaMetaXxx` functions) so iOS/ad-blocker/consent-
 * timing loss doesn't zero out measured conversions. Each call carries the
 * SAME `event_id` the browser Pixel used for the matching event, so Meta
 * deduplicates the pair instead of double-counting.
 *
 * No auth required — the browser fires this right after an anonymous usta
 * ad-lead Pixel event too (see analytics_service.dart), same as
 * provider_quick_lead.ts's public, App-Check-protected callable.
 */
import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { resolveClientIp } from '../payments/payment_helpers';

export const META_CAPI_ACCESS_TOKEN = defineSecret('META_CAPI_ACCESS_TOKEN');

// Same Pixel ID already public in web/index.html's page source — not a secret.
const META_PIXEL_ID = '2168595740419823';
const META_GRAPH_VERSION = 'v21.0';

// Must match the event names the browser Pixel actually fires in web/index.html.
const ALLOWED_EVENT_NAMES = new Set(['CompleteRegistration', 'Lead', 'JobCreated', 'Purchase']);

/**
 * A purchase is reported only for the caller's own paid product order (the
 * event id is the order id), with the amount read here, never from the browser.
 */
async function paidOrderTotal(uid: string | undefined, orderId: string): Promise<number | null> {
  if (!uid || !/^[A-Za-z0-9_-]{12,64}$/.test(orderId)) return null;
  const db = admin.firestore();
  const job = (await db.collection('jobs').doc(orderId).get()).data();
  if (!job || job.customerId !== uid || job.jobKind !== 'product_install') return null;
  if (job.isPaid !== true || job.isTestData === true) return null;
  const summary = await db.collection('productOrderPrivate').doc(orderId).collection('customer').doc('summary').get();
  const total = Number(summary.data()?.customerTotal);
  return total > 0 ? total : null;
}

function clean(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * event_source_url goes to Meta together with IP + user-agent, so it must not
 * carry campaign/click identifiers (utm_*, fbclid, gclid …) or any other query
 * string. Keeps origin + path + the Flutter hash route (without a query part
 * inside the hash). Non-https / unparsable input yields null (field omitted).
 */
export function sanitizeEventSourceUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return null;
    const hashRoute = url.hash.split('?')[0];
    return `${url.origin}${url.pathname}${hashRoute}`;
  } catch {
    return null;
  }
}

export type MetaCapiSendResult = {
  status: 'sent' | 'failed' | 'config_missing';
  reason?: string;
};

function readAccessToken(): string | null {
  const token = (process.env.META_CAPI_ACCESS_TOKEN ?? '').trim();
  return token.length > 0 ? token : null;
}

export async function sendMetaCapiEvent(params: {
  eventName: string;
  eventId: string;
  eventSourceUrl: string | null;
  fbp: string | null;
  fbc: string | null;
  clientIp: string | null;
  clientUserAgent: string | null;
  /** Amount in Turkish lira, for Purchase. */
  value?: number;
}): Promise<MetaCapiSendResult> {
  const accessToken = readAccessToken();
  if (!accessToken) {
    console.log('META_CAPI_CONFIG_MISSING', { eventName: params.eventName });
    return { status: 'config_missing', reason: 'meta_capi_access_token_not_configured' };
  }

  // Defence in depth: every caller gets the sanitised URL, not just the callable.
  const eventSourceUrl = sanitizeEventSourceUrl(params.eventSourceUrl);

  const userData: Record<string, string> = {};
  if (params.fbp) userData.fbp = params.fbp;
  if (params.fbc) userData.fbc = params.fbc;
  if (params.clientIp) userData.client_ip_address = params.clientIp;
  if (params.clientUserAgent) userData.client_user_agent = params.clientUserAgent;

  const payload = {
    data: [
      {
        event_name: params.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: params.eventId,
        action_source: 'website',
        ...(eventSourceUrl ? { event_source_url: eventSourceUrl } : {}),
        user_data: userData,
        ...(params.value ? { custom_data: { value: params.value, currency: 'TRY' } } : {}),
      },
    ],
  };

  try {
    const response = await fetch(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${META_PIXEL_ID}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.log('META_CAPI_SEND_FAILED', {
        eventName: params.eventName,
        httpStatus: response.status,
        errText: errText.slice(0, 300),
      });
      return { status: 'failed', reason: `http_${response.status}` };
    }
    console.log('META_CAPI_SEND_SUCCESS', { eventName: params.eventName, eventId: params.eventId });
    return { status: 'sent' };
  } catch (error) {
    console.log('META_CAPI_NETWORK_ERROR', {
      eventName: params.eventName,
      error: error instanceof Error ? error.message : String(error),
    });
    return { status: 'failed', reason: 'network_error' };
  }
}

export async function trackMetaServerEventHandler(request: CallableRequest) {
  const eventName = clean(request.data?.eventName, 60);
  const eventId = clean(request.data?.eventId, 120);
  if (!eventName || !ALLOWED_EVENT_NAMES.has(eventName) || !eventId) {
    throw new HttpsError('invalid-argument', 'Geçersiz event');
  }

  // Consent gate (server side). Consent lives in the visitor's browser, so the
  // server cannot look it up; the client must attest it explicitly. A missing
  // or non-true flag means NO outbound Meta call and no IP/UA/cookie handling.
  // Honest limit: a hand-crafted request can still lie — this closes the
  // "any anonymous call forwards IP+UA to Meta" hole, it is not proof of consent.
  if (request.data?.consentGranted !== true) {
    return { status: 'consent_missing' as const };
  }

  let value: number | undefined;
  if (eventName === 'Purchase') {
    const total = await paidOrderTotal(request.auth?.uid, eventId);
    if (total == null) return { status: 'not_a_paid_order' as const };
    value = total;
  }

  const eventSourceUrl = sanitizeEventSourceUrl(clean(request.data?.eventSourceUrl, 300));
  const fbp = clean(request.data?.fbp, 120);
  const fbc = clean(request.data?.fbc, 120);
  const clientUserAgent = clean(request.rawRequest?.headers?.['user-agent'] as string | undefined, 300);
  const clientIp = clean(resolveClientIp(request.rawRequest), 64);

  const result = await sendMetaCapiEvent({
    eventName,
    eventId,
    eventSourceUrl,
    fbp,
    fbc,
    clientIp,
    clientUserAgent,
    value,
  });

  // A failed ad delivery does not invalidate a purchase verified above.
  return { status: result.status, ...(value === undefined ? {} : { verifiedPaidTotal: value }) };
}

export const trackMetaServerEvent = onCall(
  { secrets: [META_CAPI_ACCESS_TOKEN] },
  trackMetaServerEventHandler,
);
