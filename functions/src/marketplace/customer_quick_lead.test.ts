import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  buildCustomerLeadAlertEmail,
  buildCustomerLeadFloodEmail,
  clientIpFromRequest,
  CUSTOMER_QUICK_LEADS_COLLECTION,
  detectProviderIntent,
  foldTurkish,
  GLOBAL_ALERT_LIMIT_PER_HOUR,
  hashClientIp,
  IP_LIMIT_PER_HOUR,
  MAX_OPEN_LEADS_PER_PHONE,
  PRODUCT_WAITLIST_CATEGORY,
  PRODUCT_WAITLIST_SOURCE,
  productWaitlistNote,
  readProductWaitlist,
  sanitizeCategory,
  sanitizeFreeText,
  submitCustomerQuickLead,
} from './customer_quick_lead';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'customer_quick_lead.ts'), 'utf8');
const providerSrc = readFileSync(join(root, 'src', 'marketplace', 'provider_quick_lead.ts'), 'utf8');
const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
const rulesSrc = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');

describe('müşteri ad funnel: "Cleanza Halletsin" quick lead', () => {
  it('bounds and cleans the category label', () => {
    assert.equal(sanitizeCategory('Boya badana'), 'Boya badana');
    assert.equal(sanitizeCategory('  Su tesisatı<script>  '), 'Su tesisatıscript');
    assert.equal(sanitizeCategory(42), '');
    assert.equal(sanitizeCategory('x'.repeat(100)).length, 40);
  });

  it('strips control characters and bounds free text', () => {
    assert.equal(sanitizeFreeText('Ali\n\tVeli', 120), 'Ali Veli');
    assert.equal(sanitizeFreeText(null, 120), '');
    assert.equal(sanitizeFreeText('a'.repeat(900), 500).length, 500);
  });

  it('alert email carries the service and campaign but no personal data', () => {
    const { subject, body } = buildCustomerLeadAlertEmail({
      category: 'Tadilat',
      attribution: { utm_source: 'meta', utm_campaign: 'musteri_izmir' },
    });
    assert.match(subject, /Tadilat/);
    assert.match(body, /meta \/ kampanya: musteri_izmir/);
    assert.match(body, /Halletsin talepleri/);
    assert.doesNotMatch(body, /wa\.me|\+90|Telefon:|Ad soyad:|Not:/);
    const flood = buildCustomerLeadFloodEmail(GLOBAL_ALERT_LIMIT_PER_HOUR);
    assert.match(flood.body, /30/);
  });

  it('reads the client IP from x-forwarded-for, never a constant fallback', () => {
    const req = (headers: Record<string, string>, ip?: string) =>
      ({ rawRequest: { headers, ip } }) as unknown as Parameters<typeof clientIpFromRequest>[0];
    assert.equal(clientIpFromRequest(req({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' })), '1.2.3.4');
    assert.equal(clientIpFromRequest(req({}, '5.6.7.8')), '5.6.7.8');
    assert.equal(clientIpFromRequest(req({})), null);
    assert.equal(clientIpFromRequest({ rawRequest: undefined } as never), null);
  });

  it('stores the IP only as a stable salted hash', () => {
    const h = hashClientIp('1.2.3.4');
    assert.equal(h, hashClientIp('1.2.3.4'));
    assert.notEqual(h, hashClientIp('1.2.3.5'));
    assert.equal(h.length, 32);
    assert.doesNotMatch(h, /1\.2\.3\.4/);
  });

  it('rate limits per IP before saving and mutes alerts past the hourly ceiling', () => {
    assert.equal(IP_LIMIT_PER_HOUR, 5);
    assert.equal(GLOBAL_ALERT_LIMIT_PER_HOUR, 30);
    const handler = src.slice(src.indexOf('export async function submitCustomerQuickLeadHandler'));
    const ipCheck = handler.indexOf('ipCount > IP_LIMIT_PER_HOUR');
    const save = handler.indexOf('await col.add(');
    assert.ok(ipCheck > 0 && ipCheck < save, 'IP limit runs before the lead is written');
    assert.match(handler, /'resource-exhausted'/);
    assert.match(handler, /if \(!alertsSuppressed\)/);
    assert.match(handler, /alertSuppressed: true/);
    // Honeypot short-circuits before anything is read or written.
    const honeypot = handler.indexOf('request.data?.website');
    assert.ok(honeypot > 0 && honeypot < handler.indexOf('col.where('));
  });

  it('never creates a job — only the customer_quick_leads collection', () => {
    assert.equal(CUSTOMER_QUICK_LEADS_COLLECTION, 'customer_quick_leads');
    assert.doesNotMatch(src, /collection\(['"]jobs['"]\)/);
    assert.doesNotMatch(src, /createCustomerJobRequest\(/);
  });

  it('dedupes open requests per phone and caps them', () => {
    assert.equal(MAX_OPEN_LEADS_PER_PHONE, 5);
    const handler = src.slice(src.indexOf('export async function submitCustomerQuickLeadHandler'));
    assert.match(handler, /doc\.data\(\)\.category === category/);
    assert.match(handler, /open\.length >= MAX_OPEN_LEADS_PER_PHONE/);
  });

  it('alerts reuse the shared recipient owner instead of copying it', () => {
    assert.match(providerSrc, /export async function resolveLeadAlertRecipient\(/);
    assert.doesNotMatch(providerSrc, /function resolveAlertRecipient\(/);
    assert.match(
      src,
      /import \{[^}]*\bresolveLeadAlertRecipient,[^}]*\bsanitizeAttribution,[^}]*\} from '\.\/provider_quick_lead'/,
    );
    for (const fn of ['async function emailTeam', 'async function pushTeam']) {
      const start = src.indexOf(fn);
      assert.ok(start >= 0, fn);
      const body = src.slice(start, src.indexOf('\n}\n', start));
      assert.match(body, /try \{[\s\S]*\} catch \(error\)/);
      assert.match(body, /ALERT_TIMEOUT_MS/);
    }
  });

  it('recognises an usta applying through the customer form (2026-12-06)', () => {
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
      assert.equal(detectProviderIntent(usta), true, usta);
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
      assert.equal(detectProviderIntent(customer), false, customer);
    }
    assert.equal(detectProviderIntent('', 'Boya Ustasıyım'), true);
    assert.equal(foldTurkish('FAYANSÇIYIM'), 'fayansciyim');
  });

  it('flags the usta row, skips the customer alert and forwards it to the usta list', () => {
    const handler = src.slice(src.indexOf('export async function submitCustomerQuickLeadHandler'));
    assert.match(handler, /detectProviderIntent\(note, fullName\)/);
    assert.match(handler, /providerIntent \? \{ providerIntent: true \} : \{\}/);
    assert.match(handler, /if \(providerIntent\) \{[\s\S]*forwardToProviderLeads\([\s\S]*\} else if \(!alertsSuppressed\)/);
    const forward = src.slice(src.indexOf('async function forwardToProviderLeads'));
    assert.match(forward, /collection\(PROVIDER_QUICK_LEADS_COLLECTION\)/);
    assert.match(forward, /where\('phone', '==', params\.phone\)/);
    assert.match(forward, /source: 'halletsin_form'/);
    assert.match(forward, /try \{[\s\S]*\} catch \(error\)/);
    assert.match(providerSrc, /export async function alertTeamOfNewLead\(/);
  });

  it('product page waitlist: a district of İzmir and a well-formed product id, nothing else (19 Dec)', () => {
    assert.equal(PRODUCT_WAITLIST_SOURCE, 'urun_bekleme');
    assert.equal(sanitizeCategory(PRODUCT_WAITLIST_CATEGORY), PRODUCT_WAITLIST_CATEGORY);
    assert.deepEqual(readProductWaitlist({ district: ' Torbalı ', listingId: 'U9s1GjMiRkeIpQaa3HoP' }), {
      district: 'Torbalı',
      listingId: 'U9s1GjMiRkeIpQaa3HoP',
    });
    const refused = (data: Record<string, unknown> | undefined, message: RegExp) =>
      assert.throws(() => readProductWaitlist(data), (e: { code?: string; message?: string }) =>
        e.code === 'invalid-argument' && message.test(String(e.message)));
    refused({ district: 'Ankara', listingId: 'U9s1GjMiRkeIpQaa3HoP' }, /ilçenizi seçin/);
    refused({ district: '<script>', listingId: 'U9s1GjMiRkeIpQaa3HoP' }, /ilçenizi seçin/);
    refused({ listingId: 'U9s1GjMiRkeIpQaa3HoP' }, /ilçenizi seçin/);
    refused({ district: 'Torbalı', listingId: '../users/x' }, /Ürün bulunamadı/);
    refused({ district: 'Torbalı' }, /Ürün bulunamadı/);
    refused(undefined, /ilçenizi seçin/);
    // The note the CRM card shows is built here, bounded and without control characters.
    assert.equal(productWaitlistNote('Kristal Avize', 'Torbalı'), 'Bekleme listesi: Kristal Avize · İlçe: Torbalı');
    assert.ok(productWaitlistNote('x'.repeat(900), 'Torbalı').length <= 500);
    assert.doesNotMatch(productWaitlistNote('a\nb', 'Torbalı'), /\n/);
  });

  it('a waitlist row is marked, reads the product itself, and is neither an order nor a call-now alert (19 Dec)', () => {
    const handler = src.slice(src.indexOf('export async function submitCustomerQuickLeadHandler'));
    assert.match(handler, /request\.data\?\.source === PRODUCT_WAITLIST_SOURCE \? readProductWaitlist\(request\.data\) : null/);
    assert.match(handler, /source: PRODUCT_WAITLIST_SOURCE, district: waitlist\.district, listingId: waitlist\.listingId/);
    // The product title comes from the listing, after the honeypot and never from the visitor.
    const titleRead = handler.indexOf('waitlistProductTitle(waitlist.listingId)');
    assert.ok(titleRead > handler.indexOf('request.data?.website'));
    const title = src.slice(src.indexOf('async function waitlistProductTitle'));
    assert.match(title, /listing\.isTestData === true \|\| String\(listing\.status \?\? ''\) !== 'active'/);
    // Same phone, same product, same district: one row. The usual limits still run before the write.
    assert.match(handler, /doc\.data\(\)\.listingId === waitlist\.listingId && doc\.data\(\)\.district === waitlist\.district/);
    assert.ok(handler.indexOf('ipCount > IP_LIMIT_PER_HOUR') < handler.indexOf('await col.add('));
    // No "Soğumadan arayın" e-mail or push, and never read as an usta application.
    assert.match(handler, /\} else if \(!alertsSuppressed\) \{[\s\S]*?if \(!waitlist\) \{\s*await Promise\.all\(\[\s*emailTeam\(/);
    assert.match(handler, /const providerIntent = !waitlist && detectProviderIntent\(note, fullName\)/);
    assert.doesNotMatch(src, /productOrders|createProductOrder/);
  });

  it('answers in both regions: the product page calls the European copy (19 Dec)', () => {
    const regions = (submitCustomerQuickLead as unknown as { __endpoint: { region?: string[] } }).__endpoint.region;
    assert.deepEqual(regions, ['us-central1', 'europe-west1']);
    const page = readFileSync(join(root, '..', 'web', 'go', 'urun.html'), 'utf8');
    assert.match(page, /publicCall\('submitCustomerQuickLead', \{\s*source: 'urun_bekleme', phone, district: name, listingId, attribution,/);
    assert.match(page, /Bu bir sipariş değildir, ödeme alınmaz\./);
    assert.match(page, /id="wait-website"/);
    // /go/halletsin keeps its own address.
    const halletsin = readFileSync(join(root, '..', 'web', 'go', 'halletsin.html'), 'utf8');
    assert.match(halletsin, /us-central1-cleanza-d4662\.cloudfunctions\.net\/submitCustomerQuickLead/);
  });

  it('is registered and bounded', () => {
    assert.match(indexSrc, /import \{ submitCustomerQuickLead \} from '\.\/marketplace\/customer_quick_lead'/);
    assert.match(indexSrc, /\r?\n {2}submitCustomerQuickLead,\r?\n/);
    assert.match(src, /maxInstances: 5/);
  });

  it('rules: staff-only, status-only updates, no client create', () => {
    const start = rulesSrc.indexOf('match /customer_quick_leads/{leadId}');
    assert.ok(start >= 0);
    const block = rulesSrc.slice(start, start + rulesSrc.slice(start).search(/\r?\n {4}\}\r?\n/));
    assert.match(block, /allow read, delete: if isActiveStaff\(\);/);
    assert.match(block, /affectedKeys\(\)\.hasOnly\(\['status'\]\)/);
    assert.match(block, /allow create: if false;/);
  });
});
