import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSUMER_DENIED_MESSAGE,
  CORPORATE_DENIED_MESSAGE,
  IZMIR_PILOT_REVIEW_MESSAGE,
  defaultCitySettings,
  defaultCountrySettings,
  defaultDistrictSettings,
  evaluateMarketEligibility,
  isCleanPilotJob,
  mergeMarketSettings,
  normalizeCityLabel,
  normalizeMarketKey,
  pilotReviewRequired,
  resolveEffectiveMarketSettings,
} from './market_location_policy';

test('enabled İzmir district permits consumer onboarding when district override is set', () => {
  const effective = resolveEffectiveMarketSettings({
    city: 'İzmir',
    district: 'Konak',
    districtDoc: {
      ...defaultDistrictSettings('İzmir', 'Konak'),
      consumerOnboarding: true,
      corporateOnboarding: true,
      normalJobs: true,
      emergencyJobs: true,
    },
  });
  const result = evaluateMarketEligibility(effective, 'consumer_onboarding', 'district');
  assert.equal(result.allowed, true);
});

test('disabled İzmir district denies consumer and corporate onboarding', () => {
  const effective = resolveEffectiveMarketSettings({
    city: 'İzmir',
    district: 'Bornova',
  });
  assert.equal(
    evaluateMarketEligibility(effective, 'consumer_onboarding', 'district').allowed,
    false,
  );
  assert.equal(
    evaluateMarketEligibility(effective, 'corporate_onboarding', 'district').allowed,
    false,
  );
});

test('another city allows provider onboarding while denying customers', () => {
  const effective = resolveEffectiveMarketSettings({
    city: 'Ankara',
    district: 'Çankaya',
  });
  assert.equal(
    evaluateMarketEligibility(effective, 'provider_onboarding', 'city').allowed,
    true,
  );
  assert.equal(
    evaluateMarketEligibility(effective, 'consumer_onboarding', 'city').allowed,
    false,
  );
  assert.equal(
    evaluateMarketEligibility(effective, 'corporate_onboarding', 'city').allowed,
    false,
  );
});

test('district override wins over city default', () => {
  const city = mergeMarketSettings(defaultCitySettings('İzmir'), {
    consumerOnboarding: false,
    normalJobs: false,
  });
  const effective = resolveEffectiveMarketSettings({
    city: 'İzmir',
    district: 'Konak',
    cityDoc: city,
    districtDoc: {
      ...defaultDistrictSettings('İzmir', 'Konak'),
      consumerOnboarding: true,
      normalJobs: true,
    },
  });
  assert.equal(
    evaluateMarketEligibility(effective, 'normal_job', 'district').allowed,
    true,
  );
});

test('normalized service address keys use city and district labels', () => {
  assert.equal(normalizeCityLabel('izmir'), 'İzmir');
  assert.equal(normalizeMarketKey('Konak'), 'konak');
});

test('closed market denies new normal and emergency jobs', () => {
  const effective = mergeMarketSettings(defaultDistrictSettings('İzmir', 'Konak'), {
    marketState: 'closed',
    consumerOnboarding: false,
    corporateOnboarding: false,
    providerOnboarding: false,
    normalJobs: false,
    emergencyJobs: false,
  });
  assert.equal(evaluateMarketEligibility(effective, 'normal_job', 'district').allowed, false);
  assert.equal(evaluateMarketEligibility(effective, 'emergency_job', 'district').allowed, false);
});

test('consumer and corporate denial messages are safe Turkish copy', () => {
  const effective = defaultDistrictSettings('İzmir', 'Konak');
  const consumer = evaluateMarketEligibility(effective, 'consumer_onboarding', 'district');
  const corporate = evaluateMarketEligibility(effective, 'corporate_onboarding', 'district');
  assert.equal(consumer.message, CONSUMER_DENIED_MESSAGE);
  assert.equal(corporate.message, CORPORATE_DENIED_MESSAGE);
});

test('only clean jobs count toward the pilot', () => {
  const clean = isCleanPilotJob({
    city: 'İzmir',
    district: 'Konak',
    status: 'closed',
    closureStatus: 'closed',
    workflow: { otpConfirmed: true, beforeMediaCompleted: true, afterMediaCompleted: true },
    beforeMediaComplete: true,
    afterMediaComplete: true,
    paymentStatus: 'mock_paid',
  });
  const dirty = isCleanPilotJob({
    city: 'İzmir',
    district: 'Konak',
    status: 'closed',
    workflow: { otpConfirmed: true },
    correctionRequired: true,
    paymentStatus: 'mock_paid',
  });
  assert.equal(clean, true);
  assert.equal(dirty, false);
});

test('reaching 20 does not imply automatic expansion', () => {
  assert.equal(pilotReviewRequired(20), true);
  assert.equal(pilotReviewRequired(19), false);
  assert.equal(IZMIR_PILOT_REVIEW_MESSAGE.includes('YÖNETİCİ İNCELEMESİ'), true);
});

test('country default keeps provider onboarding enabled', () => {
  const country = defaultCountrySettings();
  assert.equal(country.providerOnboarding, true);
  assert.equal(country.consumerOnboarding, false);
});

test('İzmir city default is customer pilot with district-level control', () => {
  const city = defaultCitySettings('İzmir');
  assert.equal(city.marketState, 'customer_pilot');
  assert.equal(city.isPilotCity, true);
  assert.equal(city.consumerOnboarding, false);
});
