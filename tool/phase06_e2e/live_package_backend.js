/**
 * Phase 06 live: work-package publish → offer → pay → Yola Çık
 * Reuses verified Phase 04 parent job when still valid.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || '';
const PARENT_JOB_ID =
  process.env.CLEANZA_PHASE06_PARENT_JOB_ID || 'ynpj396Yiyu1DhtxTXzM';
const EXISTING_OFFER_ID =
  process.env.CLEANZA_PHASE06_OFFER_ID || 'V8tlnwJkJK0zDXqaPpu4';
const OUT = path.resolve(__dirname, '../../.tool-results/phase06-live');
/** Phase 06 exit gate: stop at Yola Çık as primary action (do not advance past). */
const EXECUTE_YOLA = process.env.CLEANZA_PHASE06_EXECUTE_YOLA === '1';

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
            reject(new Error(JSON.stringify(parsed).slice(0, 900)));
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
              resolve(JSON.parse(raw));
            } catch (e) {
              resolve(raw);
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
    return (f.arrayValue.values || []).map((v) => {
      if (v.stringValue != null) return v.stringValue;
      return v;
    });
  }
  return null;
}

async function auth() {
  const apiKey = readApiKey();
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email: EMAIL, password: PASSWORD, returnSecureToken: true },
  );
  return { uid: signIn.localId, token: signIn.idToken };
}

async function callCallable(session, name, data) {
  return postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
}

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    id: jobId,
    status: field(f, 'status'),
    title: field(f, 'title'),
    paymentStatus: field(f, 'paymentStatus'),
    customerExecutionModel: field(f, 'customerExecutionModel'),
    customerActionType: field(f, 'customerActionType'),
    acceptedOfferId: field(f, 'acceptedOfferId'),
    acceptedProviderId: field(f, 'acceptedProviderId'),
    fullAddress: field(f, 'fullAddress') || field(f, 'addressLine'),
    city: field(f, 'city'),
    district: field(f, 'district'),
    neighborhood: field(f, 'neighborhood'),
    fullAddressHidden: field(f, 'fullAddressHidden'),
    isTestData: field(f, 'isTestData'),
    testRunId: field(f, 'testRunId'),
    parentDiscoveryJobId: field(f, 'parentDiscoveryJobId'),
    isProjectChild: field(f, 'isProjectChild'),
    sequenceIndex: field(f, 'sequenceIndex'),
    phaseIndex: field(f, 'phaseIndex'),
    requiredTradeId: field(f, 'requiredTradeId') || field(f, 'tradeKey'),
    visibleToNormalProviders: field(f, 'visibleToNormalProviders'),
    dependencyJobIds: field(f, 'dependencyJobIds') || [],
    offerStatus: field(f, 'offerStatus'),
  };
}

async function readOffer(session, offerId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers/${offerId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    id: offerId,
    jobId: field(f, 'jobId'),
    providerId: field(f, 'providerId'),
    status: field(f, 'status'),
    price: field(f, 'price'),
    testRunId: field(f, 'testRunId'),
    isTestData: field(f, 'isTestData'),
  };
}

async function listChildren(session, parentId) {
  const rows = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: 'jobs' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'parentDiscoveryJobId' },
            op: 'EQUAL',
            value: { stringValue: parentId },
          },
        },
        limit: 40,
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => r.document)
    .map((r) => {
      const id = r.document.name.split('/').pop();
      const f = r.document.fields || {};
      return {
        id,
        status: field(f, 'status'),
        sequenceIndex: field(f, 'sequenceIndex'),
        phaseIndex: field(f, 'phaseIndex'),
        visibleToNormalProviders: field(f, 'visibleToNormalProviders'),
        dependencyJobIds: field(f, 'dependencyJobIds') || [],
        title: field(f, 'title'),
        requiredTradeId: field(f, 'requiredTradeId'),
        fullAddress: field(f, 'fullAddress'),
        fullAddressHidden: field(f, 'fullAddressHidden'),
        testRunId: field(f, 'testRunId'),
        isTestData: field(f, 'isTestData'),
        parentDiscoveryJobId: field(f, 'parentDiscoveryJobId'),
        offerStatus: field(f, 'offerStatus'),
        acceptedOfferId: field(f, 'acceptedOfferId'),
      };
    })
    .sort((a, b) => (a.sequenceIndex || 0) - (b.sequenceIndex || 0));
}

async function createOfferPost(session, jobId, testRunId) {
  const body = {
    fields: {
      jobId: { stringValue: jobId },
      providerId: { stringValue: session.uid },
      price: { doubleValue: 900 },
      status: { stringValue: 'pending' },
      createdAt: { timestampValue: new Date().toISOString() },
      isTestData: { booleanValue: true },
      testRunId: { stringValue: testRunId || 'phase06' },
      note: { stringValue: 'Phase 06 package offer' },
      durationHours: { integerValue: '4' },
      warrantyDays: { integerValue: '30' },
    },
  };
  const created = await postJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/offers`,
    body,
    { Authorization: `Bearer ${session.token}` },
  );
  const offerId = String(created.name || '').split('/').pop();
  if (!offerId) throw new Error('offer create failed');
  return offerId;
}

async function acceptLegalDocs(session, documentTypes, ctx) {
  const notes = [];
  for (const documentType of documentTypes) {
    try {
      const genRaw = await callCallable(session, 'generateLegalDocumentInstance', {
        documentType,
        isTestData: true,
        testRunId: ctx.testRunId,
        transactionType: ctx.transactionType,
        protectedActionKey: ctx.protectedActionKey,
        workspace: 'customer',
        actorKey: ctx.actorKey || 'supertest:customer',
        projectId: ctx.jobId,
        parentJobId: ctx.parentJobId || ctx.jobId,
        offerId: ctx.offerId,
        scope: {
          jobId: ctx.jobId,
          projectId: ctx.jobId,
          offerId: ctx.offerId,
          parentJobId: ctx.parentJobId || ctx.jobId,
        },
        requiredPartyUserIds: [session.uid],
        partyRoleByUserId: { [session.uid]: ctx.partyRole || 'customer' },
        placeholderData: {
          'customer.fullName': 'Süper Test Müşteri',
          'provider.fullName': 'Süper Test Usta',
          'user.fullName': 'Süper Test Müşteri',
          'project.projectId': ctx.jobId,
          'workPackage.title': ctx.title || 'Phase 06 İş Paketi',
          'offer.customerTotal': '900',
          contractDate: new Date().toISOString().slice(0, 10),
        },
        customerId: session.uid,
        providerId: session.uid,
      });
      const gen = genRaw.result || genRaw;
      if (gen.alreadyAccepted === true) {
        notes.push('legal_already:' + documentType);
        continue;
      }
      if (!gen.documentInstanceId || !gen.documentHash) {
        notes.push('legal_gen_missing:' + documentType);
        continue;
      }
      await callCallable(session, 'acceptLegalDocument', {
        documentInstanceId: gen.documentInstanceId,
        documentHash: gen.documentHash,
        action: 'accept',
      });
      notes.push('legal_accepted:' + documentType);
    } catch (e) {
      notes.push(
        'legal_error_' + documentType + ':' + String(e.message || e).slice(0, 180),
      );
    }
  }
  return notes;
}

async function main() {
  if (!PASSWORD.trim()) throw new Error('CLEANZA_SUPERTEST_PASSWORD required');
  let step = 'auth';
  try {
  const session = await auth();
  step = 'read_user';
  const user = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId =
    field(user.fields, 'activeSuperTestRunId') ||
    field(user.fields, 'activeTestRunId') ||
    'phase06_live';

  const ev = {
    scenario: 'phase06_package_to_yola',
    parentJobId: PARENT_JOB_ID,
    notes: [],
    result: 'FAIL',
    uid: session.uid,
  };

  step = 'read_parent';
  const parent = await readJob(session, PARENT_JOB_ID);
  ev.parentBefore = parent;
  if (parent.isTestData !== true) {
    ev.notes.push('BLOCKED: parent is not test data');
    throw new Error('production parent blocked');
  }

  step = 'list_children';
  let children = await listChildren(session, PARENT_JOB_ID);
  ev.childrenBefore = children;
  if (!children.length) {
    throw new Error('no children on parent');
  }

  // Prefer already-published first package; otherwise publish dependency-ready only.
  step = 'repair_workplan';
  try {
    const repair = await callCallable(session, 'repairStuckImplementationWorkplan', {
      parentJobId: PARENT_JOB_ID,
    });
    ev.repair = repair.result || repair;
    ev.notes.push('repaired');
  } catch (e) {
    ev.notes.push('repair_error:' + String(e.message || e).slice(0, 250));
  }

  step = 'list_children_after_repair';
  children = await listChildren(session, PARENT_JOB_ID);
  ev.childrenAfterRepair = children;

  const publishable = children.filter(
    (c) =>
      c.status === 'waiting_customer_publish_approval' ||
      c.status === 'draft_waiting_customer_approval',
  );
  if (publishable.length) {
    step = 'publish';
    try {
      const pub = await callCallable(session, 'approveWorkPlanJobsForPublishing', {
        parentJobId: PARENT_JOB_ID,
        childJobIds: [publishable.sort((a, b) => (a.sequenceIndex || 0) - (b.sequenceIndex || 0))[0].id],
      });
      ev.publish = pub.result || pub;
      ev.notes.push('published:' + publishable[0].id);
    } catch (e) {
      ev.notes.push('publish_error:' + String(e.message || e).slice(0, 250));
    }
  } else {
    ev.notes.push('publish_skipped_already_ready');
  }

  step = 'list_children_after_publish';
  children = await listChildren(session, PARENT_JOB_ID);
  ev.childrenAfterPublish = children;
  const activeCandidates = children
    .filter(
      (c) =>
        c.status === 'ready_for_offers' ||
        c.status === 'open' ||
        c.status === 'waiting_offers' ||
        c.visibleToNormalProviders === true,
    )
    .sort((a, b) => (a.sequenceIndex || 0) - (b.sequenceIndex || 0));
  const active = activeCandidates[0];
  const blocked = children.filter((c) => c.id !== (active && active.id));
  ev.activeChildId = active && active.id;
  ev.laterBlocked = blocked.every(
    (c) =>
      c.status === 'waiting_dependency' ||
      c.visibleToNormalProviders === false ||
      c.status === 'waiting_customer_publish_approval',
  );
  if (!ev.laterBlocked) {
    ev.notes.push(
      'WARN_later_packages_still_offerable:' +
        blocked.map((c) => c.id + ':' + c.status).join(','),
    );
  }
  if (!active) {
    ev.notes.push('FAIL: no active/offerable child after publish');
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(
      path.join(OUT, 'scenario-01-package-yola.json'),
      JSON.stringify(ev, null, 2),
    );
    console.log(JSON.stringify(ev, null, 2));
    process.exit(1);
  }

  // Reuse existing provider offer when it matches the active package; else create fresh.
  step = 'reuse_or_create_offer';
  let offerId = process.env.CLEANZA_PHASE06_OFFER_ID || EXISTING_OFFER_ID;
  let offerMeta = null;
  try {
    if (offerId) {
      offerMeta = await readOffer(session, offerId);
      ev.existingOffer = offerMeta;
    }
    if (
      offerMeta &&
      offerMeta.jobId === active.id &&
      offerMeta.isTestData === true &&
      (offerMeta.status === 'pending' ||
        offerMeta.status === 'submitted' ||
        offerMeta.status === 'accepted')
    ) {
      ev.notes.push('offer_reused:' + offerId);
    } else if (active.acceptedOfferId) {
      offerId = active.acceptedOfferId;
      ev.notes.push('offer_from_child_acceptedOfferId:' + offerId);
    } else if (offerMeta && offerMeta.jobId && offerMeta.jobId !== active.id) {
      ev.notes.push(
        'WARN_offer_wrong_package:' +
          offerMeta.jobId +
          ';expected:' +
          active.id +
          ';creating_fresh_offer',
      );
      offerId = await createOfferPost(
        session,
        active.id,
        active.testRunId || testRunId,
      );
      ev.notes.push('offer_created:' + offerId);
    } else if (!offerMeta) {
      offerId = await createOfferPost(
        session,
        active.id,
        active.testRunId || testRunId,
      );
      ev.notes.push('offer_created:' + offerId);
    } else {
      ev.notes.push('offer_reused_fallback:' + offerId + ':' + offerMeta.status);
    }
  } catch (e) {
    ev.notes.push('offer_read_error:' + String(e.message || e).slice(0, 200));
    offerId = await createOfferPost(
      session,
      active.id,
      active.testRunId || testRunId,
    );
    ev.notes.push('offer_created_after_error:' + offerId);
  }
  ev.offerId = offerId;

  // Customer accept legal + offer
  step = 'offer_legal';
  ev.notes.push(
    ...(await acceptLegalDocs(session, [
      'customer_framework_agreement',
      'accepted_offer_record',
    ], {
      testRunId: active.testRunId || testRunId,
      transactionType: 'customer_offer_accept',
      protectedActionKey: 'customer_offer_accept',
      jobId: active.id,
      parentJobId: PARENT_JOB_ID,
      offerId,
      title: active.title,
    })),
  );

  step = 'accept_offer';
  try {
    const accept = await callCallable(session, 'acceptOfferForJob', {
      jobId: active.id,
      offerId,
      providerId: session.uid,
    });
    ev.accept = accept.result || accept;
    ev.notes.push('offer_accepted');
  } catch (e) {
    ev.notes.push('accept_error:' + String(e.message || e).slice(0, 300));
  }

  step = 'read_after_accept';
  const childAfterAccept = await readJob(session, active.id);
  ev.childAfterAccept = childAfterAccept.status;

  // Payment legal + mock pay
  step = 'payment_legal';
  ev.notes.push(
    ...(await acceptLegalDocs(session, [
      'customer_framework_agreement',
      'payment_terms',
      'direct_service_agreement',
    ], {
      testRunId: active.testRunId || testRunId,
      transactionType: 'customer_payment_initiate',
      protectedActionKey: 'customer_payment_initiate',
      jobId: active.id,
      parentJobId: PARENT_JOB_ID,
      offerId,
      title: active.title,
    })),
  );

  step = 'mock_pay';
  try {
    const pay = await callCallable(session, 'markMockPaymentReceived', {
      jobId: active.id,
    });
    ev.payment = pay.result || pay;
    ev.notes.push('mock_paid');
  } catch (e) {
    ev.notes.push('pay_error:' + String(e.message || e).slice(0, 300));
  }

  step = 'read_after_pay';
  const childAfterPay = await readJob(session, active.id);
  ev.childAfterPay = {
    status: childAfterPay.status,
    paymentStatus: childAfterPay.paymentStatus,
    fullAddress: childAfterPay.fullAddress,
    fullAddressHidden: childAfterPay.fullAddressHidden,
    city: childAfterPay.city,
    district: childAfterPay.district,
    neighborhood: childAfterPay.neighborhood,
  };
  ev.fullAddressAfterPay =
    childAfterPay.fullAddressHidden === false &&
    Boolean(childAfterPay.fullAddress);

  // Yola Çık gate: confirm assignment ready; do not advance past unless explicitly enabled.
  step = 'yola_cik_gate';
  const paidReady =
    childAfterPay.status === 'payment_received' ||
    childAfterPay.paymentStatus === 'received' ||
    childAfterPay.paymentStatus === 'paid';
  ev.currentProviderAction = paidReady ? 'Yola Çık' : childAfterPay.status;
  if (EXECUTE_YOLA) {
    try {
      const depart = await callCallable(session, 'advanceProviderWorkflow', {
        jobId: active.id,
        step: 'on_the_way',
        lat: 38.43,
        lng: 27.14,
      });
      ev.depart = depart.result || depart;
      ev.notes.push(
        'yola_cik:' + ((depart.result && depart.result.status) || depart.status),
      );
    } catch (e) {
      ev.notes.push('yola_error:' + String(e.message || e).slice(0, 300));
    }
  } else {
    ev.notes.push('yola_gate_confirmed_not_advanced');
  }

  step = 'final_read';
  const childFinal = await readJob(session, active.id);
  ev.childFinal = childFinal;
  children = await listChildren(session, PARENT_JOB_ID);
  ev.childrenFinal = children;
  const laterStillBlocked = children
    .filter((c) => c.id !== active.id)
    .every(
      (c) =>
        c.status === 'waiting_dependency' ||
        c.visibleToNormalProviders === false ||
        c.status === 'waiting_customer_publish_approval',
    );
  ev.laterPackagesStillBlocked = laterStillBlocked;
  const exactlyOneOfferable = children.filter(
    (c) =>
      c.visibleToNormalProviders === true ||
      c.status === 'ready_for_offers' ||
      c.status === 'payment_pending' ||
      c.status === 'payment_received' ||
      c.status === 'provider_on_the_way',
  ).length === 1;

  ev.result =
    ev.notes.includes('mock_paid') &&
    paidReady &&
    laterStillBlocked &&
    exactlyOneOfferable &&
    ev.currentProviderAction === 'Yola Çık'
      ? 'PASS'
      : ev.notes.includes('mock_paid')
        ? 'PARTIAL'
        : 'FAIL';
  ev.exactlyOnePackageActive = exactlyOneOfferable;

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'scenario-01-package-yola.json'),
    JSON.stringify({ ...ev, writtenAt: new Date().toISOString() }, null, 2),
  );
  console.log(JSON.stringify(ev, null, 2));
  if (ev.result === 'FAIL') process.exit(1);
  } catch (e) {
    const msg = String(e.message || e);
    console.error(JSON.stringify({ step, error: msg.slice(0, 800) }, null, 2));
    throw e;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
