"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const market_location_policy_1 = require("./market_location_policy");
(0, node_test_1.default)('enabled İzmir district permits consumer onboarding when district override is set', () => {
    const effective = (0, market_location_policy_1.resolveEffectiveMarketSettings)({
        city: 'İzmir',
        district: 'Konak',
        districtDoc: {
            ...(0, market_location_policy_1.defaultDistrictSettings)('İzmir', 'Konak'),
            consumerOnboarding: true,
            corporateOnboarding: true,
            normalJobs: true,
            emergencyJobs: true,
        },
    });
    const result = (0, market_location_policy_1.evaluateMarketEligibility)(effective, 'consumer_onboarding', 'district');
    strict_1.default.equal(result.allowed, true);
});
(0, node_test_1.default)('disabled İzmir district denies consumer and corporate onboarding', () => {
    const effective = (0, market_location_policy_1.resolveEffectiveMarketSettings)({
        city: 'İzmir',
        district: 'Bornova',
    });
    strict_1.default.equal((0, market_location_policy_1.evaluateMarketEligibility)(effective, 'consumer_onboarding', 'district').allowed, false);
    strict_1.default.equal((0, market_location_policy_1.evaluateMarketEligibility)(effective, 'corporate_onboarding', 'district').allowed, false);
});
(0, node_test_1.default)('another city allows provider onboarding while denying customers', () => {
    const effective = (0, market_location_policy_1.resolveEffectiveMarketSettings)({
        city: 'Ankara',
        district: 'Çankaya',
    });
    strict_1.default.equal((0, market_location_policy_1.evaluateMarketEligibility)(effective, 'provider_onboarding', 'city').allowed, true);
    strict_1.default.equal((0, market_location_policy_1.evaluateMarketEligibility)(effective, 'consumer_onboarding', 'city').allowed, false);
    strict_1.default.equal((0, market_location_policy_1.evaluateMarketEligibility)(effective, 'corporate_onboarding', 'city').allowed, false);
});
(0, node_test_1.default)('district override wins over city default', () => {
    const city = (0, market_location_policy_1.mergeMarketSettings)((0, market_location_policy_1.defaultCitySettings)('İzmir'), {
        consumerOnboarding: false,
        normalJobs: false,
    });
    const effective = (0, market_location_policy_1.resolveEffectiveMarketSettings)({
        city: 'İzmir',
        district: 'Konak',
        cityDoc: city,
        districtDoc: {
            ...(0, market_location_policy_1.defaultDistrictSettings)('İzmir', 'Konak'),
            consumerOnboarding: true,
            normalJobs: true,
        },
    });
    strict_1.default.equal((0, market_location_policy_1.evaluateMarketEligibility)(effective, 'normal_job', 'district').allowed, true);
});
(0, node_test_1.default)('normalized service address keys use city and district labels', () => {
    strict_1.default.equal((0, market_location_policy_1.normalizeCityLabel)('izmir'), 'İzmir');
    strict_1.default.equal((0, market_location_policy_1.normalizeMarketKey)('Konak'), 'konak');
});
(0, node_test_1.default)('closed market denies new normal and emergency jobs', () => {
    const effective = (0, market_location_policy_1.mergeMarketSettings)((0, market_location_policy_1.defaultDistrictSettings)('İzmir', 'Konak'), {
        marketState: 'closed',
        consumerOnboarding: false,
        corporateOnboarding: false,
        providerOnboarding: false,
        normalJobs: false,
        emergencyJobs: false,
    });
    strict_1.default.equal((0, market_location_policy_1.evaluateMarketEligibility)(effective, 'normal_job', 'district').allowed, false);
    strict_1.default.equal((0, market_location_policy_1.evaluateMarketEligibility)(effective, 'emergency_job', 'district').allowed, false);
});
(0, node_test_1.default)('consumer and corporate denial messages are safe Turkish copy', () => {
    const effective = (0, market_location_policy_1.defaultDistrictSettings)('İzmir', 'Konak');
    const consumer = (0, market_location_policy_1.evaluateMarketEligibility)(effective, 'consumer_onboarding', 'district');
    const corporate = (0, market_location_policy_1.evaluateMarketEligibility)(effective, 'corporate_onboarding', 'district');
    strict_1.default.equal(consumer.message, market_location_policy_1.CONSUMER_DENIED_MESSAGE);
    strict_1.default.equal(corporate.message, market_location_policy_1.CORPORATE_DENIED_MESSAGE);
});
(0, node_test_1.default)('only clean jobs count toward the pilot', () => {
    const clean = (0, market_location_policy_1.isCleanPilotJob)({
        city: 'İzmir',
        district: 'Konak',
        status: 'closed',
        closureStatus: 'closed',
        workflow: { otpConfirmed: true, beforeMediaCompleted: true, afterMediaCompleted: true },
        beforeMediaComplete: true,
        afterMediaComplete: true,
        paymentStatus: 'mock_paid',
    });
    const dirty = (0, market_location_policy_1.isCleanPilotJob)({
        city: 'İzmir',
        district: 'Konak',
        status: 'closed',
        workflow: { otpConfirmed: true },
        correctionRequired: true,
        paymentStatus: 'mock_paid',
    });
    strict_1.default.equal(clean, true);
    strict_1.default.equal(dirty, false);
});
(0, node_test_1.default)('reaching 20 does not imply automatic expansion', () => {
    strict_1.default.equal((0, market_location_policy_1.pilotReviewRequired)(20), true);
    strict_1.default.equal((0, market_location_policy_1.pilotReviewRequired)(19), false);
    strict_1.default.equal(market_location_policy_1.IZMIR_PILOT_REVIEW_MESSAGE.includes('YÖNETİCİ İNCELEMESİ'), true);
});
(0, node_test_1.default)('country default keeps provider onboarding enabled', () => {
    const country = (0, market_location_policy_1.defaultCountrySettings)();
    strict_1.default.equal(country.providerOnboarding, true);
    strict_1.default.equal(country.consumerOnboarding, false);
});
(0, node_test_1.default)('İzmir city default is customer pilot with district-level control', () => {
    const city = (0, market_location_policy_1.defaultCitySettings)('İzmir');
    strict_1.default.equal(city.marketState, 'customer_pilot');
    strict_1.default.equal(city.isPilotCity, true);
    strict_1.default.equal(city.consumerOnboarding, false);
});
