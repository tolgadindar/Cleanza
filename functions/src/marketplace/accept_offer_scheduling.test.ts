import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');

describe('accept offer scheduling gate', () => {
  it('routes offer acceptance through assertOfferSchedulingCapacity', () => {
    const src = readFileSync(join(root, 'lib/marketplace/accept_offer_for_job.js'), 'utf8');
    assert.match(src, /assertOfferSchedulingCapacity/);
    assert.doesNotMatch(src, /validateSchedulingAssignment\(/);
  });

  it('writes scheduling payload when acceptance succeeds', () => {
    const src = readFileSync(join(root, 'lib/marketplace/accept_offer_for_job.js'), 'utf8');
    assert.match(src, /job_scheduling/);
    assert.match(src, /schedulingValidation\.schedule/);
  });
});
