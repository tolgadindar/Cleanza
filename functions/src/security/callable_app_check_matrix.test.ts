import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import {
  ENFORCE_NOW_CALLABLES,
  PHASE20_SENSITIVE_CALLABLES,
} from './app_check_policy';

const srcRoot = join(__dirname, '..', '..', 'src');

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (full.endsWith('.ts')) acc.push(full);
  }
  return acc;
}

const allSrc = walk(srcRoot).map((f) => readFileSync(f, 'utf8')).join('\n');

test('Phase 20 sensitive callables are documented in rollout matrix', () => {
  const required = [
    'sendPlatformMessage',
    'markPlatformMessagesRead',
    'reportPlatformMessage',
    'blockPlatformParticipant',
    'getPlatformUnreadCount',
    'createCustomerJobRequest',
    'submitProviderOffer',
    'claimVerifiedPhone',
    'auditPhoneIdentityConflicts',
    'listCustomerSavedAddresses',
    'upsertCustomerSavedAddress',
    'archiveCustomerSavedAddress',
    'saveCustomerPriceEstimate',
    'listCustomerPriceEstimates',
    'getCustomerPriceEstimateRecord',
    'searchMarketplaceProviders',
    'getProviderAcademyStatus',
  ];
  const documented = new Set(PHASE20_SENSITIVE_CALLABLES.map((e) => e.name));
  for (const name of required) {
    assert.ok(documented.has(name), `missing matrix entry: ${name}`);
  }
});

test('Phase 20 callables remain monitor phase (not enforce) until client rollout', () => {
  for (const entry of PHASE20_SENSITIVE_CALLABLES) {
    assert.equal(entry.enforceAppCheck, false, entry.name);
    assert.equal(entry.rolloutClass, 'monitor_then_enforce', entry.name);
  }
});

test('payment and CRM callables enforce App Check in source', () => {
  for (const name of ENFORCE_NOW_CALLABLES) {
    const marker = `export const ${name}`;
    const idx = allSrc.indexOf(marker);
    assert.ok(idx >= 0, `missing export ${name}`);
    const slice = allSrc.slice(idx, idx + 600);
    assert.match(slice, /enforceAppCheck:\s*true/, `expected enforceAppCheck: true for ${name}`);
  }
});

test('observeAppCheckToken does not call getToken', () => {
  const policySrc = readFileSync(join(srcRoot, 'security', 'app_check_policy.ts'), 'utf8');
  assert.doesNotMatch(policySrc, /getToken\s*\(/);
});

test('marketplace search sanitizes provider fields', () => {
  const searchSrc = readFileSync(join(srcRoot, 'marketplace', 'marketplace_search.ts'), 'utf8');
  assert.match(searchSrc, /sanitizeProviderResult/);
  assert.doesNotMatch(searchSrc, /iban|identityNumber/i);
});

test('sensitive handlers wire observeAppCheckToken', () => {
  const messaging = readFileSync(join(srcRoot, 'messaging', 'platform_message_system.ts'), 'utf8');
  assert.match(messaging, /observeAppCheckToken\(request, 'sendPlatformMessage'\)/);
  const jobCreate = readFileSync(join(srcRoot, 'marketplace', 'create_customer_job_request.ts'), 'utf8');
  assert.match(jobCreate, /observeAppCheckToken\(request, 'createCustomerJobRequest'\)/);
});
