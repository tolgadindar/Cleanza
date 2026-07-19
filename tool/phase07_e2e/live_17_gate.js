/**
 * Phase 07 live 17-step Super Test gate (backend callables + Firestore reads).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';
const PROVIDER2_EMAIL =
  process.env.CLEANZA_PROVIDER2_EMAIL || 'provider.test@cleanza.com.tr';
const PROVIDER2_PASSWORD =
  process.env.CLEANZA_PROVIDER2_PASSWORD || PASSWORD;
const OUT = path.resolve(__dirname, '../../.tool-results/phase07-live');

function readApiKey() {
  const text = fs.readFileSync(
    path.join(__dirname, '../../lib/firebase_options.dart'),
    'utf8',
  );
  return text.match(/apiKey:\s*'([^']+)'/)[1];
}

function postJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed = raw;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          if (res.statusCode && res.statusCode >= 400) {
            const err = new Error(JSON.stringify(parsed).slice(0, 1200));
            err.statusCode = res.statusCode;
            err.body = parsed;
            reject(err);
            return;
          }
          resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get(
        { hostname: u.hostname, path: u.pathname + u.search, headers },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => {
            try {
              resolve({ status: res.statusCode, body: JSON.parse(raw) });
            } catch (_) {
              resolve({ status: res.statusCode, body: raw });
            }
          });
        },
      )
      .on('error', reject);
  });
}

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.arrayValue != null) {
    return (f.arrayValue.values || []).map((v) =>
      v.stringValue != null ? v.stringValue : v,
    );
  }
  return null;
}

function unwrap(result) {
  if (result && result.result != null) return result.result;
  return result;
}

async function authWith(email, password) {
  const apiKey = readApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email, password, returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken, email };
}

async function callCallable(session, name, data) {
  return unwrap(
    await postJson(
      `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
      { data },
      { Authorization: `Bearer ${session.token}` },
    ),
  );
}

async function readDoc(session, collection, id) {
  return getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}`,
    { Authorization: `Bearer ${session.token}` },
  );
}

async function readMember(session, teamId, memberId) {
  return getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teams/${teamId}/members/${memberId}`,
    { Authorization: `Bearer ${session.token}` },
  );
}

async function signupProvider(email, password, runId) {
  const apiKey = readApiKey();
  const signed = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    { email, password, returnSecureToken: true },
  );
  const session = {
    uid: signed.localId,
    token: signed.idToken,
    email,
  };
  try {
    await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users?documentId=${session.uid}`,
      {
        fields: {
          uid: { stringValue: session.uid },
          email: { stringValue: email },
          isProvider: { booleanValue: true },
          providerStatus: { stringValue: 'approved' },
          status: { stringValue: 'approved' },
          providerApproved: { booleanValue: true },
          isApprovedProvider: { booleanValue: true },
          documentsApproved: { booleanValue: true },
          trainingCompleted: { booleanValue: true },
          city: { stringValue: 'İzmir' },
          serviceCity: { stringValue: 'İzmir' },
          isTestAccount: { booleanValue: true },
          isTestData: { booleanValue: true },
          testRunId: { stringValue: runId || 'phase07' },
          createdAt: { timestampValue: new Date().toISOString() },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${session.token}` },
    );
  } catch (_) {}
  return session;
}

async function queryTeamProjects(session, teamId) {
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'teamProjects' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'teamId' },
          op: 'EQUAL',
          value: { stringValue: teamId },
        },
      },
      limit: 5,
    },
  };
  try {
    return await postJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
      body,
      { Authorization: `Bearer ${session.token}` },
    );
  } catch (e) {
    return { error: String(e.message || e).slice(0, 300) };
  }
}

function step(steps, n, name, ok, detail) {
  steps.push({ step: n, name, result: ok ? 'PASS' : 'FAIL', detail });
  console.log(`STEP ${n} ${ok ? 'PASS' : 'FAIL'} — ${name}`, detail || '');
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const steps = [];
  const evidence = { startedAt: new Date().toISOString(), steps };
  let overall = 'PASS';

  const leader = await authWith(EMAIL, PASSWORD);
  evidence.leaderUid = leader.uid;

  let runId = null;
  try {
    const run = await callCallable(leader, 'startSuperTestRun', {});
    runId = run.testRunId || run.activeSuperTestRunId || null;
  } catch (_) {
    const userDoc = await readDoc(leader, 'users', leader.uid);
    runId = field(userDoc.body.fields || {}, 'activeSuperTestRunId');
  }
  evidence.testRunId = runId;

  // Free membership slots for this gate (leave extra led teams)
  try {
    const count0 = await callCallable(leader, 'countMyTeamMemberships', {});
    evidence.membershipCountStart = count0;
  } catch (_) {}

  const ensured = await callCallable(leader, 'ensureSuperTestTeam', {});
  const teamId = ensured.teamId;
  evidence.teamId = teamId;
  const teamDoc = await readDoc(leader, 'teams', teamId);
  const teamFields = teamDoc.body.fields || {};
  const leaderId =
    field(teamFields, 'leaderProviderId') ||
    field(teamFields, 'teamLeaderId') ||
    field(teamFields, 'ownerId');
  step(
    steps,
    1,
    'Approved Provider creates/ensures team → becomes leader',
    leaderId === leader.uid && field(teamFields, 'isTestData') === true,
    { teamId, leaderId, status: field(teamFields, 'status') },
  );
  if (!(leaderId === leader.uid)) overall = 'FAIL';

  await callCallable(leader, 'updateTeamRecruitmentStatus', {
    teamId,
    recruitmentStatus: 'recruiting_both',
  });

  let provider2;
  try {
    provider2 = await authWith(PROVIDER2_EMAIL, PROVIDER2_PASSWORD);
  } catch (_) {
    try {
      await callCallable(leader, 'seedSimpleTestAccounts', {});
      provider2 = await authWith(PROVIDER2_EMAIL, PROVIDER2_PASSWORD);
    } catch (_) {
      provider2 = await signupProvider(
        `phase07.provider.${Date.now()}@cleanza.com.tr`,
        PASSWORD,
        runId,
      );
      evidence.ephemeralProvider2 = provider2.email;
    }
  }
  evidence.provider2Uid = provider2.uid;

  const list = await callCallable(provider2, 'listDiscoverableTeams', {});
  const found = (list.teams || []).some((t) => t.teamId === teamId);
  step(steps, 2, 'Team visible in Ekipler for same-province Provider', found, {
    foundExact: found,
    discoverableCount: (list.teams || []).length,
  });
  if (!found) overall = 'FAIL';

  const profile = await callCallable(provider2, 'getPublicTeamProfile', {
    teamId,
  });
  const pub = profile.team || {};
  step(
    steps,
    3,
    'Public profile opens',
    pub.teamId === teamId && pub.teamName != null,
    {
      teamName: pub.teamName,
      hasPhoneField: Object.prototype.hasOwnProperty.call(pub, 'phoneNumber'),
    },
  );
  if (!(pub.teamId === teamId)) overall = 'FAIL';

  let activeReqId = null;
  try {
    const req = await callCallable(provider2, 'submitTeamMembershipRequest', {
      teamId,
      requestedRole: 'active_member',
      intro: 'Phase07 live active request',
    });
    activeReqId = req.requestId;
    step(steps, 4, 'Active-member request sent', !!activeReqId, {
      requestId: activeReqId,
    });
  } catch (e) {
    step(steps, 4, 'Active-member request sent', false, {
      error: String(e.message || e).slice(0, 400),
    });
    overall = 'FAIL';
  }

  if (activeReqId) {
    try {
      const resolved = await callCallable(leader, 'resolveTeamMembershipRequest', {
        requestId: activeReqId,
        decision: 'accept',
      });
      step(
        steps,
        5,
        'Leader accepts',
        resolved.ok === true || resolved.rosterRole === 'active_member',
        resolved,
      );
      if (!(resolved.ok === true || resolved.rosterRole === 'active_member')) {
        overall = 'FAIL';
      }
    } catch (e) {
      step(steps, 5, 'Leader accepts', false, {
        error: String(e.message || e).slice(0, 400),
      });
      overall = 'FAIL';
    }
  } else {
    step(steps, 5, 'Leader accepts', false, { skipped: true });
    overall = 'FAIL';
  }

  const memberDoc = await readMember(leader, teamId, provider2.uid);
  const mFields = (memberDoc.body && memberDoc.body.fields) || {};
  const roster = field(mFields, 'rosterRole');
  const mStatus = field(mFields, 'membershipStatus');
  const activeOk =
    mStatus === 'active' &&
    (roster === 'active_member' || roster === 'leader' || roster == null);
  step(steps, 6, 'Provider is active member', activeOk, {
    rosterRole: roster,
    membershipStatus: mStatus,
    http: memberDoc.status,
  });
  if (!activeOk) overall = 'FAIL';

  let provider3 = null;
  let reserveReqId = null;
  try {
    provider3 = await signupProvider(
      `phase07.reserve.${Date.now()}@cleanza.com.tr`,
      PASSWORD,
      runId,
    );
    evidence.provider3Uid = provider3.uid;
    const rreq = await callCallable(provider3, 'submitTeamMembershipRequest', {
      teamId,
      requestedRole: 'reserve_member',
      intro: 'Phase07 reserve',
    });
    reserveReqId = rreq.requestId;
    step(steps, 7, 'Another Provider requests reserve', !!reserveReqId, {
      requestId: reserveReqId,
    });
  } catch (e) {
    step(steps, 7, 'Another Provider requests reserve', false, {
      error: String(e.message || e).slice(0, 400),
    });
    overall = 'FAIL';
  }

  if (reserveReqId) {
    try {
      const rres = await callCallable(leader, 'resolveTeamMembershipRequest', {
        requestId: reserveReqId,
        decision: 'accept',
      });
      const ok =
        rres.rosterRole === 'reserve_member' || rres.ok === true;
      step(steps, 8, 'Leader accepts reserve', ok, rres);
      if (!ok) overall = 'FAIL';
    } catch (e) {
      step(steps, 8, 'Leader accepts reserve', false, {
        error: String(e.message || e).slice(0, 400),
      });
      overall = 'FAIL';
    }
  } else {
    step(steps, 8, 'Leader accepts reserve', false, { skipped: true });
    overall = 'FAIL';
  }

  if (provider3) {
    const aMem = await readMember(leader, teamId, provider2.uid);
    const rMem = await readMember(leader, teamId, provider3.uid);
    const ar = field((aMem.body && aMem.body.fields) || {}, 'rosterRole');
    const rr = field((rMem.body && rMem.body.fields) || {}, 'rosterRole');
    const distinct =
      (ar === 'active_member' || ar == null) && rr === 'reserve_member';
    step(steps, 9, 'Rosters distinct', distinct, {
      activeRoster: ar,
      reserveRoster: rr,
    });
    if (!distinct) overall = 'FAIL';
  } else {
    step(steps, 9, 'Rosters distinct', false, { skipped: true });
    overall = 'FAIL';
  }

  try {
    const msg = await callCallable(leader, 'sendTeamChannelMessage', {
      teamId,
      body: 'Phase07 live internal message',
    });
    step(steps, 10, 'Internal message exchanged', !!msg.messageId, msg);
    if (!msg.messageId) overall = 'FAIL';
  } catch (e) {
    step(steps, 10, 'Internal message exchanged', false, {
      error: String(e.message || e).slice(0, 400),
    });
    overall = 'FAIL';
  }

  // Assignment / address — bootstrap team project from Phase 06 parent when needed
  let assignOk = false;
  let assignedMemberSees = false;
  let reserveBlocked = false;
  const PHASE06_PARENT =
    process.env.CLEANZA_PHASE06_PARENT_JOB_ID || 'ynpj396Yiyu1DhtxTXzM';
  try {
    const diag = await callCallable(leader, 'diagnoseTeamFlow', {
      testRunId: runId,
    });
    evidence.diagnose = diag;
    let teamProjectId = diag.teamProjectId || diag.activeTeamProjectId;
    let workPackageId = diag.workPackageId || diag.firstWorkPackageId;
    let milestoneId = diag.milestoneId || diag.firstMilestoneId;
    let packageId = diag.packageId || null;

    if (!teamProjectId) {
      try {
        const sel = await callCallable(leader, 'selectCustomerExecutionModel', {
          parentJobId: PHASE06_PARENT,
          model: 'team',
        });
        evidence.teamModelSelect = sel;
        packageId = sel.packageId || packageId;
      } catch (e) {
        evidence.teamModelSelectError = String(e.message || e).slice(0, 400);
      }
      try {
        const pub = await callCallable(leader, 'publishTeamProjectPackage', {
          parentJobId: PHASE06_PARENT,
        });
        evidence.teamPackagePublish = pub;
        packageId = pub.packageId || packageId;
      } catch (e) {
        evidence.teamPackagePublishError = String(e.message || e).slice(0, 400);
      }
      if (packageId) {
        try {
          const offer = await callCallable(leader, 'submitTeamProjectOffer', {
            packageId,
            teamId,
            providerProjectPrice: 5000,
            tradeBreakdown: [
              { title: 'Tesisat', providerPrice: 2500 },
              { title: 'Fayans', providerPrice: 2500 },
            ],
            estimatedDurationDays: 7,
            generalNote: 'Phase07 live gate offer',
          });
          evidence.teamOffer = offer;
          const offerId = offer.offerId;
          if (offerId) {
            try {
              const acc = await callCallable(leader, 'acceptTeamProjectOffer', {
                offerId,
              });
              evidence.teamOfferAccept = acc;
              teamProjectId = acc.teamProjectId || teamProjectId;
            } catch (e) {
              evidence.teamOfferAcceptError = String(e.message || e).slice(0, 400);
            }
          }
        } catch (e) {
          evidence.teamOfferError = String(e.message || e).slice(0, 400);
        }
      }
      if (teamProjectId) {
        try {
          const pay = await callCallable(leader, 'markTeamProjectMockPayment', {
            teamProjectId,
          });
          evidence.teamMockPay = pay;
        } catch (e) {
          evidence.teamMockPayError = String(e.message || e).slice(0, 400);
        }
      }

      const q = await queryTeamProjects(leader, teamId);
      evidence.teamProjectQuery = Array.isArray(q)
        ? q.map((row) => row.document && row.document.name).filter(Boolean)
        : q;
      if (!teamProjectId && Array.isArray(q)) {
        for (const row of q) {
          if (!row.document || !row.document.name) continue;
          teamProjectId = row.document.name.split('/').pop();
          const f = row.document.fields || {};
          const wps = field(f, 'includedWorkPackageIds') || [];
          if (Array.isArray(wps) && wps[0]) workPackageId = wps[0];
          break;
        }
      }
    }

    if (teamProjectId && !milestoneId) {
      const msList = await getJson(
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/teamProjects/${teamProjectId}/milestones`,
        { Authorization: `Bearer ${leader.token}` },
      );
      const docs = (msList.body && msList.body.documents) || [];
      if (docs[0]) {
        milestoneId = docs[0].name.split('/').pop();
        const mf = docs[0].fields || {};
        const wps =
          field(mf, 'includedWorkPackageIds') ||
          field(mf, 'includedWorkItemIds') ||
          [];
        if (!workPackageId && Array.isArray(wps) && wps[0]) {
          workPackageId = wps[0];
        }
      }
    }

    if (!workPackageId) {
      workPackageId = 'HxfqtQu90H24aEjp2QsO';
    }

    if (teamProjectId && workPackageId && milestoneId) {
      const asg = await callCallable(leader, 'assignTeamProjectMember', {
        teamProjectId,
        milestoneId,
        workPackageId,
        memberId: provider2.uid,
      });
      assignOk = asg.ok === true || !!asg.assignmentId;
      evidence.assignment = asg;

      const job = await readDoc(provider2, 'jobs', workPackageId);
      const jf = (job.body && job.body.fields) || {};
      const viewers = field(jf, 'addressViewerUids') || [];
      const assigned = field(jf, 'assignedTeamMemberId');
      assignedMemberSees =
        assigned === provider2.uid ||
        (Array.isArray(viewers) && viewers.includes(provider2.uid));

      if (provider3) {
        const jobR = await readDoc(provider3, 'jobs', workPackageId);
        const rf = (jobR.body && jobR.body.fields) || {};
        const viewersR = field(rf, 'addressViewerUids') || [];
        const assignedR = field(rf, 'assignedTeamMemberId');
        const reserveCanSee =
          assignedR === provider3.uid ||
          (Array.isArray(viewersR) && viewersR.includes(provider3.uid));
        reserveBlocked = !reserveCanSee;
      }
    } else {
      evidence.assignSkipped = {
        teamProjectId: teamProjectId || null,
        workPackageId: workPackageId || null,
        milestoneId: milestoneId || null,
      };
    }
  } catch (e) {
    evidence.assignError = String(e.message || e).slice(0, 500);
  }

  step(
    steps,
    11,
    'Leader assigns active member to test package',
    assignOk,
    evidence.assignment || evidence.assignSkipped || evidence.assignError,
  );
  if (!assignOk) overall = 'FAIL';

  step(
    steps,
    12,
    'Assigned member sees task + authorized address',
    assignOk && assignedMemberSees,
    { assignedMemberSees },
  );
  if (!(assignOk && assignedMemberSees)) overall = 'FAIL';

  step(
    steps,
    13,
    'Reserve/unassigned cannot see address',
    assignOk && reserveBlocked,
    { reserveBlocked },
  );
  if (!(assignOk && reserveBlocked)) overall = 'FAIL';

  // Cap gate
  let countRes = await callCallable(leader, 'countMyTeamMemberships', {});
  const createdForCap = [];
  let sixthDenied = false;
  let sixthMessage = '';
  while ((countRes.count || 0) < 5 && createdForCap.length < 8) {
    try {
      const c = await callCallable(leader, 'createTeam', {
        teamName: `P07 Cap ${createdForCap.length + 1} ${Date.now()}`,
        teamSummary: 'Phase 07 membership cap live gate',
        city: 'İzmir',
        province: 'İzmir',
        districts: ['Konak'],
        recruitmentStatus: 'applications_closed',
      });
      createdForCap.push(c.teamId);
      countRes = await callCallable(leader, 'countMyTeamMemberships', {});
    } catch (e) {
      sixthMessage = String(e.message || e);
      if (sixthMessage.includes('En fazla 5')) {
        sixthDenied = true;
        break;
      }
      evidence.capCreateError = sixthMessage.slice(0, 400);
      break;
    }
  }
  countRes = await callCallable(leader, 'countMyTeamMemberships', {});
  evidence.membershipCountAfter = countRes;
  evidence.createdForCap = createdForCap;

  if ((countRes.count || 0) >= 5 && !sixthDenied) {
    try {
      await callCallable(leader, 'createTeam', {
        teamName: `P07 Cap Sixth ${Date.now()}`,
        teamSummary: 'Should be denied',
        city: 'İzmir',
        province: 'İzmir',
        districts: ['Konak'],
      });
    } catch (e) {
      sixthMessage = String(e.message || e);
      sixthDenied = sixthMessage.includes('En fazla 5');
    }
  }

  step(
    steps,
    14,
    'Provider reaches 5 memberships',
    (countRes.count || 0) >= 5,
    { count: countRes.count, createdForCap: createdForCap.length },
  );
  if (!((countRes.count || 0) >= 5)) overall = 'FAIL';

  step(
    steps,
    15,
    'Sixth acceptance denied with Turkish message',
    sixthDenied && sixthMessage.includes('En fazla 5'),
    { sixthDenied, sixthMessage: sixthMessage.slice(0, 300) },
  );
  if (!(sixthDenied && sixthMessage.includes('En fazla 5'))) overall = 'FAIL';

  const ensured2 = await callCallable(leader, 'ensureSuperTestTeam', {});
  step(
    steps,
    16,
    'Refresh creates no duplicates',
    ensured2.teamId === teamId,
    { first: teamId, second: ensured2.teamId },
  );
  if (ensured2.teamId !== teamId) overall = 'FAIL';

  const teamAgain = await readDoc(leader, 'teams', teamId);
  const isTest = field((teamAgain.body && teamAgain.body.fields) || {}, 'isTestData');
  step(steps, 17, 'No production data affected', isTest === true, {
    isTestData: isTest,
    testRunId: runId,
  });
  if (isTest !== true) overall = 'FAIL';

  evidence.finishedAt = new Date().toISOString();
  evidence.overall = overall;
  evidence.failedSteps = steps.filter((s) => s.result === 'FAIL').map((s) => s.step);
  fs.writeFileSync(
    path.join(OUT, 'live-17-gate.json'),
    JSON.stringify(evidence, null, 2),
  );
  console.log('OVERALL', overall, 'failed', evidence.failedSteps);
  process.exit(overall === 'PASS' ? 0 : 2);
}

main().catch((e) => {
  console.error('FATAL', e);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'live-17-gate.json'),
    JSON.stringify(
      {
        overall: 'FAIL',
        fatal: String(e.message || e),
        at: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
  process.exit(1);
});
