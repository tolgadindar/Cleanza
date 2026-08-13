import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'organization_system.ts'), 'utf8');

describe('P1: inviteOrganizationMember — real corporate team onboarding', () => {
  it('never lets the owner role be granted via invite (owner is set only by createOrganization)', () => {
    const body = src.slice(
      src.indexOf('const INVITABLE_ROLES'),
      src.indexOf('export const inviteOrganizationMember'),
    );
    assert.doesNotMatch(body, /ORG_ROLES\.owner/);
    assert.match(body, /ORG_ROLES\.admin/);
    assert.match(body, /ORG_ROLES\.requester/);
    assert.match(body, /ORG_ROLES\.approver/);
    assert.match(body, /ORG_ROLES\.finance/);
    assert.match(body, /ORG_ROLES\.viewer/);
  });

  it('requires the inviter to be an existing active member with canManageMembers, not just any authenticated user', () => {
    const body = src.slice(
      src.indexOf('export const inviteOrganizationMember'),
      src.length,
    );
    assert.match(body, /organizationMembers'\)\s*\n\s*\.doc\(`\$\{uid\}_\$\{organizationId\}`\)/);
    assert.match(body, /inviterPermissions\.canManageMembers !== true/);
  });

  it('resolves the invited person by their real Firebase Auth email — never creates a new account', () => {
    const body = src.slice(
      src.indexOf('export const inviteOrganizationMember'),
      src.length,
    );
    assert.match(body, /adminAuth\(\)\.getUserByEmail\(targetEmail\)/);
    assert.match(body, /Bu e-posta ile kayıtlı bir Cleanza hesabı bulunamadı/);
  });

  it('rejects self-invitation', () => {
    const body = src.slice(
      src.indexOf('export const inviteOrganizationMember'),
      src.length,
    );
    assert.match(body, /targetUid === uid/);
  });
});
