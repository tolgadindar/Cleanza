import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOMER_PROJECT_DESK_MESSAGE,
  buildProjectDeskJobPatch,
  classifyProjectRisk,
  isProjectDeskMarketplaceBlocked,
} from './project_desk_core';

describe('project desk core', () => {
  it('keeps standard low-risk jobs in standard flow', () => {
    const risk = classifyProjectRisk({
      description: 'Salon boyası yapılacak, iki oda, net ölçüler mevcut.',
      categoryName: 'Boya Badana',
      budgetMax: 25_000,
    });
    assert.equal(risk.classification, 'standard_service');
    assert.equal(risk.marketplaceBlocked, false);
    const patch = buildProjectDeskJobPatch(risk);
    assert.equal(patch.status, undefined);
  });

  it('routes risky multi-signal jobs to project desk review', () => {
    const risk = classifyProjectRisk({
      description: 'Ticari ofiste taşıyıcı duvar yıkımı ve elektrik pano yenileme',
      categoryName: 'Tadilat',
      budgetMax: 250_000,
      commercialProperty: true,
      durationDaysEstimate: 21,
    });
    assert.equal(risk.classification, 'major_project');
    assert.equal(risk.marketplaceBlocked, true);
    const patch = buildProjectDeskJobPatch(risk);
    assert.equal(patch.status, 'project_review_required');
    assert.equal(patch.offerStatus, 'project_desk_review');
    assert.equal(patch.visibleToNormalProviders, false);
    const desk = patch.projectDesk as Record<string, unknown>;
    assert.equal(desk.customerVisibleStatus, CUSTOMER_PROJECT_DESK_MESSAGE);
  });

  it('flags specialist trade without full project desk block when single risk', () => {
    const risk = classifyProjectRisk({
      description: 'Mutfak priz hattı ve sigorta değişimi yapılacak.',
      categoryName: 'Elektrik',
      budgetMax: 8_000,
    });
    assert.equal(risk.classification, 'specialist_service');
    assert.equal(risk.marketplaceBlocked, false);
    assert.ok(risk.riskReasons.includes('electrical_risk'));
  });

  it('blocks marketplace visibility for restricted jobs', () => {
    assert.equal(
      isProjectDeskMarketplaceBlocked({ status: 'project_review_required' }),
      true,
    );
    assert.equal(
      isProjectDeskMarketplaceBlocked({
        status: 'open',
        projectDesk: { marketplaceBlocked: true },
      }),
      true,
    );
    assert.equal(
      isProjectDeskMarketplaceBlocked({ status: 'open', projectClassification: 'major_project' }),
      true,
    );
    assert.equal(isProjectDeskMarketplaceBlocked({ status: 'open' }), false);
  });
});
