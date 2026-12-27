import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildNameCleanup, cleanupToken, NameRecord, savedNamePatch, undoPatch, userNameCleanupHandler } from './user_name_cleanup';

const user = (id: string, data: Record<string, unknown>): NameRecord => ({ collection: 'users', id, data });

describe('user name cleanup', () => {
  const records = [
    user('c1', { displayName: 'ayşe yılmaz', userType: 'customer' }),
    user('p1', { displayName: 'TOLGA DINDAR', userType: 'provider' }),
    user('p2', { displayName: 'P P', userType: 'provider', phoneNumber: '+905550000000' }),
    user('p3', { displayName: 'KAYA İNŞAAT LTD', userType: 'provider' }),
    user('t1', { displayName: 'test kisi', isTestAccount: true }),
    user('t2', { displayName: 'sahte kisi', email: 'x@cleanza.test' }),
    user('g1', { userType: 'customer', guestCreated: true }),
    { collection: 'provider_quick_leads' as const, id: 'l1', data: { fullName: 'mehmet kaya' } },
  ];

  it('lists spelling changes and unreal names apart', () => {
    const { changes, doubtful } = buildNameCleanup(records);
    assert.deepEqual(changes.map((c) => c.key), ['provider_quick_leads/l1', 'users/p1', 'users/c1']);
    assert.deepEqual(changes[1].after, { displayName: 'Tolga Dindar' });
    assert.equal(changes[1].guessed, true);
    assert.equal(changes[2].guessed, false);
    assert.deepEqual(doubtful.map((d) => [d.uid, d.problem]), [['p2', 'not_a_name']]);
  });

  it('the token follows the list', () => {
    const a = buildNameCleanup(records).changes;
    assert.equal(cleanupToken(a), cleanupToken(buildNameCleanup([...records]).changes));
    assert.notEqual(cleanupToken(a), cleanupToken(a.slice(1)));
  });

  it('undo keeps a name the person changed afterwards', () => {
    const change = { before: { displayName: 'ali kaya', firstName: 'ali' }, after: { displayName: 'Ali Kaya', firstName: 'Ali' } };
    assert.deepEqual(undoPatch({ displayName: 'Ali Kaya', firstName: 'Veli' }, change), { displayName: 'ali kaya' });
    assert.deepEqual(undoPatch(undefined, change), {});
  });

  it('a profile save is tidied once and other saves are ignored', () => {
    const patch = savedNamePatch(undefined, { displayName: 'ali kaya' });
    assert.deepEqual(patch, { displayName: 'Ali Kaya' });
    assert.deepEqual(savedNamePatch({ displayName: 'ali kaya' }, { displayName: 'Ali Kaya' }), {});
    assert.deepEqual(savedNamePatch({ displayName: 'ali kaya' }, { displayName: 'ali kaya', city: 'x' }), {});
    assert.deepEqual(savedNamePatch({ displayName: 'a' }, undefined), {});
  });

  it('is closed to anyone not signed in', async () => {
    await assert.rejects(userNameCleanupHandler({ data: {} } as never), { code: 'unauthenticated' });
  });
});
