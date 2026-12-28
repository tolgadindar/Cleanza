/** Who can read a conversation, also when a uid holds a "_" (sb_… buyer accounts). */
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cleanza-rules',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const [id, a, b] of [['m1', 'sb_buyer9', 'usta1'], ['m2', 'cust1', 'usta1']]) {
      await setDoc(doc(ctx.firestore(), 'messages', id), {
        chatId: `${a}_${b}`,
        senderId: b,
        receiverId: a,
        text: 'Merhaba',
        isRead: false,
        timestamp: new Date(),
      });
    }
  });
});
after(() => env.cleanup());

const readChat = (uid, chatId) =>
  getDocs(
    query(
      collection(env.authenticatedContext(uid).firestore(), 'messages'),
      where('chatId', '==', chatId),
      orderBy('timestamp'),
    ),
  );

test('both people of a conversation read it, also a separate buyer account', async () => {
  await assertSucceeds(readChat('usta1', 'sb_buyer9_usta1'));
  await assertSucceeds(readChat('sb_buyer9', 'sb_buyer9_usta1'));
  await assertSucceeds(readChat('cust1', 'cust1_usta1'));
  await assertSucceeds(readChat('usta1', 'cust1_usta1'));
});

test('nobody else does', async () => {
  await assertFails(readChat('buyer9', 'sb_buyer9_usta1'));
  await assertFails(readChat('cust2', 'cust1_usta1'));
  await assertFails(readChat('usta', 'cust1_usta1'));
});

test('an iPhone may send its visitor heartbeat, an unknown platform may not', async () => {
  const beat = (platform) =>
    setDoc(doc(env.unauthenticatedContext().firestore(), 'presence', `s-${platform}`), {
      platform,
      lastSeen: serverTimestamp(),
      expiresAt: new Date(),
    });
  await assertSucceeds(beat('ios'));
  await assertSucceeds(beat('android'));
  await assertFails(beat('other'));
});
