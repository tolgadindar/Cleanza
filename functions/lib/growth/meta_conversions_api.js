"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trackMetaServerEvent = exports.META_CAPI_ACCESS_TOKEN = void 0;
exports.sendMetaCapiEvent = sendMetaCapiEvent;
exports.trackMetaServerEventHandler = trackMetaServerEventHandler;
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
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const payment_helpers_1 = require("../payments/payment_helpers");
exports.META_CAPI_ACCESS_TOKEN = (0, params_1.defineSecret)('META_CAPI_ACCESS_TOKEN');
// Same Pixel ID already public in web/index.html's page source — not a secret.
const META_PIXEL_ID = '2168595740419823';
const META_GRAPH_VERSION = 'v21.0';
// Must match the event names the browser Pixel actually fires in web/index.html.
const ALLOWED_EVENT_NAMES = new Set(['CompleteRegistration', 'Lead', 'JobCreated']);
function clean(value, maxLen) {
    if (typeof value !== 'string')
        return null;
    const trimmed = value.trim().slice(0, maxLen);
    return trimmed.length > 0 ? trimmed : null;
}
function readAccessToken() {
    const token = (process.env.META_CAPI_ACCESS_TOKEN ?? '').trim();
    return token.length > 0 ? token : null;
}
async function sendMetaCapiEvent(params) {
    const accessToken = readAccessToken();
    if (!accessToken) {
        console.log('META_CAPI_CONFIG_MISSING', { eventName: params.eventName });
        return { status: 'config_missing', reason: 'meta_capi_access_token_not_configured' };
    }
    const userData = {};
    if (params.fbp)
        userData.fbp = params.fbp;
    if (params.fbc)
        userData.fbc = params.fbc;
    if (params.clientIp)
        userData.client_ip_address = params.clientIp;
    if (params.clientUserAgent)
        userData.client_user_agent = params.clientUserAgent;
    const payload = {
        data: [
            {
                event_name: params.eventName,
                event_time: Math.floor(Date.now() / 1000),
                event_id: params.eventId,
                action_source: 'website',
                ...(params.eventSourceUrl ? { event_source_url: params.eventSourceUrl } : {}),
                user_data: userData,
            },
        ],
    };
    try {
        const response = await fetch(`https://graph.facebook.com/${META_GRAPH_VERSION}/${META_PIXEL_ID}/events?access_token=${encodeURIComponent(accessToken)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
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
    }
    catch (error) {
        console.log('META_CAPI_NETWORK_ERROR', {
            eventName: params.eventName,
            error: error instanceof Error ? error.message : String(error),
        });
        return { status: 'failed', reason: 'network_error' };
    }
}
async function trackMetaServerEventHandler(request) {
    const eventName = clean(request.data?.eventName, 60);
    const eventId = clean(request.data?.eventId, 120);
    if (!eventName || !ALLOWED_EVENT_NAMES.has(eventName) || !eventId) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz event');
    }
    const eventSourceUrl = clean(request.data?.eventSourceUrl, 300);
    const fbp = clean(request.data?.fbp, 120);
    const fbc = clean(request.data?.fbc, 120);
    const clientUserAgent = clean(request.rawRequest?.headers?.['user-agent'], 300);
    const clientIp = clean((0, payment_helpers_1.resolveClientIp)(request.rawRequest), 64);
    const result = await sendMetaCapiEvent({
        eventName,
        eventId,
        eventSourceUrl,
        fbp,
        fbc,
        clientIp,
        clientUserAgent,
    });
    return { status: result.status };
}
exports.trackMetaServerEvent = (0, https_1.onCall)({ secrets: [exports.META_CAPI_ACCESS_TOKEN] }, trackMetaServerEventHandler);
