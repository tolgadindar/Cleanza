import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_FINANCE_CONFIG } from './cleanza_pricing';
import { readFinanceConfig } from './finance_config';

const root = join(__dirname, '..', '..');

describe('readFinanceConfig — commission/VAT/iyzico rates are not admin-editable', () => {
  it('resolves to the fixed defaults, ignoring any system_settings/finance document', async () => {
    const config = await readFinanceConfig();
    assert.deepEqual(config, DEFAULT_FINANCE_CONFIG);
  });

  it('no longer reads system_settings/finance from Firestore', () => {
    const src = readFileSync(join(root, 'src', 'pricing', 'finance_config.ts'), 'utf8');
    assert.doesNotMatch(src, /collection\('system_settings'\)/);
    assert.doesNotMatch(src, /admin\.firestore\(\)/);
  });

  it('the three call sites (iyzico checkout, team system, offer admin financials) still resolve to the same fixed config as offer submit', () => {
    const iyzico = readFileSync(join(root, 'src', 'payments', 'iyzico_checkout.ts'), 'utf8');
    const team = readFileSync(join(root, 'src', 'marketplace', 'team_system.ts'), 'utf8');
    const adminFinancials = readFileSync(join(root, 'src', 'pricing', 'offer_admin_financials.ts'), 'utf8');
    for (const src of [iyzico, team, adminFinancials]) {
      assert.match(src, /readFinanceConfig\(\)/);
    }
  });
});
