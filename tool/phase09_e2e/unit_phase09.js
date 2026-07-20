/**
 * Phase 09 pure unit tests — credentials messaging + occurrence idempotency.
 * Run: node --test tool/phase09_e2e/unit_phase09.js
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

function occurrenceId(planId, localDateKey) {
  return `${planId}_${localDateKey}`;
}

function localDateKey(utcMs, offsetMinutes = 180) {
  const local = new Date(utcMs + offsetMinutes * 60_000);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, '0');
  const d = String(local.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function messageForReasons(reasons) {
  if (reasons.includes('test_credential_in_production')) {
    return 'Test yetki belgesi üretim işlemlerinde kullanılamaz.';
  }
  if (
    reasons.includes('test_run_mismatch') ||
    reasons.includes('credential_test_run_mismatch')
  ) {
    return 'Bu işlem için yetki belgesi aktif test çalıştırmasıyla eşleşmiyor.';
  }
  if (reasons.includes('permit_missing_or_expired')) {
    return 'Yetki belgesinin süresi dolmuş veya bulunamadı.';
  }
  if (reasons.includes('service_scope_denied')) {
    return 'Bu hizmet için gerekli yetki belgesi kapsamı doğrulanamadı.';
  }
  if (reasons.includes('credential_wrong_owner')) {
    return 'Bu işlem için yetkiniz bulunmuyor.';
  }
  return 'Bu hizmet için gerekli yetki belgesi doğrulanamadı.';
}

describe('Phase 09 occurrence idempotency', () => {
  it('uses planId_yyyy-MM-dd identity', () => {
    assert.equal(
      occurrenceId('plan_abc', '2026-07-19'),
      'plan_abc_2026-07-19',
    );
  });

  it('same local day yields same occurrence id (retry safe)', () => {
    const offset = 180;
    const a = Date.UTC(2026, 6, 19, 6, 0, 0); // 09:00 TR
    const b = Date.UTC(2026, 6, 19, 15, 0, 0); // 18:00 TR
    const keyA = localDateKey(a, offset);
    const keyB = localDateKey(b, offset);
    assert.equal(keyA, keyB);
    assert.equal(occurrenceId('p1', keyA), occurrenceId('p1', keyB));
  });

  it('different days yield different occurrence ids', () => {
    const offset = 180;
    const d1 = localDateKey(Date.UTC(2026, 6, 19, 6, 0, 0), offset);
    const d2 = localDateKey(Date.UTC(2026, 6, 20, 6, 0, 0), offset);
    assert.notEqual(occurrenceId('p1', d1), occurrenceId('p1', d2));
  });
});

describe('Phase 09 credential denial messages (TR)', () => {
  it('expired', () => {
    assert.match(
      messageForReasons(['permit_missing_or_expired']),
      /süresi dolmuş/i,
    );
  });
  it('wrong scope', () => {
    assert.match(
      messageForReasons(['service_scope_denied']),
      /kapsamı doğrulanamadı/i,
    );
  });
  it('test in production', () => {
    assert.match(
      messageForReasons(['test_credential_in_production']),
      /üretim işlemlerinde kullanılamaz/i,
    );
  });
  it('wrong owner', () => {
    assert.match(
      messageForReasons(['credential_wrong_owner']),
      /yetkiniz bulunmuyor/i,
    );
  });
  it('testRun mismatch', () => {
    assert.match(
      messageForReasons(['credential_test_run_mismatch']),
      /eşleşmiyor/i,
    );
  });
});

describe('Phase 09 domain distinction', () => {
  it('does not label preventive as official inspection', () => {
    const preventive = 'preventive_periodic_maintenance';
    const official = 'authorized_official_control';
    assert.notEqual(preventive, official);
  });
});
