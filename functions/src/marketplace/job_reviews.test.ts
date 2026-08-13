import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { __jobReviewsTestHelpers } from './job_reviews';

const { REVIEWABLE_STATUSES, isValidRating, resolveReviewedProviderId } = __jobReviewsTestHelpers;

describe('job_reviews validation helpers (usta profili genişletmesi)', () => {
  it('REVIEWABLE_STATUSES only includes genuinely finished states, not cancellations', () => {
    assert.ok(REVIEWABLE_STATUSES.has('completed'));
    assert.ok(REVIEWABLE_STATUSES.has('project_completed'));
    assert.equal(REVIEWABLE_STATUSES.has('cancelled'), false);
    assert.equal(REVIEWABLE_STATUSES.has('customer_cancelled'), false);
    assert.equal(REVIEWABLE_STATUSES.has('rejected'), false);
  });

  it('isValidRating accepts only integers 1-5', () => {
    assert.equal(isValidRating(1), true);
    assert.equal(isValidRating(5), true);
    assert.equal(isValidRating(3), true);
    assert.equal(isValidRating(0), false);
    assert.equal(isValidRating(6), false);
    assert.equal(isValidRating(3.5), false);
    assert.equal(isValidRating('5'), true); // Number('5') coerces fine, matches callable's own Number(request.data?.rating)
    assert.equal(isValidRating('abc'), false);
    assert.equal(isValidRating(undefined), false);
    assert.equal(isValidRating(null), false);
  });

  it('resolveReviewedProviderId prefers acceptedProviderId, falls back through the same chain used elsewhere', () => {
    assert.equal(
      resolveReviewedProviderId({ acceptedProviderId: 'p1', assignedProviderId: 'p2', providerId: 'p3' }),
      'p1',
    );
    assert.equal(resolveReviewedProviderId({ assignedProviderId: 'p2', providerId: 'p3' }), 'p2');
    assert.equal(resolveReviewedProviderId({ providerId: 'p3' }), 'p3');
    assert.equal(resolveReviewedProviderId({}), '');
  });
});
