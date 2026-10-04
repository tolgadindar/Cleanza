import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EVENT_COPY } from './event_catalog';
import { DEFAULT_NOTIFICATION_SETTINGS } from './notification_settings_defaults';

describe('provider company nudge', () => {
  it('is in-app only by default (no unsolicited SMS/e-mail)', () => {
    assert.deepEqual(DEFAULT_NOTIFICATION_SETTINGS.providerBusinessTip, {
      email: false,
      sms: false,
      inApp: true,
    });
  });

  it('has copy that defers the decision to an accountant and points home', () => {
    const copy = EVENT_COPY.providerBusinessTip;
    assert.match(copy.body, /mali müşavir/);
    assert.equal(copy.actionRoute, '/provider_home');
  });
});
