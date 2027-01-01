"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendAdCoverageReportNow = exports.adCoverageReportCron = exports.MIN_USTAS_FOR_ADS = void 0;
exports.demandOf = demandOf;
exports.buildAdMap = buildAdMap;
exports.compareAdMaps = compareAdMaps;
exports.mustStopSomething = mustStopSomething;
exports.formatAdMap = formatAdMap;
exports.onlyReachable = onlyReachable;
exports.runAdCoverageReport = runAdCoverageReport;
/**
 * Where may a customer ad run? (owner, 1 Jan 2027: ads follow the ustas and
 * are checked every week.)
 *
 * Opening a category takes one usta with a price (marketplace/usta_opening.ts). Paying for
 * customers takes more: a second usta in the province, so that a request does
 * not hang on one person, and requests that do get offers. The map is computed
 * every morning. It is mailed on Mondays, and on any other day only when a
 * place an ad may be running in has dropped out, because a week is too long to
 * pay for requests nobody can take.
 *
 * It changes no ad and spends nothing; people do that from the list.
 */
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const agent_activity_report_1 = require("../admin/agent_activity_report");
const staff_permissions_1 = require("../admin/staff_permissions");
const tr_provinces_1 = require("../admin/tr_provinces");
const category_id_registry_1 = require("../marketplace/category_id_registry");
const usta_opening_1 = require("../marketplace/usta_opening");
const email_provider_1 = require("../notifications/email_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
exports.MIN_USTAS_FOR_ADS = 2;
/** A request is unanswered when it is this old and has no offer. */
const ANSWER_HOURS = 48;
const DEMAND_DAYS = 28;
const LATEST_DOC = 'reklam-haritasi-son';
const rowKey = (city, categoryId) => `${city}|${categoryId}`;
/** Requests of real customers, and how many of them got no offer in time. */
function demandOf(jobs, nowMs) {
    const rows = new Map();
    for (const job of jobs) {
        if (job.isTestData === true || job.isTestAccount === true)
            continue;
        // Product orders, company jobs and jobs the team runs never ask ustas for offers.
        if (job.jobKind === 'product_install' || job.organizationId || job.cleanzaManaged === true || job.fixedPriceOrder)
            continue;
        const city = (0, tr_provinces_1.canonicalProvince)(job.city);
        const categoryId = (0, category_id_registry_1.canonicalCategoryKey)(job.categoryId ?? job.category);
        const at = job.createdAt?.toMillis?.();
        if (!city || !(categoryId in usta_opening_1.OPENING_CATEGORIES) || typeof at !== 'number')
            continue;
        const key = rowKey(city, categoryId);
        const row = rows.get(key) ?? { city, categoryId, requests: 0, unanswered: 0 };
        row.requests += 1;
        if (nowMs - at > ANSWER_HOURS * 3600000 && !(Number(job.offerCount ?? 0) > 0))
            row.unanswered += 1;
        rows.set(key, row);
    }
    return [...rows.values()];
}
/** province|district pairs an usta chose or priced. */
function districtsOf(usta) {
    const priced = (usta.priced?.districts ?? []).map((district) => `${usta.priced?.city}|${district}`);
    return new Set([...(0, usta_opening_1.chosenDistricts)(usta), ...priced]);
}
/** One row per province and category that has an approved usta. */
function buildAdMap(ustas, demand = []) {
    const places = new Map();
    for (const usta of ustas) {
        for (const pair of districtsOf(usta)) {
            const [city, district] = pair.split('|');
            places.set(city, (places.get(city) ?? new Set()).add(district));
        }
    }
    const rows = [];
    for (const [city, districts] of places) {
        for (const categoryId of Object.keys(usta_opening_1.OPENING_CATEGORIES)) {
            const workers = ustas.filter((u) => (0, usta_opening_1.worksIn)(u, categoryId) && [...districtsOf(u)].some((pair) => pair.startsWith(`${city}|`)));
            if (workers.length === 0)
                continue;
            const cells = [...districts].map((district) => ({
                district,
                cell: (0, usta_opening_1.coverageOf)(ustas, { city, district, categoryId }),
            }));
            const priced = workers.filter(({ priced: p }) => p?.city === city && p.districts.length > 0 && p.serviceIds.includes(categoryId));
            const ready = priced.filter((u) => u.financeComplete).length;
            const open = cells.filter(({ cell }) => cell.open).map(({ district }) => district);
            const asked = demand.find((d) => d.city === city && d.categoryId === categoryId);
            const requests = asked?.requests ?? 0;
            const unanswered = asked?.unanswered ?? 0;
            const why = priced.length === 0
                ? 'no_price'
                : ready === 0
                    ? 'no_ready_usta'
                    : open.length === 0
                        ? cells.some(({ cell }) => cell.ready > 0 && cell.siteVisitCovered)
                            ? 'by_hand'
                            : 'no_site_visit'
                        : ready < exports.MIN_USTAS_FOR_ADS
                            ? 'one_usta'
                            : unanswered >= 2 && unanswered * 2 >= requests
                                ? 'unanswered'
                                : 'ok';
            rows.push({
                city,
                categoryId,
                districts: open.sort((a, b) => a.localeCompare(b, 'tr')),
                ready,
                waitingForFinance: priced.length - ready,
                waitingForPrice: workers.length - priced.length,
                requests,
                unanswered,
                ads: why === 'ok',
                why,
            });
        }
    }
    return rows.sort((a, b) => a.city.localeCompare(b.city, 'tr') || b.ready - a.ready || a.categoryId.localeCompare(b.categoryId));
}
/** `before`: the places ads were allowed in at the last mail. */
function compareAdMaps(before, rows) {
    const now = new Map(rows.filter((r) => r.ads).map((r) => [rowKey(r.city, r.categoryId), r]));
    const old = new Map(before.map((r) => [rowKey(r.city, r.categoryId), r]));
    const change = { started: [], stopped: [], lostDistricts: [], newDistricts: [] };
    for (const [key, row] of now) {
        const was = old.get(key);
        if (!was) {
            change.started.push(row);
            continue;
        }
        const { city, categoryId } = row;
        const lost = was.districts.filter((d) => !row.districts.includes(d));
        const added = row.districts.filter((d) => !was.districts.includes(d));
        if (lost.length > 0)
            change.lostDistricts.push({ city, categoryId, districts: lost });
        if (added.length > 0)
            change.newDistricts.push({ city, categoryId, districts: added });
    }
    for (const [key, row] of old) {
        if (!now.has(key))
            change.stopped.push({ city: row.city, categoryId: row.categoryId });
    }
    return change;
}
function mustStopSomething(change) {
    return change.stopped.length > 0 || change.lostDistricts.length > 0;
}
const WHY_TEXT = {
    ok: 'reklam verilebilir',
    one_usta: 'fiyat girmiş tek usta var, ikincisi fiyat girmeden reklam verilmez',
    no_price: 'onaylı usta var ama fiyat girmemiş',
    no_ready_usta: 'fiyat girmiş usta var ama IBAN/vergi bilgisi eksik, iş alamıyor',
    no_site_visit: 'keşfe gidecek kimse yok',
    by_hand: 'yetki belgesi işe göre bakılıyor, kendiliğinden açılmaz',
    unanswered: 'son 28 günde taleplerin çoğu teklifsiz kaldı, önce bu çözülmeli',
};
const label = (categoryId) => usta_opening_1.OPENING_CATEGORIES[categoryId] ?? categoryId;
function formatAdMap(params) {
    const { rows, change, applications, openingOn, dateLabel } = params;
    const lines = [`Cleanza reklam haritası, ${dateLabel}`, ''];
    const section = (title, items) => {
        if (items.length === 0)
            return;
        lines.push(title, ...items.map((item) => `- ${item}`), '');
    };
    section('HEMEN DURDUR', change.stopped.map((r) => `${r.city}, ${label(r.categoryId)}: bütün ilçeler`));
    section('HEDEFLEMEDEN ÇIKAR', change.lostDistricts.map((r) => `${r.city}, ${label(r.categoryId)}: ${r.districts.join(', ')}`));
    section('YENİ AÇILABİLİR', change.started.map((r) => `${r.city}, ${label(r.categoryId)}: ${r.districts.join(', ')} (${r.ready} usta)`));
    section('HEDEFLEMEYE EKLENEBİLİR', change.newDistricts.map((r) => `${r.city}, ${label(r.categoryId)}: ${r.districts.join(', ')}`));
    const allowed = rows.filter((r) => r.ads);
    lines.push('MÜŞTERİ REKLAMI VERİLEBİLEN YERLER');
    if (allowed.length === 0)
        lines.push('- Şu an yok.');
    for (const r of allowed) {
        lines.push(`- ${r.city}, ${label(r.categoryId)}: ${r.districts.join(', ')} (${r.ready} usta; 28 günde ${r.requests} talep, ${r.unanswered} teklifsiz)`);
    }
    lines.push('');
    section('USTA VAR, REKLAM VERİLMEZ', rows.filter((r) => !r.ads).map((r) => `${r.city}, ${label(r.categoryId)}: ${WHY_TEXT[r.why]}${r.waitingForPrice > 0 ? ` (fiyat girmeyen ${r.waitingForPrice} usta)` : ''}`));
    section('SON 28 GÜNDE USTA BAŞVURUSU', Object.entries(applications)
        .sort(([, a], [, b]) => b - a)
        .map(([city, count]) => `${city}: ${count}`));
    lines.push(openingOn
        ? 'Otomatik açılış: AÇIK. Fiyat girmiş ustası olan ilçe ve kategori kendiliğinden talep alıyor.'
        : 'Otomatik açılış: KAPALI. Elle açılmamış illerde müşteri talep açamaz, oraya müşteri reklamı vermeyin.');
    return {
        subject: mustStopSomething(change)
            ? `Reklam haritası ${dateLabel}: durdurulacak yer var`
            : `Reklam haritası ${dateLabel}`,
        body: lines.join('\n'),
    };
}
/** Outside the provinces staff opened by hand, no ad may run while the switch is off. */
function onlyReachable(rows, openingOn, openedByHand) {
    return openingOn ? rows : rows.filter((r) => openedByHand(r.city));
}
/** Provinces with at least one district staff opened by hand. */
async function provincesOpenedByHand() {
    const snap = await (0, admin_sdk_1.adminFirestore)().collection('market_locations').where('normalJobs', '==', true).get();
    const out = new Set();
    for (const doc of snap.docs) {
        const city = doc.data().isTestData === true ? null : (0, tr_provinces_1.canonicalProvince)(doc.data().city);
        if (city)
            out.add(city);
    }
    return out;
}
async function runAdCoverageReport(now, options) {
    const db = (0, admin_sdk_1.adminFirestore)();
    const since = firestore_1.Timestamp.fromMillis(now.getTime() - DEMAND_DAYS * 86400000);
    const [ustas, openingOn, byHand, jobs, leads, latest] = await Promise.all([
        (0, usta_opening_1.loadOpeningUstas)(),
        (0, usta_opening_1.ustaOpeningEnabled)(),
        provincesOpenedByHand(),
        db.collection('jobs').where('createdAt', '>=', since).get(),
        db.collection('provider_quick_leads').where('createdAt', '>=', since).get(),
        db.collection('ownerReports').doc(LATEST_DOC).get(),
    ]);
    const rows = onlyReachable(buildAdMap(ustas, demandOf(jobs.docs.map((d) => d.data()), now.getTime())), openingOn, (city) => byHand.has(city));
    const applications = {};
    for (const doc of leads.docs) {
        const city = (0, tr_provinces_1.canonicalProvince)(doc.data().city) ?? 'İl yazılmamış';
        applications[city] = (applications[city] ?? 0) + 1;
    }
    const before = (latest.data()?.allowed ?? []);
    const change = compareAdMaps(before, rows);
    if (!options.alwaysSend && !mustStopSomething(change))
        return { sent: false, rows: rows.length };
    const dateLabel = now.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
    const { subject, body } = formatAdMap({ rows, change, applications, openingOn, dateLabel });
    const email = await (0, email_provider_1.sendEmailNotification)({ toEmail: await (0, agent_activity_report_1.resolveRecipientEmail)(), subject, body });
    const report = {
        subject,
        body,
        emailStatus: email.status,
        emailError: email.errorMessage ?? null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    const day = now.toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
    const batch = db.batch();
    batch.set(db.collection('ownerReports').doc(`reklam-haritasi-${day}`), report);
    batch.set(db.collection('ownerReports').doc(LATEST_DOC), {
        ...report,
        // What the next run compares with. A mail nobody got does not count as told:
        // the same change is mailed again the next morning.
        allowed: email.status === 'sent'
            ? rows.filter((r) => r.ads).map(({ city, categoryId, districts }) => ({ city, categoryId, districts }))
            : before,
    });
    await batch.commit();
    console.log('AD_COVERAGE_REPORT', { rows: rows.length, stopped: change.stopped.length, emailStatus: email.status });
    return { sent: true, rows: rows.length, emailStatus: email.status, subject, body };
}
/** Every morning; mails on Mondays, or when an ad has to stop. */
exports.adCoverageReportCron = (0, scheduler_1.onSchedule)({ schedule: '40 7 * * *', timeZone: 'Europe/Istanbul', secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, async () => {
    const now = new Date();
    const monday = now.toLocaleDateString('en-US', { timeZone: 'Europe/Istanbul', weekday: 'short' }) === 'Mon';
    await runAdCoverageReport(now, { alwaysSend: monday });
});
/** The same mail on demand, for the owner. */
exports.sendAdCoverageReportNow = (0, https_1.onCall)({ region: 'us-central1', secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    if (!ctx.isProtectedSuperAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca kurucu hesap için.');
    }
    return runAdCoverageReport(new Date(), { alwaysSend: true });
});
