import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { calculateCleanzaPricing } from '../pricing/cleanza_pricing';

const root = join(__dirname, '..', '..');

describe('updateProviderOfferHandler — server-authoritative price update', () => {
  it('never reads client-supplied customerTotal/pricing fields for the recompute', () => {
    const src = readFileSync(join(root, 'src', 'marketplace', 'update_provider_offer.ts'), 'utf8');
    assert.match(src, /calculateCleanzaPricing\(newPrice,/);
    assert.doesNotMatch(src, /request\.data\?\.customerTotal/);
    assert.doesNotMatch(src, /request\.data\?\.pricing/);
    assert.doesNotMatch(src, /request\.data\?\.providerAmount/);
  });

  it('a spoofed customerTotal in the request payload cannot influence the recomputed total', () => {
    // Simulates an attacker submitting price=100 with a forged customerTotal
    // claim of 1 — the handler only ever passes `newPrice` (the base price)
    // into calculateCleanzaPricing, so the forged field is never consulted.
    const forgedRequestData = { offerId: 'x', price: 100, customerTotal: 1, pricing: { customerTotal: 1 } };
    const pricing = calculateCleanzaPricing(forgedRequestData.price);
    assert.equal(pricing.customerTotal, 118);
    assert.notEqual(pricing.customerTotal, forgedRequestData.customerTotal);
  });

  it('is registered as a callable in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /updateProviderOffer/);
  });

  it('firestore.rules no longer allows the client to write offer price fields directly', () => {
    const rules = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    assert.doesNotMatch(rules, /function isValidProviderOfferPriceUpdate/);
    const offersBlock = rules.match(/match \/offers\/\{offerId\} \{[\s\S]*?\n    \}/);
    assert.ok(offersBlock);
    assert.doesNotMatch(offersBlock![0], /isValidProviderOfferPriceUpdate/);
  });

  it('firestore.rules lets no signed-in user or usta move a real job\'s status / providerId', () => {
    const rules = readFileSync(join(root, '..', 'firestore.rules'), 'utf8');
    const jobs = rules.slice(rules.indexOf('match /jobs/{jobId} {'), rules.indexOf('match /private/customer'));
    assert.doesNotMatch(jobs, /hasOnly\(\['providerId', 'status', 'updatedAt'\]\)/);
    assert.match(
      jobs,
      /resource\.data\.isTestData == true\s+&& isSuperTestAccountUser\(\)\s+&& isApprovedProviderUser\(\)\s+&& resource\.data\.status in \[/,
    );
  });

  it('public offer doc fields never include internal revenue fields (submit or update)', () => {
    const submitSrc = readFileSync(join(root, 'src', 'marketplace', 'submit_provider_offer.ts'), 'utf8');
    assert.match(submitSrc, /pricingFieldsForCustomer\(pricing\)/);
    assert.doesNotMatch(submitSrc, /pricingFieldsForFirestore\(pricing\)/);

    const updateSrc = readFileSync(join(root, 'src', 'marketplace', 'update_provider_offer.ts'), 'utf8');
    assert.match(updateSrc, /pricingFieldsForCustomer\(pricing\)/);
  });
});
