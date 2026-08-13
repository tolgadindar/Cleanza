import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const schedulerSrc = readFileSync(
  join(root, 'src', 'notifications', 'reminder_scheduler.ts'),
  'utf8',
);
const workerSrc = readFileSync(join(root, 'src', 'notifications', 'reminder_worker.ts'), 'utf8');
const advanceSrc = readFileSync(
  join(root, 'src', 'marketplace', 'advance_provider_workflow.ts'),
  'utf8',
);
const typesSrc = readFileSync(join(root, 'src', 'notifications', 'notification_types.ts'), 'utf8');
const defaultsSrc = readFileSync(
  join(root, 'src', 'notifications', 'notification_settings_defaults.ts'),
  'utf8',
);

describe('P1: SLA reminders — work-in-progress and completion-approval reminders were pure client-side TODO stubs (sla_service.dart) with no backend automation at all', () => {
  it('workProgressReminder and completionReminder are registered event keys', () => {
    assert.match(typesSrc, /'workProgressReminder'/);
    assert.match(typesSrc, /'completionReminder'/);
  });

  it('both new event keys have default channel preferences', () => {
    assert.match(defaultsSrc, /workProgressReminder: \{ email: false, sms: false, inApp: true \}/);
    assert.match(defaultsSrc, /completionReminder: \{ email: true, sms: true, inApp: true \}/);
  });

  it('scheduleWorkStartedReminder schedules a single reminder to the provider', () => {
    const body = schedulerSrc.slice(
      schedulerSrc.indexOf('export async function scheduleWorkStartedReminder'),
      schedulerSrc.indexOf('export async function scheduleJobCompletedReminders'),
    );
    assert.match(body, /eventKey: 'workProgressReminder'/);
    assert.match(body, /userId: params\.providerId/);
  });

  it('scheduleJobCompletedReminders schedules two reminders to the customer', () => {
    const body = schedulerSrc.slice(
      schedulerSrc.indexOf('export async function scheduleJobCompletedReminders'),
      schedulerSrc.indexOf('export async function cancelReminders'),
    );
    assert.match(body, /eventKey: 'completionReminder'/g);
    assert.equal((body.match(/eventKey: 'completionReminder'/g) ?? []).length, 2);
    assert.match(body, /userId: params\.customerId/);
  });

  it('advance_provider_workflow triggers the reminders at the started/completed steps, not before', () => {
    assert.match(advanceSrc, /if \(step === 'started'\) \{\s*scheduleWorkStartedReminder/);
    assert.match(advanceSrc, /if \(step === 'completed'\) \{/);
    assert.match(advanceSrc, /scheduleJobCompletedReminders\(\{ customerId, jobId \}\)/);
  });

  it('reminder_worker skips a stale work-progress reminder once evidence is already uploaded or the job moved on', () => {
    const body = workerSrc.slice(
      workerSrc.indexOf("eventKey === 'workProgressReminder'"),
      workerSrc.indexOf("eventKey === 'completionReminder'"),
    );
    assert.match(body, /job\.status !== 'work_started' \|\| evidenceComplete/);
  });

  it('reminder_worker skips a stale completion reminder once the job is no longer waiting on OTP confirmation', () => {
    const body = workerSrc.slice(workerSrc.indexOf("eventKey === 'completionReminder'"));
    assert.match(body, /job\.status !== 'work_completed'/);
  });
});
