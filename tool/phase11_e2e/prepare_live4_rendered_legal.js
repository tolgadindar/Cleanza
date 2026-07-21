'use strict';

const fs = require('fs');
const path = require('path');
const {
  PROJECT,
  PASSWORD,
  auth,
  call,
  readApiKey,
  postJson,
} = require('./shared_bootstrap');

const fixture = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, '../../.tool-results/phase11-live/live4-fixture.json'),
    'utf8',
  ),
);

async function memberAuth() {
  const result = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`,
    {
      email: fixture.activeMemberEmail,
      password: PASSWORD,
      returnSecureToken: true,
    },
  );
  if (result.localId !== fixture.activeMemberId) {
    throw new Error('Fresh member identity mismatch.');
  }
  return { uid: result.localId, token: result.idToken };
}

async function accept(session, documentType, partyRole, actorKey) {
  const generated = await call(session, 'generateLegalDocumentInstance', {
    documentType,
    isTestData: true,
    testRunId: fixture.testRunId,
    transactionType:
      partyRole === 'team_member'
        ? 'team_assignment_accept'
        : 'team_leader_review',
    protectedActionKey:
      partyRole === 'team_member'
        ? 'team_assignment_accept'
        : 'team_leader_review',
    actorKey,
    projectId: fixture.workPackageId,
    parentJobId: fixture.workPackageId,
    teamProjectId: fixture.teamProjectId,
    assignmentId: fixture.assignmentId,
    milestoneId: fixture.milestoneId,
    teamId: fixture.teamId,
    partyRole,
    workspace: 'team',
    scope: {
      teamProjectId: fixture.teamProjectId,
      assignmentId: fixture.assignmentId,
      milestoneId: fixture.milestoneId,
      teamId: fixture.teamId,
      workPackageId: fixture.workPackageId,
    },
    requiredPartyUserIds: [session.uid],
    partyRoleByUserId: { [session.uid]: partyRole },
    title: `Phase 11 LIVE4 ${documentType}`,
    placeholderData: {
      'customer.fullName': 'Süper Test Müşteri',
      'provider.fullName': 'Phase 11 LIVE4 Member',
      'team.legalPartyName': 'Cleanza Süper Test Ekibi',
      'user.fullName': 'Phase 11 LIVE4 Member',
      'project.projectId': fixture.workPackageId,
      'workPackage.title': 'Phase 11 LIVE4 correction',
      'offer.customerTotal': '5000',
      contractDate: new Date().toISOString().slice(0, 10),
    },
    customerId: session.uid,
    providerId: session.uid,
  });
  if (!generated.documentInstanceId || !generated.documentHash) {
    throw new Error(`Legal generation failed: ${documentType}`);
  }
  await call(session, 'acceptLegalDocument', {
    documentInstanceId: generated.documentInstanceId,
    documentHash: generated.documentHash,
    action: 'accept',
  });
  return generated.documentInstanceId;
}

async function main() {
  if (
    !fixture.testRunId ||
    !fixture.activeMemberEmail.startsWith('phase11.live4.')
  ) {
    throw new Error('Refusing a non-fresh LIVE4 fixture.');
  }
  const member = await memberAuth();
  const owner = await auth();
  const accepted = [];
  for (const type of [
    'team_member_framework_agreement',
    'confirmed_roster_acceptance',
    'work_order',
  ]) {
    accepted.push(await accept(member, type, 'team_member', 'supertest:team_member'));
  }
  for (const type of [
    'team_owner_framework_agreement',
    'final_delivery_record',
  ]) {
    accepted.push(await accept(owner, type, 'team_leader', 'supertest:team_owner'));
  }
  console.log(JSON.stringify({ testRunId: fixture.testRunId, accepted }));
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
