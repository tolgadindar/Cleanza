import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  buildLeadAlertEmail,
  sanitizeAttribution,
  sanitizeExperienceBand,
  sanitizeTrades,
} from './provider_quick_lead';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'provider_quick_lead.ts'), 'utf8');

describe('usta ad funnel: provider quick lead', () => {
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

  it('declares the email secrets the alert needs at runtime', () => {
    assert.match(src, /secrets: \[\.\.\.NOTIFICATION_EMAIL_SECRETS\]/);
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

  it('a returning applicant only fills missing trade/experience, never overwrites', () => {
    const handler = src.slice(src.indexOf('export async function submitProviderQuickLeadHandler'));
    assert.match(handler, /!\(Array\.isArray\(current\.trades\)/);
    assert.match(handler, /!current\.experienceBand/);
  });
});
