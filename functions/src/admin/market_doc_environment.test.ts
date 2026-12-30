import test from 'node:test';
import assert from 'node:assert/strict';
import { marketDocForEnvironment } from './market_location_management';
import { defaultCitySettings } from './market_location_policy';

const live = { ...defaultCitySettings('İzmir'), normalJobs: true };
const fixture = { ...defaultCitySettings('İzmir', 'sandbox'), testRunId: 'run_1' };

test('a test customer follows the live opening of a place when the request asks for it', () => {
  assert.equal(marketDocForEnvironment(live, { environment: 'sandbox', sandboxReadsLiveMarket: true }), live);
});

test('elsewhere the test environment still does not see live settings', () => {
  assert.equal(marketDocForEnvironment(live, { environment: 'sandbox' }), null);
});

test('a real customer never sees test settings', () => {
  for (const sandboxReadsLiveMarket of [true, false]) {
    assert.equal(marketDocForEnvironment(fixture, { environment: 'live', sandboxReadsLiveMarket }), null);
    assert.equal(marketDocForEnvironment(live, { environment: 'live', sandboxReadsLiveMarket }), live);
  }
});

test('settings of another test run are not used', () => {
  const params = { environment: 'sandbox' as const, sandboxReadsLiveMarket: true };
  assert.equal(marketDocForEnvironment(fixture, { ...params, testRunId: 'run_1' }), fixture);
  assert.equal(marketDocForEnvironment(fixture, { ...params, testRunId: 'run_2' }), null);
});
