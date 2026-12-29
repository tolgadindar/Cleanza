/** The CRM inbox query for unreviewed usta documents: staff only, any account status. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDocs, or, query, setDoc, where } from 'firebase/firestore';

const TYPES = [
  'identity_document', 'residence_address_document', 'criminal_record_document', 'company_info_document',
  'elektrik_mesleki_yeterlilik_belgesi', 'su_tesisati_mesleki_belge', 'yuksekte_calisma_egitimi_beyani',
  'periyodik_kontrol_yetki_belgesi', 'dogalgaz_teknik_servis_yeterlilik_belgesi', 'fgaz_mesleki_yeterlilik_belgesi',
];
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cleanza-rules',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const usta = (uid, providerStatus, docType, status) =>
      setDoc(doc(db, 'users', uid), { providerStatus, verificationDocuments: { [docType]: { status } } });
    await usta('waiting', 'pending_review', 'identity_document', 'pending');
    await usta('approvedUsta', 'approved', 'fgaz_mesleki_yeterlilik_belgesi', 'pending');
    await usta('reviewed', 'approved', 'identity_document', 'approved');
    await setDoc(doc(db, 'staff', 'staff1'), {
      role: 'agent', employmentStatus: 'active', isActive: true, permissions: { 'providers.approve': true, 'crm.access': true },
    });
  });
});
after(() => env.cleanup());

const pending = (uid) =>
  getDocs(query(
    collection(env.authenticatedContext(uid).firestore(), 'users'),
    or(...TYPES.map((type) => where(`verificationDocuments.${type}.status`, '==', 'pending'))),
  ));

test('staff get every usta with a waiting document, approved ones too', async () => {
  const snap = await assertSucceeds(pending('staff1'));
  assert.deepEqual(snap.docs.map((d) => d.id).sort(), ['approvedUsta', 'waiting']);
});

test('ustas and customers cannot run it', async () => {
  await assertFails(pending('waiting'));
  await assertFails(pending('customer1'));
});
