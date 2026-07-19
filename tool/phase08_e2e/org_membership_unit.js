/**
 * Phase 08 membership + policy unit helpers (compiled JS).
 */
const assert = require('node:assert/strict');
const {
  actorKeyForRole,
  defaultApprovalPolicy,
  membershipCanApprove,
  membershipCanAcceptOffer,
  membershipCanCreate,
  membershipCanFinance,
  ORG_ROLES,
  permissionsForRole,
} = require('../../functions/lib/marketplace/organization_membership');

const requester = {
  role: ORG_ROLES.requester,
  permissions: permissionsForRole(ORG_ROLES.requester),
};
const approver = {
  role: ORG_ROLES.approver,
  permissions: permissionsForRole(ORG_ROLES.approver),
};
const finance = {
  role: ORG_ROLES.finance,
  permissions: permissionsForRole(ORG_ROLES.finance),
};
const viewer = {
  role: ORG_ROLES.viewer,
  permissions: permissionsForRole(ORG_ROLES.viewer),
};

assert.equal(membershipCanCreate(requester), true);
assert.equal(membershipCanApprove(requester), false);
assert.equal(membershipCanFinance(requester), false);

assert.equal(membershipCanApprove(approver), true);
assert.equal(membershipCanFinance(approver), false);
assert.equal(membershipCanAcceptOffer(approver), false);

assert.equal(membershipCanApprove(finance), false);
assert.equal(membershipCanFinance(finance), true);
assert.equal(membershipCanAcceptOffer(finance), false);

assert.equal(membershipCanCreate(viewer), false);
assert.equal(membershipCanApprove(viewer), false);
assert.equal(membershipCanAcceptOffer(viewer), false);

const policy = defaultApprovalPolicy();
assert.equal(policy.approvalRequired, true);
assert.equal(policy.requesterSelfApprovalAllowed, false);
assert.equal(policy.financeAuthorizationRequired, true);

assert.equal(actorKeyForRole(ORG_ROLES.finance), 'supertest:corporate_finance');
assert.equal(actorKeyForRole(ORG_ROLES.approver), 'supertest:corporate_approver');
assert.equal(actorKeyForRole(ORG_ROLES.viewer), 'supertest:corporate_viewer');

console.log('phase08_org_membership_unit: PASS');
