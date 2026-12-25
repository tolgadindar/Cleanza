"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGrowthDashboardSnapshot = exports.META_ADS_READ_TOKEN = void 0;
exports.fetchGa4Snapshot = fetchGa4Snapshot;
exports.fetchMetaGraphWithRetry = fetchMetaGraphWithRetry;
exports.fetchMetaAdsSnapshot = fetchMetaAdsSnapshot;
exports.fetchMetaActiveCampaignsAudit = fetchMetaActiveCampaignsAudit;
exports.getGrowthDashboardSnapshotHandler = getGrowthDashboardSnapshotHandler;
/**
 * CRM "Dönüşüm Analizi" tab (crm_pricing_growth_screen.dart) — pulls a
 * read-only snapshot from GA4 (Google Analytics Data API) and Meta Ads
 * Insights so staff can see real ad/traffic numbers inside the CRM instead
 * of switching to analytics.google.com / Ads Manager. Gated by the
 * pre-existing `growth.analytics.read` permission (already used by the
 * sibling getAdminGrowthOverview callable on the same screen).
 */
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const google_auth_library_1 = require("google-auth-library");
const staff_permissions_1 = require("../admin/staff_permissions");
exports.META_ADS_READ_TOKEN = (0, params_1.defineSecret)('META_ADS_READ_TOKEN');
// GA4 property for www.cleanza.com.tr (analytics.google.com/.../a356977677p491387843).
const GA4_PROPERTY_ID = '491387843';
// The TL ad account actually running Cleanza's live campaigns
// (adsmanager act_884339110614522) — not the separate USD account
// (act_3002056973314359), which was only ever a stray secondary account and
// was paused entirely on 2026-11-01. Pointing this at the paused USD account
// was making the CRM "Meta Reklamları" card show numbers from an account
// nobody spends from anymore instead of the real, currently-running one.
const META_AD_ACCOUNT_ID = 'act_884339110614522';
// v21.0 (Oct 2024) is past Meta's ~2-year support window and was returning
// http_400 regardless of token/scope — confirmed by Graph API Explorer
// defaulting to v26.0 on 2026-10-22.
const META_GRAPH_VERSION = 'v23.0';
const GA4_KEY_EVENT_NAMES = [
    'job_created',
    'customer_signup_completed',
    'sign_up',
    'provider_lead_submitted',
    'job_published',
];
// Guest→auth→job funnel steps already instrumented in
// lib/services/analytics_service.dart (2026-09-28) — reused as-is, not
// reinvented, so "where do customers drop off" reads straight from the
// same events the app already fires.
const CUSTOMER_FUNNEL_STEPS = [
    { event: 'customer_landing_view', label: 'Açılış sayfası görüntülendi' },
    { event: 'guest_job_started', label: 'İş formu başlatıldı' },
    { event: 'job_summary_viewed', label: 'İş özeti görüntülendi' },
    { event: 'auth_gate_viewed', label: 'Kimlik doğrulama ekranı görüntülendi' },
    { event: 'auth_method_selected', label: 'Kimlik doğrulama yöntemi seçildi' },
    { event: 'customer_signup_completed', label: 'Müşteri kaydı tamamlandı' },
    { event: 'job_published', label: 'İş yayınlandı' },
];
const PROVIDER_FUNNEL_STEPS = [
    { event: 'provider_landing_view', label: 'Usta açılış sayfası görüntülendi' },
    { event: 'provider_lead_submitted', label: 'Usta ad formu gönderildi' },
];
const FUNNEL_EVENT_NAMES = Array.from(new Set([
    ...GA4_KEY_EVENT_NAMES,
    ...CUSTOMER_FUNNEL_STEPS.map((s) => s.event),
    ...PROVIDER_FUNNEL_STEPS.map((s) => s.event),
]));
function buildFunnel(steps, events) {
    const countByEvent = new Map(events.map((e) => [e.eventName, e.count]));
    return steps.map((s) => ({ ...s, count: countByEvent.get(s.event) ?? 0 }));
}
async function fetchGa4Snapshot(days) {
    try {
        const auth = new google_auth_library_1.GoogleAuth({
            scopes: ['https://www.googleapis.com/auth/analytics.readonly'],
        });
        const client = await auth.getClient();
        const accessToken = (await client.getAccessToken()).token;
        if (!accessToken) {
            return { status: 'config_missing', reason: 'ga4_service_account_not_granted' };
        }
        const headers = {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        };
        // days===1 means "exactly yesterday's calendar day" (the daily owner
        // report's use case) — `1daysAgo` to `today` would span two days.
        const dateRanges = days === 1
            ? [{ startDate: 'yesterday', endDate: 'yesterday' }]
            : [{ startDate: `${days}daysAgo`, endDate: 'today' }];
        const totalsRes = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${GA4_PROPERTY_ID}:runReport`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                dateRanges,
                metrics: [{ name: 'sessions' }, { name: 'totalUsers' }],
            }),
        });
        if (!totalsRes.ok) {
            const errText = await totalsRes.text().catch(() => '');
            console.log('GA4_DATA_API_FAILED', { httpStatus: totalsRes.status, errText: errText.slice(0, 300) });
            if (totalsRes.status === 403) {
                return { status: 'config_missing', reason: 'ga4_service_account_not_granted' };
            }
            return { status: 'failed', reason: `http_${totalsRes.status}` };
        }
        const totalsJson = (await totalsRes.json());
        const totalsRow = totalsJson.rows?.[0];
        const sessions = Number(totalsRow?.metricValues?.[0]?.value ?? 0);
        const totalUsers = Number(totalsRow?.metricValues?.[1]?.value ?? 0);
        const [allEvents, dailyTrend] = await Promise.all([
            fetchGa4EventCounts(headers, dateRanges, FUNNEL_EVENT_NAMES),
            fetchGa4DailyTrend(headers, days),
        ]);
        const keyEvents = allEvents.filter((e) => GA4_KEY_EVENT_NAMES.includes(e.eventName));
        const customerFunnel = buildFunnel(CUSTOMER_FUNNEL_STEPS, allEvents);
        const providerFunnel = buildFunnel(PROVIDER_FUNNEL_STEPS, allEvents);
        return {
            status: 'ok',
            sessions,
            totalUsers,
            keyEvents,
            customerFunnel,
            providerFunnel,
            dailyTrend,
        };
    }
    catch (error) {
        console.log('GA4_DATA_API_ERROR', { error: error instanceof Error ? error.message : String(error) });
        return { status: 'failed', reason: 'exception' };
    }
}
async function fetchGa4EventCounts(headers, dateRanges, eventNames) {
    const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${GA4_PROPERTY_ID}:runReport`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            dateRanges,
            dimensions: [{ name: 'eventName' }],
            metrics: [{ name: 'eventCount' }],
            dimensionFilter: {
                filter: {
                    fieldName: 'eventName',
                    inListFilter: { values: eventNames },
                },
            },
        }),
    });
    if (!res.ok)
        return [];
    const json = (await res.json());
    return (json.rows ?? []).map((row) => ({
        eventName: String(row.dimensionValues?.[0]?.value ?? ''),
        count: Number(row.metricValues?.[0]?.value ?? 0),
    }));
}
async function fetchGa4DailyTrend(headers, days) {
    const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${GA4_PROPERTY_ID}:runReport`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
            dimensions: [{ name: 'date' }],
            metrics: [{ name: 'sessions' }, { name: 'totalUsers' }],
            orderBys: [{ dimension: { dimensionName: 'date' } }],
        }),
    });
    if (!res.ok)
        return [];
    const json = (await res.json());
    return (json.rows ?? []).map((row) => {
        const raw = String(row.dimensionValues?.[0]?.value ?? '');
        const date = raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` : raw;
        return {
            date,
            sessions: Number(row.metricValues?.[0]?.value ?? 0),
            totalUsers: Number(row.metricValues?.[1]?.value ?? 0),
        };
    });
}
// Firebase requires a secret to have a value to deploy a function bound to
// it, so an unconfigured token is a deliberate sentinel, not an empty string.
const UNCONFIGURED_SENTINELS = new Set(['not_configured', 'disabled', 'none', 'null']);
function readMetaAdsToken() {
    const token = (process.env.META_ADS_READ_TOKEN ?? '').trim();
    if (token.length === 0 || UNCONFIGURED_SENTINELS.has(token.toLowerCase()))
        return null;
    return token;
}
// Meta now and then answers a healthy request with a transient failure. On
// 2026-12-14 08:00 the insights call got HTTP 400 + Graph error code 2
// ("Service temporarily unavailable") while the campaigns call in the same
// run, same token, succeeded — and because we asked only once, the daily
// owner report lost that whole day of spend. Retry only that kind of failure
// (5xx, Graph code 1/2, or is_transient); a real 400 such as an expired token
// or a bad field is returned from the first attempt, untouched.
const META_RETRY_DELAYS_MS = [2000, 5000];
function isTransientMetaFailure(httpStatus, bodyText) {
    if (httpStatus >= 500)
        return true;
    try {
        const err = JSON.parse(bodyText).error;
        return err?.is_transient === true || err?.code === 1 || err?.code === 2;
    }
    catch {
        return false;
    }
}
// Read-only GET against the Graph API. The URL carries the access token, so
// it is never logged here — only the attempt number and the HTTP status.
async function fetchMetaGraphWithRetry(url, retryDelaysMs = META_RETRY_DELAYS_MS) {
    for (let attempt = 0;; attempt++) {
        const delayMs = retryDelaysMs[attempt];
        const canRetry = delayMs != null;
        let res;
        try {
            res = await fetch(url);
        }
        catch (error) {
            if (!canRetry)
                throw error;
            console.log('META_GRAPH_RETRY', { attempt: attempt + 1, reason: 'network_error' });
            await new Promise((resolve) => setTimeout(resolve, delayMs));
            continue;
        }
        if (res.ok || !canRetry)
            return res;
        const bodyText = await res.clone().text().catch(() => '');
        if (!isTransientMetaFailure(res.status, bodyText))
            return res;
        console.log('META_GRAPH_RETRY', { attempt: attempt + 1, httpStatus: res.status });
        await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
}
async function fetchMetaAdsSnapshot(days) {
    const token = readMetaAdsToken();
    if (!token) {
        return { status: 'config_missing', reason: 'meta_ads_read_token_not_configured' };
    }
    try {
        const datePreset = days === 1 ? 'yesterday' : days <= 7 ? 'last_7d' : 'last_30d';
        const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${META_AD_ACCOUNT_ID}/insights` +
            // inline_link_clicks = actual clicks to the destination URL. Plain
            // `clicks` ("clicks (all)") counts every interaction — likes, shares,
            // profile taps — and was inflating CTR to ~11%, a known red flag.
            `?fields=spend,impressions,clicks,inline_link_clicks,reach,actions&date_preset=${datePreset}` +
            `&access_token=${encodeURIComponent(token)}`;
        const res = await fetchMetaGraphWithRetry(url);
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            console.log('META_ADS_INSIGHTS_FAILED', { httpStatus: res.status, errText: errText.slice(0, 300) });
            return { status: 'failed', reason: `http_${res.status}` };
        }
        const json = (await res.json());
        const row = json.data?.[0];
        if (!row) {
            // No campaigns in the window yet — a real, expected state, not an error.
            return { status: 'ok', spend: 0, impressions: 0, clicks: 0, reach: 0, results: 0 };
        }
        const actions = row.actions ?? [];
        const actionsBreakdown = actions.map((a) => ({
            actionType: String(a.action_type ?? ''),
            count: Number(a.value ?? 0),
        }));
        // JobCreated is a custom (non-standard) pixel/CAPI event, so Meta reports
        // it either under its own Custom Conversion id
        // ("offsite_conversion.custom.<id>") or lumped into the generic custom
        // bucket ("offsite_conversion.fb_pixel_custom") — match on the event name
        // itself rather than guessing the exact action_type string.
        const jobCreatedActions = actionsBreakdown.filter((a) => a.actionType.toLowerCase().includes('jobcreated'));
        const results = jobCreatedActions.reduce((sum, a) => sum + a.count, 0);
        return {
            status: 'ok',
            spend: Number(row.spend ?? 0),
            impressions: Number(row.impressions ?? 0),
            clicks: Number(row.inline_link_clicks ?? row.clicks ?? 0),
            reach: Number(row.reach ?? 0),
            results,
            actionsBreakdown,
        };
    }
    catch (error) {
        console.log('META_ADS_INSIGHTS_ERROR', { error: error instanceof Error ? error.message : String(error) });
        return { status: 'failed', reason: 'exception' };
    }
}
const DIRECT_RESPONSE_OBJECTIVES = new Set(['OUTCOME_LEADS', 'OUTCOME_SALES', 'OUTCOME_APP_PROMOTION']);
async function fetchMetaActiveCampaignsAudit() {
    const token = readMetaAdsToken();
    if (!token) {
        return { status: 'config_missing', reason: 'meta_ads_read_token_not_configured' };
    }
    try {
        const filtering = encodeURIComponent(JSON.stringify([{ field: 'effective_status', operator: 'IN', value: ['ACTIVE'] }]));
        const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${META_AD_ACCOUNT_ID}/campaigns` +
            `?fields=name,objective&filtering=${filtering}&access_token=${encodeURIComponent(token)}`;
        const res = await fetchMetaGraphWithRetry(url);
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            console.log('META_CAMPAIGN_AUDIT_FAILED', { httpStatus: res.status, errText: errText.slice(0, 300) });
            return { status: 'failed', reason: `http_${res.status}` };
        }
        const json = (await res.json());
        const campaigns = json.data ?? [];
        const nonDirectResponseCampaigns = campaigns
            .filter((c) => !DIRECT_RESPONSE_OBJECTIVES.has(String(c.objective ?? '')))
            .map((c) => ({ name: String(c.name ?? ''), objective: String(c.objective ?? '') }));
        return { status: 'ok', activeCampaignCount: campaigns.length, nonDirectResponseCampaigns };
    }
    catch (error) {
        console.log('META_CAMPAIGN_AUDIT_ERROR', { error: error instanceof Error ? error.message : String(error) });
        return { status: 'failed', reason: 'exception' };
    }
}
async function getGrowthDashboardSnapshotHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'growth.analytics.read');
    const requestedDays = Number(request.data?.days);
    const days = requestedDays === 30 ? 30 : 7;
    const [ga4, metaAds] = await Promise.all([fetchGa4Snapshot(days), fetchMetaAdsSnapshot(days)]);
    return { days, ga4, metaAds };
}
exports.getGrowthDashboardSnapshot = (0, https_1.onCall)({ secrets: [exports.META_ADS_READ_TOKEN] }, getGrowthDashboardSnapshotHandler);
