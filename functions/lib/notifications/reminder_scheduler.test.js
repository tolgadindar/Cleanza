"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const schedulerSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'reminder_scheduler.ts'), 'utf8');
const workerSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'reminder_worker.ts'), 'utf8');
const advanceSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'advance_provider_workflow.ts'), 'utf8');
const typesSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'notification_types.ts'), 'utf8');
const defaultsSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'notification_settings_defaults.ts'), 'utf8');
(0, node_test_1.describe)('P1: SLA reminders — work-in-progress and completion-approval reminders were pure client-side TODO stubs (sla_service.dart) with no backend automation at all', () => {
    (0, node_test_1.it)('workProgressReminder and completionReminder are registered event keys', () => {
        strict_1.default.match(typesSrc, /'workProgressReminder'/);
        strict_1.default.match(typesSrc, /'completionReminder'/);
    });
    (0, node_test_1.it)('both new event keys have default channel preferences', () => {
        strict_1.default.match(defaultsSrc, /workProgressReminder: \{ email: false, sms: false, inApp: true \}/);
        strict_1.default.match(defaultsSrc, /completionReminder: \{ email: true, sms: true, inApp: true \}/);
    });
    (0, node_test_1.it)('scheduleWorkStartedReminder schedules a single reminder to the provider', () => {
        const body = schedulerSrc.slice(schedulerSrc.indexOf('export async function scheduleWorkStartedReminder'), schedulerSrc.indexOf('export async function scheduleJobCompletedReminders'));
        strict_1.default.match(body, /eventKey: 'workProgressReminder'/);
        strict_1.default.match(body, /userId: params\.providerId/);
    });
    (0, node_test_1.it)('scheduleJobCompletedReminders schedules two reminders to the customer', () => {
        const body = schedulerSrc.slice(schedulerSrc.indexOf('export async function scheduleJobCompletedReminders'), schedulerSrc.indexOf('export async function cancelReminders'));
        strict_1.default.match(body, /eventKey: 'completionReminder'/g);
        strict_1.default.equal((body.match(/eventKey: 'completionReminder'/g) ?? []).length, 2);
        strict_1.default.match(body, /userId: params\.customerId/);
    });
    (0, node_test_1.it)('advance_provider_workflow triggers the reminders at the started/completed steps, not before', () => {
        strict_1.default.match(advanceSrc, /if \(step === 'started'\) \{\s*scheduleWorkStartedReminder/);
        strict_1.default.match(advanceSrc, /if \(step === 'completed'\) \{/);
        strict_1.default.match(advanceSrc, /scheduleJobCompletedReminders\(\{ customerId, jobId \}\)/);
    });
    (0, node_test_1.it)('reminder_worker skips a stale work-progress reminder once evidence is already uploaded or the job moved on', () => {
        const body = workerSrc.slice(workerSrc.indexOf("eventKey === 'workProgressReminder'"), workerSrc.indexOf("eventKey === 'completionReminder'"));
        strict_1.default.match(body, /job\.status !== 'work_started' \|\| evidenceComplete/);
    });
    (0, node_test_1.it)('reminder_worker skips a stale completion reminder once the job is no longer waiting on OTP confirmation', () => {
        const body = workerSrc.slice(workerSrc.indexOf("eventKey === 'completionReminder'"));
        strict_1.default.match(body, /job\.status !== 'work_completed'/);
    });
});
