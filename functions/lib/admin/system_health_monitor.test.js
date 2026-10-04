"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const system_health_monitor_1 = require("./system_health_monitor");
const now = Date.UTC(2026, 9, 4, 12, 0, 0);
const minutesAgo = (m) => now - m * 60 * 1000;
const pay = (over) => ({
    id: 'p1',
    state: 'paid_held',
    updatedAtMs: minutesAgo(5),
    isTestData: false,
    jobIsPaid: true,
    ...over,
});
const keys = (payments, email = true, sms = true) => (0, system_health_monitor_1.evaluateSystemHealth)({ nowMs: now, payments, emailConfigured: email, smsConfigured: sms }).map((p) => p.key);
(0, node_test_1.describe)('evaluateSystemHealth', () => {
    (0, node_test_1.it)('reports nothing when everything is healthy', () => {
        strict_1.default.deepEqual(keys([pay({})]), []);
    });
    (0, node_test_1.it)('flags a payment pending longer than the threshold, not a fresh one', () => {
        strict_1.default.deepEqual(keys([pay({ state: 'awaiting_customer_payment', updatedAtMs: minutesAgo(system_health_monitor_1.STUCK_PAYMENT_MINUTES + 1) })]), ['payments_stuck']);
        strict_1.default.deepEqual(keys([pay({ state: 'awaiting_customer_payment', updatedAtMs: minutesAgo(10) })]), []);
    });
    (0, node_test_1.it)('flags a paid payment whose job is not marked paid', () => {
        strict_1.default.deepEqual(keys([pay({ jobIsPaid: false })]), ['paid_job_not_marked']);
        strict_1.default.deepEqual(keys([pay({ jobIsPaid: null })]), []);
    });
    (0, node_test_1.it)('ignores sandbox payments', () => {
        strict_1.default.deepEqual(keys([pay({ isTestData: true, state: 'awaiting_customer_payment', updatedAtMs: minutesAgo(500) })]), []);
    });
    (0, node_test_1.it)('explains why e-mail is down without exposing any value', () => {
        const [problem] = (0, system_health_monitor_1.evaluateSystemHealth)({
            nowMs: now,
            payments: [],
            emailConfigured: false,
            emailMissingReason: 'EMAIL_PROVIDER_not_smtp',
            smsConfigured: true,
        });
        strict_1.default.match(problem.body, /EMAIL_PROVIDER/);
        strict_1.default.match(problem.body, /smtp/);
        strict_1.default.match((0, system_health_monitor_1.emailReasonText)('SMTP_PASS_missing'), /SMTP_PASS/);
    });
    (0, node_test_1.it)('flags dead notification channels', () => {
        strict_1.default.deepEqual(keys([], false, true), ['email_channel_down']);
        strict_1.default.deepEqual(keys([], true, false), ['sms_channel_down']);
        strict_1.default.deepEqual(keys([], false, false), ['email_channel_down', 'sms_channel_down']);
    });
});
