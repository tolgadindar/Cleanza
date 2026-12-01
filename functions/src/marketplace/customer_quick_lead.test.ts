import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  buildCustomerLeadAlertEmail,
  CUSTOMER_QUICK_LEADS_COLLECTION,
  MAX_OPEN_LEADS_PER_PHONE,
  sanitizeCategory,
  sanitizeFreeText,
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

  it('alert email carries the service, WhatsApp link and campaign', () => {
    const { subject, body } = buildCustomerLeadAlertEmail({
      category: 'Tadilat',
      phone: '+905321234567',
      fullName: '',
      note: '',
      attribution: { utm_source: 'meta', utm_campaign: 'musteri_izmir' },
    });
    assert.match(subject, /Tadilat/);
    assert.match(body, /https:\/\/wa\.me\/905321234567/);
    assert.match(body, /belirtmedi/);
    assert.match(body, /meta \/ kampanya: musteri_izmir/);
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
    assert.match(src, /import \{ resolveLeadAlertRecipient, sanitizeAttribution \} from '\.\/provider_quick_lead'/);
    for (const fn of ['async function emailTeam', 'async function pushTeam']) {
      const start = src.indexOf(fn);
      assert.ok(start >= 0, fn);
      const body = src.slice(start, src.indexOf('\n}\n', start));
      assert.match(body, /try \{[\s\S]*\} catch \(error\)/);
      assert.match(body, /ALERT_TIMEOUT_MS/);
    }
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
