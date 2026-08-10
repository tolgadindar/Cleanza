import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { __legalTestHelpers } from './contract_engine';

const { seedTemplates, REAL_CONTENT, ATTORNEY_BANNER, substitute, sha256 } = __legalTestHelpers;

describe('contract_engine seedTemplates content integrity', () => {
  it('every approved_for_production template has no attorney-review banner', () => {
    for (const t of seedTemplates()) {
      if (t.legalReviewStatus === 'approved_for_production') {
        assert.ok(
          !String(t.contentTemplate).includes(ATTORNEY_BANNER),
          `${t.documentType} is approved_for_production but still carries the attorney-review banner`,
        );
        assert.equal(t.isTestTemplate, false, `${t.documentType} should not be flagged isTestTemplate`);
      }
    }
  });

  it('every REAL_CONTENT entry is wired into seedTemplates as approved_for_production', () => {
    const byType = new Map(seedTemplates().map((t) => [String(t.documentType), t]));
    for (const documentType of Object.keys(REAL_CONTENT)) {
      const entry = byType.get(documentType);
      assert.ok(entry, `REAL_CONTENT has ${documentType} but seedTemplates() has no matching entry`);
      assert.equal(
        entry!.legalReviewStatus,
        'approved_for_production',
        `${documentType} has real content but is not approved_for_production`,
      );
      assert.equal(entry!.contentTemplate, REAL_CONTENT[documentType]);
    }
  });

  it('every template placeholder token used in content is covered by requiredDataFields (regression guard: swapping in real content must not silently require an unsupplied field)', () => {
    for (const t of seedTemplates()) {
      const content = String(t.contentTemplate);
      const tokens = new Set(
        [...content.matchAll(/\{\{([a-zA-Z0-9_.]+)\}\}/g)].map((m) => m[1]),
      );
      const required = new Set((t.requiredDataFields as string[]) ?? []);
      for (const token of tokens) {
        assert.ok(
          required.has(token),
          `${t.documentType} content references {{${token}}} but requiredDataFields does not list it`,
        );
      }
    }
  });

  it('cleanza_constitution is real content, approved_for_production, no banner', () => {
    const constitution = seedTemplates().find((t) => t.documentType === 'cleanza_constitution')!;
    assert.equal(constitution.legalReviewStatus, 'approved_for_production');
    assert.ok(!String(constitution.contentTemplate).includes(ATTORNEY_BANNER));
    assert.match(String(constitution.contentTemplate), /18\./);
  });

  it('terms_of_use is real content, approved_for_production, and matches platform_membership_agreement (regression guard: public_account_create requires both types — a real Google/email sign-in must not hit LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED for terms_of_use)', () => {
    const terms = seedTemplates().find((t) => t.documentType === 'terms_of_use')!;
    const membership = seedTemplates().find(
      (t) => t.documentType === 'platform_membership_agreement',
    )!;
    assert.equal(terms.legalReviewStatus, 'approved_for_production');
    assert.ok(!String(terms.contentTemplate).includes(ATTORNEY_BANNER));
    assert.equal(terms.contentTemplate, membership.contentTemplate);
  });

  it('prohibited_conduct_policy and sanctions_policy are real content, approved_for_production (regression guard: discoveryAccept/discoveryReportSubmit require both — a real discovery operator must not hit LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED)', () => {
    for (const documentType of ['prohibited_conduct_policy', 'sanctions_policy']) {
      const t = seedTemplates().find((tpl) => tpl.documentType === documentType)!;
      assert.equal(t.legalReviewStatus, 'approved_for_production');
      assert.equal(t.isTestTemplate, false);
      assert.ok(!String(t.contentTemplate).includes(ATTORNEY_BANNER));
      assert.equal(t.contentTemplate, REAL_CONTENT[documentType]);
    }
  });

  it('multi_team_membership_agreement is real content, approved_for_production (regression guard: teamLeaderActivate/teamMemberActivate require it — a real team role must not hit LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED)', () => {
    const t = seedTemplates().find((tpl) => tpl.documentType === 'multi_team_membership_agreement')!;
    assert.equal(t.legalReviewStatus, 'approved_for_production');
    assert.equal(t.isTestTemplate, false);
    assert.ok(!String(t.contentTemplate).includes(ATTORNEY_BANNER));
    assert.equal(t.contentTemplate, REAL_CONTENT.multi_team_membership_agreement);
  });

  it('discovery_service_agreement content only references fields the confirmed live caller (job_detail_screen.dart customerDiscoveryPayment) actually supplies', () => {
    const discovery = seedTemplates().find(
      (t) => t.documentType === 'discovery_service_agreement',
    )!;
    assert.equal(discovery.legalReviewStatus, 'approved_for_production');
    const tokens = new Set(
      [...String(discovery.contentTemplate).matchAll(/\{\{([a-zA-Z0-9_.]+)\}\}/g)].map((m) => m[1]),
    );
    for (const token of tokens) {
      assert.ok(
        ['customer.fullName', 'workPackage.title', 'contractDate'].includes(token),
        `discovery_service_agreement references {{${token}}}, which the live caller does not supply`,
      );
    }
  });

  it('substitute() still renders real content with all fields supplied (no unresolved tokens)', () => {
    const direct = seedTemplates().find((t) => t.documentType === 'direct_service_agreement')!;
    const data: Record<string, string> = {};
    for (const field of direct.requiredDataFields as string[]) {
      data[field] = 'X';
    }
    const rendered = substitute(String(direct.contentTemplate), data);
    assert.deepEqual(rendered.missing, []);
    assert.ok(sha256(rendered.content).length === 64);
  });
});
