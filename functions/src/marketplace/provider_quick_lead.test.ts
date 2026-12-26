import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  buildLeadAlertEmail,
  isSellerCallback,
  sellerTradeLabels,
  sanitizeAttribution,
  sanitizeExperienceBand,
  sanitizeLeadCity,
  sanitizeTrades,
} from './provider_quick_lead';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'provider_quick_lead.ts'), 'utf8');

describe('usta ad funnel: provider quick lead', () => {
  it('uses a distinct email subject and CRM location only for a seller application', () => {
    const lead = { fullName: 'Örnek Satıcı', phone: '+905550001122' };
    const seller = buildLeadAlertEmail({ ...lead, attribution: {
      funnel: 'satici_html', utm_campaign: 'usta_urun_montaj',
    } });
    assert.match(seller.subject, /^Yeni satıcı başvurusu:/);
    assert.match(seller.body, /Ustalar > Hızlı Başvurular/);
    assert.match(buildLeadAlertEmail({ ...lead, attribution: null }).subject, /^Yeni usta başvurusu:/);
  });
  it('adds the visible CRM seller trade without replacing existing trades or duplicating it', () => {
    assert.deepEqual(sellerTradeLabels(['Elektrik']), ['Elektrik', 'Ürün satışı ve montajı']);
    assert.deepEqual(sellerTradeLabels(undefined), ['Ürün satışı ve montajı']);
    assert.equal(sellerTradeLabels(['Ürün satışı ve montajı']), null);
  });
  it('requires explicit seller intent and a matching campaign for the two-field path', () => {
    assert.equal(isSellerCallback(null), false);
    assert.equal(isSellerCallback({ funnel: 'usta_html', utm_campaign: 'usta_urun_montaj' }), false);
    assert.equal(isSellerCallback({ funnel: 'satici_html', utm_campaign: 'usta_izmir' }), false);
    for (const campaign of ['usta_urun_montaj', 'satici_firma']) {
      assert.equal(isSellerCallback({ funnel: 'satici_html', utm_campaign: campaign }), true);
    }
  });
  it('keeps only known short attribution fields and strips unsafe characters', () => {
    const out = sanitizeAttribution({
      utm_source: 'meta',
      utm_medium: 'paid',
      utm_campaign: 'usta_izmir',
      evil: '<script>alert(1)</script>',
      utm_content: '<b>x</b>',
    });
    assert.deepEqual(out, {
      utm_source: 'meta',
      utm_medium: 'paid',
      utm_campaign: 'usta_izmir',
      utm_content: 'bxb',
    });
  });

  it('returns null for missing or empty attribution', () => {
    assert.equal(sanitizeAttribution(undefined), null);
    assert.equal(sanitizeAttribution('x'), null);
    assert.equal(sanitizeAttribution({ utm_source: '   ' }), null);
  });

  it('truncates very long attribution values', () => {
    const out = sanitizeAttribution({ utm_campaign: 'a'.repeat(500) });
    assert.equal(out?.utm_campaign.length, 80);
  });

  it('keeps Google click ids whole or not at all', () => {
    const gclid = `Cj0KCQiA-${'aB3_'.repeat(30)}`;
    assert.deepEqual(sanitizeAttribution({ gclid, gbraid: '0AAAAAo_x-1', wbraid: 'CkEKCQ' }), {
      gclid, gbraid: '0AAAAAo_x-1', wbraid: 'CkEKCQ',
    });
    for (const bad of ['', 'a b', '<script>', 'x'.repeat(513), 5]) {
      assert.equal(sanitizeAttribution({ gclid: bad }), null);
    }
  });

  it('marks ad consent only next to a click id', () => {
    assert.deepEqual(sanitizeAttribution({ gclid: 'abc', ad_consent: 'yes' }), { gclid: 'abc', ad_consent: 'yes' });
    assert.deepEqual(sanitizeAttribution({ gclid: 'abc', ad_consent: 'no' }), { gclid: 'abc' });
    assert.deepEqual(sanitizeAttribution({ utm_source: 'google', ad_consent: 'yes' }), { utm_source: 'google' });
  });

  it('the ad pages load the Google tag only after consent and report the right conversions', () => {
    const repo = join(root, '..');
    const go = (name: string) => readFileSync(join(repo, 'web', 'go', name), 'utf8').replace(/\r\n/g, '\n');
    const customer = go('halletsin.html');
    const provider = go('usta-basvuru.html');
    const label = /_googleAdsLeadConversionLabel = '([^']+)'/.exec(
      readFileSync(join(repo, 'lib', 'services', 'analytics_service.dart'), 'utf8'))![1];
    assert.ok(customer.includes(`var ADS_LEAD_LABEL = '${label}';`));
    for (const page of [customer, provider]) {
      // Injected by script once, never a <script src> in the markup.
      assert.doesNotMatch(page, /<script[^>]+googletagmanager/);
      assert.equal(page.split('googletagmanager.com/gtag/js').length, 2);
      assert.match(page, /var ADS_ID = 'AW-18548590476';/);
      assert.match(page, /window\.gtag\('config', ADS_ID\);/);
      assert.match(page, /\['gclid','gbraid','wbraid'\]/);
    }
    assert.match(customer, /if \(stored === 'yes'\) enableMeasurement\(\);/);
    assert.match(customer, /if \(!lead\.usta\) \{[^}]*\}\)\);\n {6}track\('conversion', \{ send_to: ADS_LEAD_LABEL, transaction_id: lead\.id \}\);/);
    assert.match(provider, /if \(stored === 'yes'\) enableMeasurement\(\);/);
    assert.match(provider, /window\.gtag\('event', 'seller_application_submitted', params\)/);
    // A seller is not a customer conversion.
    assert.doesNotMatch(provider, /RqWuCOe|'conversion'/);
  });

  it('the team alert has name, phone, a WhatsApp link and the campaign', () => {
    const { subject, body } = buildLeadAlertEmail({
      fullName: 'Ahmet Usta',
      phone: '+905551112233',
      attribution: { utm_source: 'meta', utm_campaign: 'usta_izmir' },
    });
    assert.match(subject, /Ahmet Usta/);
    assert.match(body, /\+905551112233/);
    assert.match(body, /https:\/\/wa\.me\/905551112233/);
    assert.match(body, /usta_izmir/);
  });

  it('the alert works without attribution', () => {
    const { body } = buildLeadAlertEmail({
      fullName: 'Ayşe',
      phone: '+905551112233',
      attribution: null,
    });
    assert.match(body, /bilinmiyor/);
  });

  it('a failing alert never blocks or fails the application', () => {
    // The lead is written first; each alert channel is best-effort in its own try/catch.
    assert.match(src, /await alertTeamOfNewLead\(/);
    for (const fn of ['async function emailTeamOfNewLead', 'async function pushTeamOfNewLead']) {
      const start = src.indexOf(fn);
      assert.ok(start >= 0, `${fn} exists`);
      const body = src.slice(start, src.indexOf('\n}\n', start));
      assert.match(body, /try \{[\s\S]*\} catch \(error\)/);
      assert.match(body, /ALERT_TIMEOUT_MS/);
    }
  });

  it('also pushes the lead to CRM staff devices, independent of the email secrets', () => {
    // Email was silently dead in production (EMAIL_PROVIDER not smtp), so push
    // through the same owner as new-job/new-signup alerts is the second channel.
    assert.match(src, /from '\.\.\/notifications\/staff_alert'/);
    assert.match(src, /notifyStaffOfEvent\(\s*'Yeni usta başvurusu'/);
    assert.match(src, /type: 'provider_quick_lead'/);
    assert.match(src, /Promise\.all\(\[emailTeamOfNewLead\(params\), pushTeamOfNewLead\(params\)\]\)/);
  });

  it('declares the email and SMS secrets it needs at runtime', () => {
    assert.match(
      src,
      /secrets: \[\.\.\.NOTIFICATION_EMAIL_SECRETS, \.\.\.NOTIFICATION_SMS_SECRETS\]/,
    );
  });

  it('keeps short printable trade labels, deduplicated, in the given order', () => {
    assert.deepEqual(
      sanitizeTrades(['Elektrik', 'Su <Tesisatı>', 'Elektrik', 7, 'Boya/Badana', '   ']),
      ['Elektrik', 'Su Tesisatı', 'Boya/Badana'],
    );
    assert.deepEqual(sanitizeTrades('Elektrik'), []);
    assert.deepEqual(sanitizeTrades(undefined), []);
  });

  it('caps the number and length of trades', () => {
    const many = Array.from({ length: 50 }, (_, i) => `Is ${i}`);
    assert.equal(sanitizeTrades(many).length, 20);
    assert.equal(sanitizeTrades(['a'.repeat(200)])[0].length, 40);
  });

  it('accepts every canonical app category label (15), not just a hand-written 9', () => {
    const canonical = [
      'Temizlik', 'Su Tesisatı', 'Elektrik', 'Boya/Badana', 'Montaj', 'Tadilat',
      'Beyaz Eşya', 'Kombi ve Klima', 'Peyzaj', 'Kapı/Pencere', 'İlaçlama / Haşere',
      'Periyodik Bakım', 'Çilingir', 'Su Arıtma', 'Demir Doğrama',
    ];
    assert.deepEqual(sanitizeTrades(canonical), canonical);
  });

  it('accepts only the defined experience bands', () => {
    assert.equal(sanitizeExperienceBand('6-10'), '6-10');
    assert.equal(sanitizeExperienceBand('10+'), '10+');
    assert.equal(sanitizeExperienceBand('99'), null);
    assert.equal(sanitizeExperienceBand(5), null);
  });

  it('the team alert shows trades and experience so staff can qualify before calling', () => {
    const { body } = buildLeadAlertEmail({
      fullName: 'Ahmet Usta',
      phone: '+905551112233',
      attribution: null,
      trades: ['Elektrik', 'Montaj'],
      experienceBand: '6-10',
    });
    assert.match(body, /Elektrik, Montaj/);
    assert.match(body, /6-10 yıl/);
  });

  it('keeps the province only when it is one of the 81, spelled as the list has it', () => {
    assert.equal(sanitizeLeadCity('İzmir'), 'İzmir');
    assert.equal(sanitizeLeadCity(' ankara '), 'Ankara');
    assert.equal(sanitizeLeadCity('İSTANBUL'), 'İstanbul');
    assert.equal(sanitizeLeadCity('Atlantis'), null);
    assert.equal(sanitizeLeadCity('<script>'), null);
    assert.equal(sanitizeLeadCity(undefined), null);
    assert.equal(sanitizeLeadCity(35), null);
  });

  it('the team alert names the province, and says so when it is missing', () => {
    const base = { fullName: 'Ahmet Usta', phone: '+905551112233', attribution: null };
    assert.match(buildLeadAlertEmail({ ...base, city: 'Ankara' }).body, /İl: Ankara/);
    assert.match(buildLeadAlertEmail(base).body, /İl: belirtmedi/);
  });

  it('the province is saved on new, returning and seller applications, never overwritten', () => {
    const handler = src.slice(src.indexOf('async function saveSellerCallback'));
    assert.match(handler, /city && !old\.get\('city'\)/);
    assert.match(handler, /city && !current\.city/);
    assert.equal((handler.match(/\.\.\.\(city \? \{ city \} : \{\}\)/g) ?? []).length, 2);
  });

  it('the web form asks for the province and sends it in both variants', () => {
    const page = readFileSync(join(__dirname, '../../../web/go/usta-basvuru.html'), 'utf8');
    assert.match(page, /<select id="city"/);
    assert.match(page, /data\.city = city/);
    assert.doesNotMatch(page, /İzmir’de montajla/);
    const listed = JSON.parse(page.slice(page.indexOf('var PROVINCES = ') + 16, page.indexOf('];', page.indexOf('var PROVINCES = ')) + 1));
    assert.equal(listed.length, 81);
    for (const name of listed) assert.equal(sanitizeLeadCity(name), name);
  });

  it('a returning applicant only fills missing trade/experience, never overwrites', () => {
    const handler = src.slice(src.indexOf('export async function submitProviderQuickLeadHandler'));
    assert.match(handler, /!\(Array\.isArray\(current\.trades\)/);
    assert.match(handler, /!current\.experienceBand/);
  });
});
