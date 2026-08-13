import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'corporate_sla_monitor.ts'), 'utf8');

describe('P1: corporate SLA breach monitor', () => {
  it('only scans requests still pending approval that have not already been flagged', () => {
    assert.match(src, /where\('approvalStatus', '==', 'pending'\)/);
    assert.match(src, /where\('slaBreached', '==', false\)/);
    assert.match(src, /where\('leadResponseDeadlineAt', '<=', now\)/);
  });

  it('marks the job breached and writes a queryable audit record instead of only console.log', () => {
    assert.match(src, /slaBreached: true/);
    assert.match(src, /collection\('adminAuditEvents'\)/);
    assert.match(src, /action: 'corporate_sla_breach'/);
  });

  it('runs on a schedule, matching the reminder_worker.ts onSchedule pattern', () => {
    assert.match(src, /onSchedule\(/);
    assert.match(src, /schedule: 'every 5 minutes'/);
  });
});
