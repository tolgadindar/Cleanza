/**
 * Client/backend parity for discovery media validation + duplicate report guard.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertDiscoveryMediaReady,
  buildMediaManifest,
  isDiscoveryReportAlreadySubmitted,
  normalizeMediaGroupId,
  requiredMediaGroupIds,
} from './discovery_media_validation';

describe('discovery media validation', () => {
  it('normalizes risk aliases to risk_area', () => {
    assert.equal(normalizeMediaGroupId('risky_area'), 'risk_area');
    assert.equal(normalizeMediaGroupId('Riskli Alan'), 'risk_area');
  });

  it('requires risk_area only when any risk answer is true', () => {
    assert.deepEqual(requiredMediaGroupIds({}), [
      'general_area',
      'problem_area',
      'measurement_proof',
    ]);
    assert.deepEqual(
      requiredMediaGroupIds({ demolition_needed: true }),
      ['general_area', 'problem_area', 'measurement_proof', 'risk_area'],
    );
  });

  it('marks media invalid when risk_area missing after risk flagged', () => {
    const manifest = buildMediaManifest({
      answers: { electrical_risk: true },
      mediaByGroup: {
        general_area: [{ mediaId: '1', captureType: 'photo' }],
        problem_area: [{ mediaId: '2', captureType: 'photo' }],
        measurement_proof: [{ mediaId: '3', captureType: 'photo' }],
      },
    });
    assert.equal(manifest.isMediaValid, false);
    assert.deepEqual(manifest.missingMediaGroupIds, ['risk_area']);
  });

  it('accepts alias keys and ignores videos for photo count', () => {
    const manifest = buildMediaManifest({
      answers: { demolition_needed: true },
      mediaByGroup: {
        general_area: [{ mediaId: 'g', captureType: 'photo' }],
        problem_area: [{ mediaId: 'p', captureType: 'photo' }],
        measurement_proof: [{ mediaId: 'm', captureType: 'photo' }],
        risky_area: [
          { mediaId: 'v', captureType: 'video' },
          { mediaId: 'r', captureType: 'photo', mediaGroupId: 'risky_area' },
        ],
      },
    });
    assert.equal(manifest.isMediaValid, true);
  });

  it('assertDiscoveryMediaReady throws Turkish message when missing', () => {
    assert.throws(
      () =>
        assertDiscoveryMediaReady({
          formAnswers: { plumbing_risk: true },
          mediaByGroup: {
            general_area: [{ mediaId: 'g', captureType: 'photo' }],
            problem_area: [{ mediaId: 'p', captureType: 'photo' }],
            measurement_proof: [{ mediaId: 'm', captureType: 'photo' }],
          },
        }),
      (err: Error) => err.message.includes('Riskli Alan'),
    );
  });

  it('duplicate report guard detects already submitted jobs', () => {
    assert.equal(
      isDiscoveryReportAlreadySubmitted({ discoveryReportCompleted: true }),
      true,
    );
    assert.equal(
      isDiscoveryReportAlreadySubmitted({ discoveryStatus: 'report_submitted' }),
      true,
    );
    assert.equal(
      isDiscoveryReportAlreadySubmitted({
        discoveryReport: { operatorId: 'op', submittedAt: 'x' },
      }),
      true,
    );
    assert.equal(isDiscoveryReportAlreadySubmitted({}), false);
  });
});
