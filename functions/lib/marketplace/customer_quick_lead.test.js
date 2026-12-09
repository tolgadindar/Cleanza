"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const customer_quick_lead_1 = require("./customer_quick_lead");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'customer_quick_lead.ts'), 'utf8');
const providerSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'provider_quick_lead.ts'), 'utf8');
const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
const rulesSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
(0, node_test_1.describe)('müşteri ad funnel: "Cleanza Halletsin" quick lead', () => {
    (0, node_test_1.it)('bounds and cleans the category label', () => {
        strict_1.default.equal((0, customer_quick_lead_1.sanitizeCategory)('Boya badana'), 'Boya badana');
        strict_1.default.equal((0, customer_quick_lead_1.sanitizeCategory)('  Su tesisatı<script>  '), 'Su tesisatıscript');
        strict_1.default.equal((0, customer_quick_lead_1.sanitizeCategory)(42), '');
        strict_1.default.equal((0, customer_quick_lead_1.sanitizeCategory)('x'.repeat(100)).length, 40);
    });
    (0, node_test_1.it)('strips control characters and bounds free text', () => {
        strict_1.default.equal((0, customer_quick_lead_1.sanitizeFreeText)('Ali\n\tVeli', 120), 'Ali Veli');
        strict_1.default.equal((0, customer_quick_lead_1.sanitizeFreeText)(null, 120), '');
        strict_1.default.equal((0, customer_quick_lead_1.sanitizeFreeText)('a'.repeat(900), 500).length, 500);
    });
    (0, node_test_1.it)('alert email carries the service and campaign but no personal data', () => {
        const { subject, body } = (0, customer_quick_lead_1.buildCustomerLeadAlertEmail)({
            category: 'Tadilat',
            attribution: { utm_source: 'meta', utm_campaign: 'musteri_izmir' },
        });
        strict_1.default.match(subject, /Tadilat/);
        strict_1.default.match(body, /meta \/ kampanya: musteri_izmir/);
        strict_1.default.match(body, /Halletsin talepleri/);
        strict_1.default.doesNotMatch(body, /wa\.me|\+90|Telefon:|Ad soyad:|Not:/);
        const flood = (0, customer_quick_lead_1.buildCustomerLeadFloodEmail)(customer_quick_lead_1.GLOBAL_ALERT_LIMIT_PER_HOUR);
        strict_1.default.match(flood.body, /30/);
    });
    (0, node_test_1.it)('reads the client IP from x-forwarded-for, never a constant fallback', () => {
        const req = (headers, ip) => ({ rawRequest: { headers, ip } });
        strict_1.default.equal((0, customer_quick_lead_1.clientIpFromRequest)(req({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' })), '1.2.3.4');
        strict_1.default.equal((0, customer_quick_lead_1.clientIpFromRequest)(req({}, '5.6.7.8')), '5.6.7.8');
        strict_1.default.equal((0, customer_quick_lead_1.clientIpFromRequest)(req({})), null);
        strict_1.default.equal((0, customer_quick_lead_1.clientIpFromRequest)({ rawRequest: undefined }), null);
    });
    (0, node_test_1.it)('stores the IP only as a stable salted hash', () => {
        const h = (0, customer_quick_lead_1.hashClientIp)('1.2.3.4');
        strict_1.default.equal(h, (0, customer_quick_lead_1.hashClientIp)('1.2.3.4'));
        strict_1.default.notEqual(h, (0, customer_quick_lead_1.hashClientIp)('1.2.3.5'));
        strict_1.default.equal(h.length, 32);
        strict_1.default.doesNotMatch(h, /1\.2\.3\.4/);
    });
    (0, node_test_1.it)('rate limits per IP before saving and mutes alerts past the hourly ceiling', () => {
        strict_1.default.equal(customer_quick_lead_1.IP_LIMIT_PER_HOUR, 5);
        strict_1.default.equal(customer_quick_lead_1.GLOBAL_ALERT_LIMIT_PER_HOUR, 30);
        const handler = src.slice(src.indexOf('export async function submitCustomerQuickLeadHandler'));
        const ipCheck = handler.indexOf('ipCount > IP_LIMIT_PER_HOUR');
        const save = handler.indexOf('await col.add(');
        strict_1.default.ok(ipCheck > 0 && ipCheck < save, 'IP limit runs before the lead is written');
        strict_1.default.match(handler, /'resource-exhausted'/);
        strict_1.default.match(handler, /if \(!alertsSuppressed\)/);
        strict_1.default.match(handler, /alertSuppressed: true/);
        // Honeypot short-circuits before anything is read or written.
        const honeypot = handler.indexOf('request.data?.website');
        strict_1.default.ok(honeypot > 0 && honeypot < handler.indexOf('col.where('));
    });
    (0, node_test_1.it)('never creates a job — only the customer_quick_leads collection', () => {
        strict_1.default.equal(customer_quick_lead_1.CUSTOMER_QUICK_LEADS_COLLECTION, 'customer_quick_leads');
        strict_1.default.doesNotMatch(src, /collection\(['"]jobs['"]\)/);
        strict_1.default.doesNotMatch(src, /createCustomerJobRequest\(/);
    });
    (0, node_test_1.it)('dedupes open requests per phone and caps them', () => {
        strict_1.default.equal(customer_quick_lead_1.MAX_OPEN_LEADS_PER_PHONE, 5);
        const handler = src.slice(src.indexOf('export async function submitCustomerQuickLeadHandler'));
        strict_1.default.match(handler, /doc\.data\(\)\.category === category/);
        strict_1.default.match(handler, /open\.length >= MAX_OPEN_LEADS_PER_PHONE/);
    });
    (0, node_test_1.it)('alerts reuse the shared recipient owner instead of copying it', () => {
        strict_1.default.match(providerSrc, /export async function resolveLeadAlertRecipient\(/);
        strict_1.default.doesNotMatch(providerSrc, /function resolveAlertRecipient\(/);
        strict_1.default.match(src, /import \{[^}]*\bresolveLeadAlertRecipient,[^}]*\bsanitizeAttribution,[^}]*\} from '\.\/provider_quick_lead'/);
        for (const fn of ['async function emailTeam', 'async function pushTeam']) {
            const start = src.indexOf(fn);
            strict_1.default.ok(start >= 0, fn);
            const body = src.slice(start, src.indexOf('\n}\n', start));
            strict_1.default.match(body, /try \{[\s\S]*\} catch \(error\)/);
            strict_1.default.match(body, /ALERT_TIMEOUT_MS/);
        }
    });
    (0, node_test_1.it)('recognises an usta applying through the customer form (2026-12-06)', () => {
        for (const usta of [
            'FAYANSCIYIM',
            'Fayansçıyım',
            'boya ustasıyım',
            'Ustayım, iş arıyorum',
            'Başvuru yapmak istiyorum',
            '10 yıldır tesisat işi yapıyorum',
            'Elektrikçiyiz, 3 kişilik ekibiz',
            'fayansçılık yapıyorum',
            'Sizinle çalışmak istiyorum',
        ]) {
            strict_1.default.equal((0, customer_quick_lead_1.detectProviderIntent)(usta), true, usta);
        }
        for (const customer of [
            'Banyo musluğu damlatıyor',
            'Usta arıyorum, acil',
            'Boyacı lazım, 3+1 daire',
            'Fayans yaptırmak istiyorum',
            'Elektrikçi bu hafta gelebilir mi',
            'Hafta sonu yapabilir misiniz',
            '',
        ]) {
            strict_1.default.equal((0, customer_quick_lead_1.detectProviderIntent)(customer), false, customer);
        }
        strict_1.default.equal((0, customer_quick_lead_1.detectProviderIntent)('', 'Boya Ustasıyım'), true);
        strict_1.default.equal((0, customer_quick_lead_1.foldTurkish)('FAYANSÇIYIM'), 'fayansciyim');
    });
    (0, node_test_1.it)('flags the usta row, skips the customer alert and forwards it to the usta list', () => {
        const handler = src.slice(src.indexOf('export async function submitCustomerQuickLeadHandler'));
        strict_1.default.match(handler, /detectProviderIntent\(note, fullName\)/);
        strict_1.default.match(handler, /providerIntent \? \{ providerIntent: true \} : \{\}/);
        strict_1.default.match(handler, /if \(providerIntent\) \{[\s\S]*forwardToProviderLeads\([\s\S]*\} else if \(!alertsSuppressed\)/);
        const forward = src.slice(src.indexOf('async function forwardToProviderLeads'));
        strict_1.default.match(forward, /collection\(PROVIDER_QUICK_LEADS_COLLECTION\)/);
        strict_1.default.match(forward, /where\('phone', '==', params\.phone\)/);
        strict_1.default.match(forward, /source: 'halletsin_form'/);
        strict_1.default.match(forward, /try \{[\s\S]*\} catch \(error\)/);
        strict_1.default.match(providerSrc, /export async function alertTeamOfNewLead\(/);
    });
    (0, node_test_1.it)('is registered and bounded', () => {
        strict_1.default.match(indexSrc, /import \{ submitCustomerQuickLead \} from '\.\/marketplace\/customer_quick_lead'/);
        strict_1.default.match(indexSrc, /\r?\n {2}submitCustomerQuickLead,\r?\n/);
        strict_1.default.match(src, /maxInstances: 5/);
    });
    (0, node_test_1.it)('rules: staff-only, status-only updates, no client create', () => {
        const start = rulesSrc.indexOf('match /customer_quick_leads/{leadId}');
        strict_1.default.ok(start >= 0);
        const block = rulesSrc.slice(start, start + rulesSrc.slice(start).search(/\r?\n {4}\}\r?\n/));
        strict_1.default.match(block, /allow read, delete: if isActiveStaff\(\);/);
        strict_1.default.match(block, /affectedKeys\(\)\.hasOnly\(\['status'\]\)/);
        strict_1.default.match(block, /allow create: if false;/);
    });
});
