import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { parseUstaCall } from '../support/voice_outbound_satisfaction_call';
import {
  hasRejectedDoc,
  missingRequiredDocs,
  manualCallsFor,
  mergeCalls,
  outreachFacts,
  PRODUCT_CALL_TOPIC_PENDING_APPROVAL,
} from './provider_outreach';
import {
  decideOutreach,
  isWithinOutreachWindow,
  OutreachCall,
  OutreachFacts,
  OutreachReason,
  saysDoNotCall,
} from './provider_outreach_policy';

/** Istanbul wall-clock time (UTC+3 all year). 2026-12-10 is a Thursday. */
const at = (stamp: string) => Date.parse(`${stamp}:00+03:00`);

const call = (stamp: string, outcome: OutreachCall['outcome'] = 'no_answer', reason: OutreachCall['reason'] = 'belge_eksik'): OutreachCall => ({
  at: at(stamp),
  reason,
  conversationId: `conv_${stamp}`,
  outcome,
});

function facts(now: string, extra: Partial<OutreachFacts> = {}): OutreachFacts {
  return {
    nowMs: at(now),
    createdAtMs: at('2026-12-10T10:00'),
    isTestAccount: false,
    optedOut: false,
    hasPhone: true,
    isApproved: false,
    isBlocked: false,
    onboardingIncomplete: true,
    hasProductTrade: true,
    listingCount: 0,
    productScriptApproved: true,
    calls: [],
    ...extra,
  };
}

const verdict = (now: string, extra: Partial<OutreachFacts> = {}, reason: OutreachReason = 'belge_eksik') =>
  decideOutreach(reason, facts(now, extra)).reason;

describe('usta calling rules: hours', () => {
  it('Monday-Saturday 10:00-18:30, never on Sunday', () => {
    assert.equal(isWithinOutreachWindow(at('2026-12-10T09:59')), false);
    assert.equal(isWithinOutreachWindow(at('2026-12-10T10:00')), true);
    assert.equal(isWithinOutreachWindow(at('2026-12-10T18:29')), true);
    assert.equal(isWithinOutreachWindow(at('2026-12-10T18:30')), false);
    assert.equal(isWithinOutreachWindow(at('2026-12-12T12:00')), true); // Saturday
    assert.equal(isWithinOutreachWindow(at('2026-12-13T12:00')), false); // Sunday
    assert.equal(verdict('2026-12-10T09:30', { createdAtMs: at('2026-12-10T09:00') }), 'outside_hours');
  });
});

describe('usta calling rules: who is never called', () => {
  it('test accounts, opted-out, blocked and phoneless ustas, for every reason', () => {
    for (const reason of ['belge_eksik', 'urun_ekle', 'geri_arama'] as const) {
      assert.equal(verdict('2026-12-10T11:00', { isTestAccount: true }, reason), 'test_account');
      assert.equal(verdict('2026-12-10T11:00', { optedOut: true }, reason), 'opted_out');
    }
    assert.equal(verdict('2026-12-10T11:00', { isBlocked: true }), 'account_blocked');
    assert.equal(verdict('2026-12-10T11:00', { hasPhone: false }), 'no_phone');
  });

  it('document calls stop once approved or once the documents are in', () => {
    assert.equal(verdict('2026-12-10T11:00', { isApproved: true }), 'already_approved');
    assert.equal(verdict('2026-12-10T11:00', { onboardingIncomplete: false }), 'documents_complete');
    assert.equal(verdict('2027-01-20T11:00'), 'too_old');
  });
});

describe('usta calling rules: daily and total limits', () => {
  it('first call as soon as the window allows', () => {
    assert.equal(verdict('2026-12-10T10:05'), 'allowed');
    assert.equal(verdict('2026-12-10T11:00'), 'allowed');
  });

  it('application day: one retry, 3 hours after an unanswered first call', () => {
    const calls = [call('2026-12-10T10:05')];
    assert.equal(verdict('2026-12-10T12:00', { calls }), 'too_soon');
    assert.equal(verdict('2026-12-10T13:05', { calls }), 'allowed');
    assert.equal(verdict('2026-12-10T17:00', { calls: [...calls, call('2026-12-10T13:05')] }), 'daily_limit');
    assert.equal(verdict('2026-12-10T15:00', { calls: [call('2026-12-10T10:05', 'reached')] }), 'daily_limit');
  });

  it('an evening applicant keeps the retry on the next morning', () => {
    const createdAtMs = at('2026-12-10T21:00');
    assert.equal(verdict('2026-12-11T13:30', { createdAtMs, calls: [call('2026-12-11T10:00')] }), 'allowed');
  });

  it('no retry on any later day', () => {
    assert.equal(verdict('2026-12-14T16:00', { calls: [call('2026-12-14T10:00')] }), 'daily_limit');
  });

  it('then the next business day, then 3 business days later, then a human', () => {
    const day0 = [call('2026-12-10T10:05'), call('2026-12-10T13:05')];
    assert.equal(verdict('2026-12-11T11:00', { calls: day0 }), 'allowed');
    const day1 = [...day0, call('2026-12-11T11:00')];
    assert.equal(verdict('2026-12-14T11:00', { calls: day1 }), 'too_soon'); // Sat + Mon = 2 business days
    assert.equal(verdict('2026-12-15T11:00', { calls: day1 }), 'allowed');
    const done = decideOutreach('belge_eksik', facts('2026-12-16T11:00', { calls: [...day1, call('2026-12-15T11:00')] }));
    assert.deepEqual(done, { call: false, reason: 'max_calls', needsHuman: true });
  });

  it('Saturday to Monday is one business day', () => {
    const calls = [call('2026-12-12T10:05'), call('2026-12-12T13:30')];
    assert.equal(verdict('2026-12-14T10:30', { calls }), 'allowed');
  });

  it('after a real conversation it waits 3 business days', () => {
    const calls = [call('2026-12-10T10:05', 'reached')];
    assert.equal(verdict('2026-12-11T11:00', { calls }), 'too_soon');
    assert.equal(verdict('2026-12-14T11:00', { calls }), 'allowed');
  });

  it('manual CRM calls count toward the day and the total', () => {
    const today = [call('2026-12-10T10:20', 'hung_up', 'manual')];
    // Signed up days ago: no same-day retry.
    assert.equal(verdict('2026-12-10T15:00', { createdAtMs: at('2026-12-05T10:00'), calls: today }), 'daily_limit');
    const four = ['2026-12-05', '2026-12-07', '2026-12-08', '2026-12-09'].map((d) => call(`${d}T11:00`, 'reached', 'manual'));
    assert.equal(verdict('2026-12-14T11:00', { createdAtMs: at('2026-12-05T10:00'), calls: four }), 'max_calls');
  });

  it('a call whose result is not in yet blocks; unreadable results stop everything', () => {
    assert.equal(verdict('2026-12-10T10:10', { calls: [call('2026-12-10T10:05', null)] }), 'result_pending');
    assert.equal(verdict('2026-12-14T11:00', { calls: [call('2026-12-10T10:05', 'unreadable')] }), 'results_unreadable');
  });

  it('a failed attempt is not retried the same day and does not use up the total', () => {
    const calls = [call('2026-12-10T10:05', 'not_placed')];
    assert.equal(verdict('2026-12-10T15:00', { calls }), 'daily_limit');
    assert.equal(verdict('2026-12-11T11:00', { calls }), 'allowed');
  });
});

describe('usta calling rules: product and call-back', () => {
  const approved = { isApproved: true, onboardingIncomplete: false };

  it('product call is refused until its script is approved', () => {
    assert.equal(PRODUCT_CALL_TOPIC_PENDING_APPROVAL, '');
    assert.equal(verdict('2026-12-10T11:00', { ...approved, productScriptApproved: false }, 'urun_ekle'), 'script_not_approved');
  });

  it('once approved: only approved ustas with a product trade and no listing, once in 14 days', () => {
    assert.equal(verdict('2026-12-10T11:00', approved, 'urun_ekle'), 'allowed');
    assert.equal(verdict('2026-12-10T11:00', {}, 'urun_ekle'), 'not_approved');
    assert.equal(verdict('2026-12-10T11:00', { ...approved, listingCount: 1 }, 'urun_ekle'), 'has_listing');
    assert.equal(verdict('2026-12-10T11:00', { ...approved, hasProductTrade: false }, 'urun_ekle'), 'no_product_trade');
    const calls = [call('2026-12-01T11:00', 'reached', 'urun_ekle')];
    assert.equal(verdict('2026-12-14T11:00', { ...approved, calls }, 'urun_ekle'), 'recently_called');
    assert.equal(verdict('2026-12-15T12:00', { ...approved, calls }, 'urun_ekle'), 'allowed');
  });

  it('call-back: allowed at the asked time, still one a day and four in total', () => {
    const calls = [call('2026-12-10T10:05', 'reached')];
    assert.equal(verdict('2026-12-11T16:00', { calls }, 'geri_arama'), 'allowed');
    assert.equal(verdict('2026-12-10T16:00', { calls }, 'geri_arama'), 'daily_limit');
    assert.equal(verdict('2026-12-11T16:00', approved, 'geri_arama'), 'script_not_approved');
  });
});

describe('usta calling rules: "do not call me"', () => {
  it('recognises a refusal', () => {
    for (const line of [
      'Beni bir daha aramayın',
      'Lütfen aramayınız.',
      'İlgilenmiyorum kardeşim',
      'bir daha arama',
      'Aranmak istemiyorum',
    ]) {
      assert.equal(saysDoNotCall([line]), true, line);
    }
  });

  it('does not mistake a normal answer for one', () => {
    for (const line of [
      'Yarın tekrar aramanızı rica ederim',
      'Akşam arayın',
      'Aramayı bekliyordum',
      'Tamam yükleyeceğim',
      'Şu an işteyim, sonra arayabilir misiniz',
    ]) {
      assert.equal(saysDoNotCall([line]), false, line);
    }
  });
});

describe('usta calling rules: call results and history', () => {
  const conversation = (callResult: string, userMessages: string[], status = 'done') => ({
    status,
    metadata: { phone_call: { call_result: callResult, external_number: '+905551112233' } },
    transcript: [
      { role: 'agent', message: 'Merhaba' },
      ...userMessages.map((message) => ({ role: 'user', message })),
    ],
  });

  it('reached means the usta actually said something', () => {
    assert.equal(parseUstaCall(conversation('answered', ['Evet buyurun']))?.outcome, 'reached');
    assert.equal(parseUstaCall(conversation('answered', []))?.outcome, 'hung_up');
    assert.equal(parseUstaCall(conversation('answered', ['...']))?.outcome, 'hung_up');
    assert.equal(parseUstaCall(conversation('answered', ['Aradığınız kişi şu anda cevap veremiyor']))?.outcome, 'hung_up');
    assert.equal(parseUstaCall(conversation('busy', []))?.outcome, 'busy');
    assert.equal(parseUstaCall(conversation('no_answer', []))?.outcome, 'no_answer');
    assert.equal(parseUstaCall(conversation('answered', [], 'processing')), null);
  });

  it('a staff call with only a phone number is matched to the usta by phone', () => {
    const manual = [
      { providerId: '', phone: '+905551112233', at: 1, conversationId: 'a' },
      { providerId: 'other', phone: '+905551112233', at: 2, conversationId: 'b' },
      { providerId: 'u1', phone: '', at: 3, conversationId: 'c' },
    ];
    assert.deepEqual(manualCallsFor(manual, 'u1', '+905551112233').map((c) => c.conversationId), ['a', 'c']);
    assert.deepEqual(manualCallsFor(manual, 'u2', ''), []);
  });

  it('the same call seen in two places counts once', () => {
    const stored = call('2026-12-10T10:05', 'reached');
    const logged = { ...stored, at: stored.at + 4000, outcome: null };
    assert.equal(mergeCalls([stored], [logged]).length, 1);
    assert.equal(mergeCalls([logged], [stored])[0].outcome, 'reached');
    assert.equal(mergeCalls([stored], [call('2026-12-11T10:05')]).length, 2);
  });

  it('reads facts from a user doc', () => {
    const f = outreachFacts('u1', { isTestAccount: true, serviceCategories: ['elektrik'] }, { nowMs: 0, calls: [], listingCount: 0 });
    assert.equal(f.isTestAccount, true);
    assert.equal(f.hasProductTrade, true);
    assert.equal(f.onboardingIncomplete, true);
  });
});

describe('providerOutreachAutomation endpoint', () => {
  const root = join(__dirname, '..', '..');
  const src = readFileSync(join(root, 'src', 'marketplace', 'provider_outreach.ts'), 'utf8');
  const index = readFileSync(join(root, 'src', 'index.ts'), 'utf8');

  it('same shared-secret pattern as resolveCrmCaseAutomation, and exported', () => {
    assert.match(src, /cors: false, invoker: 'public', secrets: \[CRM_AUTOMATION_KEY, ELEVENLABS_API_KEY\]/);
    assert.match(src, /safeEqualStrings\(providedKey, CRM_AUTOMATION_KEY\.value\(\)\)/);
    assert.match(index, /\n  providerOutreachAutomation,/);
  });

  it('the office note never reaches the spoken script', () => {
    const dial = src.slice(src.indexOf('await triggerProviderApplicationFollowUpCall('), src.indexOf('if (placed.ok && note)'));
    assert.doesNotMatch(dial, /\bnote\b/);
  });
});

describe('usta documents: a rejected one is missing again', () => {
  const doc = (status: string) => ({ status });
  const user = (status: string) => ({
    verificationDocuments: {
      identity_document: doc('approved'),
      residence_address_document: doc('pending'),
      criminal_record_document: doc(status),
    },
  });

  it('so reminders and calls go on', () => {
    assert.deepEqual(missingRequiredDocs(user('rejected')).map((d) => d.id), ['criminal_record_document']);
    assert.equal(hasRejectedDoc(user('rejected')), true);
    const facts = outreachFacts('u1', { ...user('rejected'), serviceCategories: ['elektrik'] }, { nowMs: 0, calls: [], listingCount: 0 });
    assert.equal(facts.onboardingIncomplete, true);
  });

  it('uploaded documents waiting for review are not chased', () => {
    assert.deepEqual(missingRequiredDocs(user('pending')), []);
    assert.equal(hasRejectedDoc(user('pending')), false);
    assert.equal(hasRejectedDoc({}), false);
  });
});
