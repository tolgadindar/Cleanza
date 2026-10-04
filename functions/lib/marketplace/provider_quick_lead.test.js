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
    (0, node_test_1.it)('declares the email secrets the alert needs at runtime', () => {
        strict_1.default.match(src, /secrets: \[\.\.\.NOTIFICATION_EMAIL_SECRETS\]/);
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
    (0, node_test_1.it)('a returning applicant only fills missing trade/experience, never overwrites', () => {
        const handler = src.slice(src.indexOf('export async function submitProviderQuickLeadHandler'));
        strict_1.default.match(handler, /!\(Array\.isArray\(current\.trades\)/);
        strict_1.default.match(handler, /!current\.experienceBand/);
    });
});
