import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'corporate_invoice.ts'), 'utf8');
const handlerBody = src.slice(
  src.indexOf('export async function getCorporateJobInvoiceDataHandler'),
  src.indexOf('export const getCorporateJobInvoiceData'),
);

describe('P2: getCorporateJobInvoiceData — internal corporate invoice record, not official e-Fatura', () => {
  it('is explicitly marked as not an official e-Fatura', () => {
    assert.match(handlerBody, /isOfficialEInvoice: false/);
  });

  it('only lets an org member with finance authority read invoice data', () => {
    assert.match(handlerBody, /membershipCanFinance\(membership\)/);
    assert.match(handlerBody, /permission-denied/);
  });

  it('rejects jobs that are not corporate (no organizationId)', () => {
    assert.match(handlerBody, /!organizationId/);
    assert.match(handlerBody, /Bu iş kurumsal bir işe ait değil/);
  });

  it('refuses to produce an invoice unless a payment was actually captured', () => {
    assert.match(
      src,
      /CAPTURED_PAYMENT_STATES = new Set\(\[\s*'paid_held',\s*'provider_release_approved',\s*'release_pending',\s*'release_failed',\s*\]\)/,
    );
    assert.match(handlerBody, /!CAPTURED_PAYMENT_STATES\.has\(state\)/);
  });

  it('computes amounts from the server-stored payment record — never trusts client-supplied pricing', () => {
    assert.match(handlerBody, /payment\.grossMinor/);
    assert.match(handlerBody, /payment\.providerAmountMinor/);
    assert.doesNotMatch(handlerBody, /request\.data\?\.(customerTotal|amount|price)/);
  });

  it('uses the fixed platform VAT rate, not an admin-editable override', () => {
    assert.match(handlerBody, /DEFAULT_FINANCE_CONFIG\.vatRate/);
  });

  it('is registered as a callable in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /getCorporateJobInvoiceData/);
  });
});
