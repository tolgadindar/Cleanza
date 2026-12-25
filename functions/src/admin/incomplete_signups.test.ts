import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AuthAccountFacts,
  buildIncompleteSignups,
  isInternalOrTestEmail,
  isLikelyTestRobot,
  listIncompleteSignupsHandler,
} from './incomplete_signups';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const DAY = 24 * 3600_000;

function account(over: Partial<AuthAccountFacts>): AuthAccountFacts {
  return {
    uid: 'u1',
    email: 'ayse.yilmaz@gmail.com',
    providerIds: ['google.com'],
    createdAtMs: NOW - DAY,
    lastSignInMs: NOW - DAY,
    ...over,
  };
}

describe('CRM "Yarım kalan kayıt"', () => {
  it('lists only Auth accounts that have neither a profile nor a staff record, newest first', () => {
    const rows = buildIncompleteSignups(
      [
        account({ uid: 'old', createdAtMs: NOW - 9 * DAY }),
        account({ uid: 'hasProfile' }),
        account({ uid: 'isStaff' }),
        account({ uid: 'new' }),
      ],
      new Set(['hasProfile']),
      new Set(['isStaff']),
      NOW,
    );
    assert.deepEqual(rows.map((r) => r.uid), ['new', 'old']);
  });

  it('leaves out internal/test addresses, disabled accounts, anonymous ones and sign-ups still in progress', () => {
    const rows = buildIncompleteSignups(
      [
        account({ uid: 'a', email: 'customer.test@cleanza.com.tr' }),
        account({ uid: 'b', email: 'x@example.com' }),
        account({ uid: 'c', disabled: true }),
        account({ uid: 'd', email: undefined, phoneNumber: undefined, providerIds: [] }),
        account({ uid: 'e', createdAtMs: NOW - 60_000 }),
        account({ uid: 'phoneOnly', email: undefined, phoneNumber: '+905551112233', providerIds: ['phone'] }),
      ],
      new Set(),
      new Set(),
      NOW,
    );
    assert.deepEqual(rows.map((r) => r.uid), ['phoneOnly']);
    assert.equal(isInternalOrTestEmail('cleanza.app@gmail.com'), false);
  });

  it('marks a one-visit name.surname.12345 Google account as a likely test robot, and nobody else', () => {
    const robot = account({ email: 'jane.doe.48213@gmail.com' });
    assert.equal(isLikelyTestRobot(robot), true);
    assert.equal(isLikelyTestRobot({ ...robot, lastSignInMs: robot.createdAtMs + DAY }), false);
    assert.equal(isLikelyTestRobot({ ...robot, phoneNumber: '+905551112233' }), false);
    assert.equal(isLikelyTestRobot({ ...robot, providerIds: ['password'] }), false);
    assert.equal(isLikelyTestRobot(account({})), false);
  });

  it('refuses a caller who is not signed in', async () => {
    await assert.rejects(listIncompleteSignupsHandler({ data: {} } as never), { code: 'unauthenticated' });
  });
});
