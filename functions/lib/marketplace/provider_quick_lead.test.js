"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const provider_quick_lead_1 = require("./provider_quick_lead");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'provider_quick_lead.ts'), 'utf8');
(0, node_test_1.describe)('usta ad funnel: provider quick lead', () => {
    (0, node_test_1.it)('uses a distinct email subject and CRM location only for a seller application', () => {
        const lead = { fullName: 'Örnek Satıcı', phone: '+905550001122' };
        const seller = (0, provider_quick_lead_1.buildLeadAlertEmail)({ ...lead, attribution: {
                funnel: 'satici_html', utm_campaign: 'usta_urun_montaj',
            } });
        strict_1.default.match(seller.subject, /^Yeni satıcı başvurusu:/);
        strict_1.default.match(seller.body, /Ustalar > Hızlı Başvurular/);
        strict_1.default.match((0, provider_quick_lead_1.buildLeadAlertEmail)({ ...lead, attribution: null }).subject, /^Yeni usta başvurusu:/);
    });
    (0, node_test_1.it)('adds the visible CRM seller trade without replacing existing trades or duplicating it', () => {
        strict_1.default.deepEqual((0, provider_quick_lead_1.sellerTradeLabels)(['Elektrik']), ['Elektrik', 'Ürün satışı ve montajı']);
        strict_1.default.deepEqual((0, provider_quick_lead_1.sellerTradeLabels)(undefined), ['Ürün satışı ve montajı']);
        strict_1.default.equal((0, provider_quick_lead_1.sellerTradeLabels)(['Ürün satışı ve montajı']), null);
    });
    (0, node_test_1.it)('requires explicit seller intent and a matching campaign for the two-field path', () => {
        strict_1.default.equal((0, provider_quick_lead_1.isSellerCallback)(null), false);
        strict_1.default.equal((0, provider_quick_lead_1.isSellerCallback)({ funnel: 'usta_html', utm_campaign: 'usta_urun_montaj' }), false);
        strict_1.default.equal((0, provider_quick_lead_1.isSellerCallback)({ funnel: 'satici_html', utm_campaign: 'usta_izmir' }), false);
        for (const campaign of ['usta_urun_montaj', 'satici_firma']) {
            strict_1.default.equal((0, provider_quick_lead_1.isSellerCallback)({ funnel: 'satici_html', utm_campaign: campaign }), true);
        }
    });
    (0, node_test_1.it)('keeps only known short attribution fields and strips unsafe characters', () => {
        const out = (0, provider_quick_lead_1.sanitizeAttribution)({
            utm_source: 'meta',
            utm_medium: 'paid',
            utm_campaign: 'usta_izmir',
            evil: '<script>alert(1)</script>',
            utm_content: '<b>x</b>',
        });
        strict_1.default.deepEqual(out, {
            utm_source: 'meta',
            utm_medium: 'paid',
            utm_campaign: 'usta_izmir',
            utm_content: 'bxb',
        });
    });
    (0, node_test_1.it)('returns null for missing or empty attribution', () => {
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeAttribution)(undefined), null);
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeAttribution)('x'), null);
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeAttribution)({ utm_source: '   ' }), null);
    });
    (0, node_test_1.it)('truncates very long attribution values', () => {
        const out = (0, provider_quick_lead_1.sanitizeAttribution)({ utm_campaign: 'a'.repeat(500) });
        strict_1.default.equal(out?.utm_campaign.length, 80);
    });
    (0, node_test_1.it)('keeps Google click ids whole or not at all', () => {
        const gclid = `Cj0KCQiA-${'aB3_'.repeat(30)}`;
        strict_1.default.deepEqual((0, provider_quick_lead_1.sanitizeAttribution)({ gclid, gbraid: '0AAAAAo_x-1', wbraid: 'CkEKCQ' }), {
            gclid, gbraid: '0AAAAAo_x-1', wbraid: 'CkEKCQ',
        });
        for (const bad of ['', 'a b', '<script>', 'x'.repeat(513), 5]) {
            strict_1.default.equal((0, provider_quick_lead_1.sanitizeAttribution)({ gclid: bad }), null);
        }
    });
    (0, node_test_1.it)('marks ad consent only next to a click id', () => {
        strict_1.default.deepEqual((0, provider_quick_lead_1.sanitizeAttribution)({ gclid: 'abc', ad_consent: 'yes' }), { gclid: 'abc', ad_consent: 'yes' });
        strict_1.default.deepEqual((0, provider_quick_lead_1.sanitizeAttribution)({ gclid: 'abc', ad_consent: 'no' }), { gclid: 'abc' });
        strict_1.default.deepEqual((0, provider_quick_lead_1.sanitizeAttribution)({ utm_source: 'google', ad_consent: 'yes' }), { utm_source: 'google' });
    });
    (0, node_test_1.it)('the ad pages load the Google tag only after consent and report the right conversions', () => {
        const repo = (0, node_path_1.join)(root, '..');
        const go = (name) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(repo, 'web', 'go', name), 'utf8').replace(/\r\n/g, '\n');
        const customer = go('halletsin.html');
        const provider = go('usta-basvuru.html');
        const label = /_googleAdsLeadConversionLabel = '([^']+)'/.exec((0, node_fs_1.readFileSync)((0, node_path_1.join)(repo, 'lib', 'services', 'analytics_service.dart'), 'utf8'))[1];
        strict_1.default.ok(customer.includes(`var ADS_LEAD_LABEL = '${label}';`));
        for (const page of [customer, provider]) {
            // Injected by script once, never a <script src> in the markup.
            strict_1.default.doesNotMatch(page, /<script[^>]+googletagmanager/);
            strict_1.default.equal(page.split('googletagmanager.com/gtag/js').length, 2);
            strict_1.default.match(page, /var ADS_ID = 'AW-18548590476';/);
            strict_1.default.match(page, /window\.gtag\('config', ADS_ID\);/);
            strict_1.default.match(page, /\['gclid','gbraid','wbraid'\]/);
        }
        strict_1.default.match(customer, /if \(stored === 'yes'\) enableMeasurement\(\);/);
        strict_1.default.match(customer, /if \(!lead\.usta\) \{[^}]*\}\)\);\n {6}track\('conversion', \{ send_to: ADS_LEAD_LABEL, transaction_id: lead\.id \}\);/);
        strict_1.default.match(provider, /if \(stored === 'yes'\) enableMeasurement\(\);/);
        strict_1.default.match(provider, /window\.gtag\('event', 'seller_application_submitted', params\)/);
        // A seller is not a customer conversion.
        strict_1.default.doesNotMatch(provider, /RqWuCOe|'conversion'/);
    });
    (0, node_test_1.it)('the team alert has name, phone, a WhatsApp link and the campaign', () => {
        const { subject, body } = (0, provider_quick_lead_1.buildLeadAlertEmail)({
            fullName: 'Ahmet Usta',
            phone: '+905551112233',
            attribution: { utm_source: 'meta', utm_campaign: 'usta_izmir' },
        });
        strict_1.default.match(subject, /Ahmet Usta/);
        strict_1.default.match(body, /\+905551112233/);
        strict_1.default.match(body, /https:\/\/wa\.me\/905551112233/);
        strict_1.default.match(body, /usta_izmir/);
    });
    (0, node_test_1.it)('the alert works without attribution', () => {
        const { body } = (0, provider_quick_lead_1.buildLeadAlertEmail)({
            fullName: 'Ayşe',
            phone: '+905551112233',
            attribution: null,
        });
        strict_1.default.match(body, /bilinmiyor/);
    });
    (0, node_test_1.it)('a failing alert never blocks or fails the application', () => {
        // The lead is written first; each alert channel is best-effort in its own try/catch.
        strict_1.default.match(src, /await alertTeamOfNewLead\(/);
        for (const fn of ['async function emailTeamOfNewLead', 'async function pushTeamOfNewLead']) {
            const start = src.indexOf(fn);
            strict_1.default.ok(start >= 0, `${fn} exists`);
            const body = src.slice(start, src.indexOf('\n}\n', start));
            strict_1.default.match(body, /try \{[\s\S]*\} catch \(error\)/);
            strict_1.default.match(body, /ALERT_TIMEOUT_MS/);
        }
    });
    (0, node_test_1.it)('also pushes the lead to CRM staff devices, independent of the email secrets', () => {
        // Email was silently dead in production (EMAIL_PROVIDER not smtp), so push
        // through the same owner as new-job/new-signup alerts is the second channel.
        strict_1.default.match(src, /from '\.\.\/notifications\/staff_alert'/);
        strict_1.default.match(src, /notifyStaffOfEvent\(\s*'Yeni usta başvurusu'/);
        strict_1.default.match(src, /type: 'provider_quick_lead'/);
        strict_1.default.match(src, /Promise\.all\(\[emailTeamOfNewLead\(params\), pushTeamOfNewLead\(params\)\]\)/);
    });
    (0, node_test_1.it)('declares the email and SMS secrets it needs at runtime', () => {
        strict_1.default.match(src, /secrets: \[\.\.\.NOTIFICATION_EMAIL_SECRETS, \.\.\.NOTIFICATION_SMS_SECRETS\]/);
    });
    (0, node_test_1.it)('keeps short printable trade labels, deduplicated, in the given order', () => {
        strict_1.default.deepEqual((0, provider_quick_lead_1.sanitizeTrades)(['Elektrik', 'Su <Tesisatı>', 'Elektrik', 7, 'Boya/Badana', '   ']), ['Elektrik', 'Su Tesisatı', 'Boya/Badana']);
        strict_1.default.deepEqual((0, provider_quick_lead_1.sanitizeTrades)('Elektrik'), []);
        strict_1.default.deepEqual((0, provider_quick_lead_1.sanitizeTrades)(undefined), []);
    });
    (0, node_test_1.it)('caps the number and length of trades', () => {
        const many = Array.from({ length: 50 }, (_, i) => `Is ${i}`);
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeTrades)(many).length, 20);
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeTrades)(['a'.repeat(200)])[0].length, 40);
    });
    (0, node_test_1.it)('accepts every canonical app category label (15), not just a hand-written 9', () => {
        const canonical = [
            'Temizlik', 'Su Tesisatı', 'Elektrik', 'Boya/Badana', 'Montaj', 'Tadilat',
            'Beyaz Eşya', 'Kombi ve Klima', 'Peyzaj', 'Kapı/Pencere', 'İlaçlama / Haşere',
            'Periyodik Bakım', 'Çilingir', 'Su Arıtma', 'Demir Doğrama',
        ];
        strict_1.default.deepEqual((0, provider_quick_lead_1.sanitizeTrades)(canonical), canonical);
    });
    (0, node_test_1.it)('accepts only the defined experience bands', () => {
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeExperienceBand)('6-10'), '6-10');
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeExperienceBand)('10+'), '10+');
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeExperienceBand)('99'), null);
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeExperienceBand)(5), null);
    });
    (0, node_test_1.it)('the team alert shows trades and experience so staff can qualify before calling', () => {
        const { body } = (0, provider_quick_lead_1.buildLeadAlertEmail)({
            fullName: 'Ahmet Usta',
            phone: '+905551112233',
            attribution: null,
            trades: ['Elektrik', 'Montaj'],
            experienceBand: '6-10',
        });
        strict_1.default.match(body, /Elektrik, Montaj/);
        strict_1.default.match(body, /6-10 yıl/);
    });
    (0, node_test_1.it)('keeps the province only when it is one of the 81, spelled as the list has it', () => {
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeLeadCity)('İzmir'), 'İzmir');
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeLeadCity)(' ankara '), 'Ankara');
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeLeadCity)('İSTANBUL'), 'İstanbul');
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeLeadCity)('Atlantis'), null);
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeLeadCity)('<script>'), null);
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeLeadCity)(undefined), null);
        strict_1.default.equal((0, provider_quick_lead_1.sanitizeLeadCity)(35), null);
    });
    (0, node_test_1.it)('the team alert names the province, and says so when it is missing', () => {
        const base = { fullName: 'Ahmet Usta', phone: '+905551112233', attribution: null };
        strict_1.default.match((0, provider_quick_lead_1.buildLeadAlertEmail)({ ...base, city: 'Ankara' }).body, /İl: Ankara/);
        strict_1.default.match((0, provider_quick_lead_1.buildLeadAlertEmail)(base).body, /İl: belirtmedi/);
    });
    (0, node_test_1.it)('the province is saved on new, returning and seller applications, never overwritten', () => {
        const handler = src.slice(src.indexOf('async function saveSellerCallback'));
        strict_1.default.match(handler, /city && !old\.get\('city'\)/);
        strict_1.default.match(handler, /city && !current\.city/);
        strict_1.default.equal((handler.match(/\.\.\.\(city \? \{ city \} : \{\}\)/g) ?? []).length, 2);
    });
    (0, node_test_1.it)('the web form asks for the province and sends it in both variants', () => {
        const page = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '../../../web/go/usta-basvuru.html'), 'utf8');
        strict_1.default.match(page, /<select id="city"/);
        strict_1.default.match(page, /data\.city = city/);
        strict_1.default.doesNotMatch(page, /İzmir’de montajla/);
        const listed = JSON.parse(page.slice(page.indexOf('var PROVINCES = ') + 16, page.indexOf('];', page.indexOf('var PROVINCES = ')) + 1));
        strict_1.default.equal(listed.length, 81);
        for (const name of listed)
            strict_1.default.equal((0, provider_quick_lead_1.sanitizeLeadCity)(name), name);
    });
    (0, node_test_1.it)('a returning applicant only fills missing trade/experience, never overwrites', () => {
        const handler = src.slice(src.indexOf('export async function submitProviderQuickLeadHandler'));
        strict_1.default.match(handler, /!\(Array\.isArray\(current\.trades\)/);
        strict_1.default.match(handler, /!current\.experienceBand/);
    });
});
