"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const provider_outreach_1 = require("./provider_outreach");
const provider_outreach_policy_1 = require("./provider_outreach_policy");
/** Istanbul wall-clock time (UTC+3 all year). 2026-12-10 is a Thursday. */
const at = (stamp) => Date.parse(`${stamp}:00+03:00`);
const call = (stamp, outcome = 'no_answer', reason = 'belge_eksik') => ({
    at: at(stamp),
    reason,
    conversationId: `conv_${stamp}`,
    outcome,
});
function facts(now, extra = {}) {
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
const verdict = (now, extra = {}, reason = 'belge_eksik') => (0, provider_outreach_policy_1.decideOutreach)(reason, facts(now, extra)).reason;
(0, node_test_1.describe)('usta calling rules: hours', () => {
    (0, node_test_1.it)('Monday-Saturday 10:00-18:30, never on Sunday', () => {
        strict_1.default.equal((0, provider_outreach_policy_1.isWithinOutreachWindow)(at('2026-12-10T09:59')), false);
        strict_1.default.equal((0, provider_outreach_policy_1.isWithinOutreachWindow)(at('2026-12-10T10:00')), true);
        strict_1.default.equal((0, provider_outreach_policy_1.isWithinOutreachWindow)(at('2026-12-10T18:29')), true);
        strict_1.default.equal((0, provider_outreach_policy_1.isWithinOutreachWindow)(at('2026-12-10T18:30')), false);
        strict_1.default.equal((0, provider_outreach_policy_1.isWithinOutreachWindow)(at('2026-12-12T12:00')), true); // Saturday
        strict_1.default.equal((0, provider_outreach_policy_1.isWithinOutreachWindow)(at('2026-12-13T12:00')), false); // Sunday
        strict_1.default.equal(verdict('2026-12-10T09:30', { createdAtMs: at('2026-12-10T09:00') }), 'outside_hours');
    });
});
(0, node_test_1.describe)('usta calling rules: who is never called', () => {
    (0, node_test_1.it)('test accounts, opted-out, blocked and phoneless ustas, for every reason', () => {
        for (const reason of ['belge_eksik', 'urun_ekle', 'geri_arama']) {
            strict_1.default.equal(verdict('2026-12-10T11:00', { isTestAccount: true }, reason), 'test_account');
            strict_1.default.equal(verdict('2026-12-10T11:00', { optedOut: true }, reason), 'opted_out');
        }
        strict_1.default.equal(verdict('2026-12-10T11:00', { isBlocked: true }), 'account_blocked');
        strict_1.default.equal(verdict('2026-12-10T11:00', { hasPhone: false }), 'no_phone');
    });
    (0, node_test_1.it)('document calls stop once approved or once the documents are in', () => {
        strict_1.default.equal(verdict('2026-12-10T11:00', { isApproved: true }), 'already_approved');
        strict_1.default.equal(verdict('2026-12-10T11:00', { onboardingIncomplete: false }), 'documents_complete');
        strict_1.default.equal(verdict('2027-01-20T11:00'), 'too_old');
    });
});
(0, node_test_1.describe)('usta calling rules: daily and total limits', () => {
    (0, node_test_1.it)('first call as soon as the window allows', () => {
        strict_1.default.equal(verdict('2026-12-10T10:05'), 'allowed');
        strict_1.default.equal(verdict('2026-12-10T11:00'), 'allowed');
    });
    (0, node_test_1.it)('application day: one retry, 3 hours after an unanswered first call', () => {
        const calls = [call('2026-12-10T10:05')];
        strict_1.default.equal(verdict('2026-12-10T12:00', { calls }), 'too_soon');
        strict_1.default.equal(verdict('2026-12-10T13:05', { calls }), 'allowed');
        strict_1.default.equal(verdict('2026-12-10T17:00', { calls: [...calls, call('2026-12-10T13:05')] }), 'daily_limit');
        strict_1.default.equal(verdict('2026-12-10T15:00', { calls: [call('2026-12-10T10:05', 'reached')] }), 'daily_limit');
    });
    (0, node_test_1.it)('an evening applicant keeps the retry on the next morning', () => {
        const createdAtMs = at('2026-12-10T21:00');
        strict_1.default.equal(verdict('2026-12-11T13:30', { createdAtMs, calls: [call('2026-12-11T10:00')] }), 'allowed');
    });
    (0, node_test_1.it)('no retry on any later day', () => {
        strict_1.default.equal(verdict('2026-12-14T16:00', { calls: [call('2026-12-14T10:00')] }), 'daily_limit');
    });
    (0, node_test_1.it)('then the next business day, then 3 business days later, then a human', () => {
        const day0 = [call('2026-12-10T10:05'), call('2026-12-10T13:05')];
        strict_1.default.equal(verdict('2026-12-11T11:00', { calls: day0 }), 'allowed');
        const day1 = [...day0, call('2026-12-11T11:00')];
        strict_1.default.equal(verdict('2026-12-14T11:00', { calls: day1 }), 'too_soon'); // Sat + Mon = 2 business days
        strict_1.default.equal(verdict('2026-12-15T11:00', { calls: day1 }), 'allowed');
        const done = (0, provider_outreach_policy_1.decideOutreach)('belge_eksik', facts('2026-12-16T11:00', { calls: [...day1, call('2026-12-15T11:00')] }));
        strict_1.default.deepEqual(done, { call: false, reason: 'max_calls', needsHuman: true });
    });
    (0, node_test_1.it)('Saturday to Monday is one business day', () => {
        const calls = [call('2026-12-12T10:05'), call('2026-12-12T13:30')];
        strict_1.default.equal(verdict('2026-12-14T10:30', { calls }), 'allowed');
    });
    (0, node_test_1.it)('after a real conversation it waits 3 business days', () => {
        const calls = [call('2026-12-10T10:05', 'reached')];
        strict_1.default.equal(verdict('2026-12-11T11:00', { calls }), 'too_soon');
        strict_1.default.equal(verdict('2026-12-14T11:00', { calls }), 'allowed');
    });
    (0, node_test_1.it)('manual CRM calls count toward the day and the total', () => {
        const today = [call('2026-12-10T10:20', 'hung_up', 'manual')];
        // Signed up days ago: no same-day retry.
        strict_1.default.equal(verdict('2026-12-10T15:00', { createdAtMs: at('2026-12-05T10:00'), calls: today }), 'daily_limit');
        const four = ['2026-12-05', '2026-12-07', '2026-12-08', '2026-12-09'].map((d) => call(`${d}T11:00`, 'reached', 'manual'));
        strict_1.default.equal(verdict('2026-12-14T11:00', { createdAtMs: at('2026-12-05T10:00'), calls: four }), 'max_calls');
    });
    (0, node_test_1.it)('a call whose result is not in yet blocks; unreadable results stop everything', () => {
        strict_1.default.equal(verdict('2026-12-10T10:10', { calls: [call('2026-12-10T10:05', null)] }), 'result_pending');
        strict_1.default.equal(verdict('2026-12-14T11:00', { calls: [call('2026-12-10T10:05', 'unreadable')] }), 'results_unreadable');
    });
    (0, node_test_1.it)('a failed attempt is not retried the same day and does not use up the total', () => {
        const calls = [call('2026-12-10T10:05', 'not_placed')];
        strict_1.default.equal(verdict('2026-12-10T15:00', { calls }), 'daily_limit');
        strict_1.default.equal(verdict('2026-12-11T11:00', { calls }), 'allowed');
    });
});
(0, node_test_1.describe)('usta calling rules: product and call-back', () => {
    const approved = { isApproved: true, onboardingIncomplete: false };
    (0, node_test_1.it)('product call is refused until its script is approved', () => {
        strict_1.default.equal(provider_outreach_1.PRODUCT_CALL_TOPIC_PENDING_APPROVAL, '');
        strict_1.default.equal(verdict('2026-12-10T11:00', { ...approved, productScriptApproved: false }, 'urun_ekle'), 'script_not_approved');
    });
    (0, node_test_1.it)('once approved: only approved ustas with a product trade and no listing, once in 14 days', () => {
        strict_1.default.equal(verdict('2026-12-10T11:00', approved, 'urun_ekle'), 'allowed');
        strict_1.default.equal(verdict('2026-12-10T11:00', {}, 'urun_ekle'), 'not_approved');
        strict_1.default.equal(verdict('2026-12-10T11:00', { ...approved, listingCount: 1 }, 'urun_ekle'), 'has_listing');
        strict_1.default.equal(verdict('2026-12-10T11:00', { ...approved, hasProductTrade: false }, 'urun_ekle'), 'no_product_trade');
        const calls = [call('2026-12-01T11:00', 'reached', 'urun_ekle')];
        strict_1.default.equal(verdict('2026-12-14T11:00', { ...approved, calls }, 'urun_ekle'), 'recently_called');
        strict_1.default.equal(verdict('2026-12-15T12:00', { ...approved, calls }, 'urun_ekle'), 'allowed');
    });
    (0, node_test_1.it)('call-back: allowed at the asked time, still one a day and four in total', () => {
        const calls = [call('2026-12-10T10:05', 'reached')];
        strict_1.default.equal(verdict('2026-12-11T16:00', { calls }, 'geri_arama'), 'allowed');
        strict_1.default.equal(verdict('2026-12-10T16:00', { calls }, 'geri_arama'), 'daily_limit');
        strict_1.default.equal(verdict('2026-12-11T16:00', approved, 'geri_arama'), 'script_not_approved');
    });
});
(0, node_test_1.describe)('usta calling rules: "do not call me"', () => {
    (0, node_test_1.it)('recognises a refusal', () => {
        for (const line of [
            'Beni bir daha aramayın',
            'Lütfen aramayınız.',
            'İlgilenmiyorum kardeşim',
            'bir daha arama',
            'Aranmak istemiyorum',
        ]) {
            strict_1.default.equal((0, provider_outreach_policy_1.saysDoNotCall)([line]), true, line);
        }
    });
    (0, node_test_1.it)('does not mistake a normal answer for one', () => {
        for (const line of [
            'Yarın tekrar aramanızı rica ederim',
            'Akşam arayın',
            'Aramayı bekliyordum',
            'Tamam yükleyeceğim',
            'Şu an işteyim, sonra arayabilir misiniz',
        ]) {
            strict_1.default.equal((0, provider_outreach_policy_1.saysDoNotCall)([line]), false, line);
        }
    });
});
(0, node_test_1.describe)('usta calling rules: call results and history', () => {
    const conversation = (callResult, userMessages, status = 'done') => ({
        status,
        metadata: { phone_call: { call_result: callResult, external_number: '+905551112233' } },
        transcript: [
            { role: 'agent', message: 'Merhaba' },
            ...userMessages.map((message) => ({ role: 'user', message })),
        ],
    });
    (0, node_test_1.it)('reached means the usta actually said something', () => {
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.parseUstaCall)(conversation('answered', ['Evet buyurun']))?.outcome, 'reached');
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.parseUstaCall)(conversation('answered', []))?.outcome, 'hung_up');
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.parseUstaCall)(conversation('answered', ['...']))?.outcome, 'hung_up');
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.parseUstaCall)(conversation('answered', ['Aradığınız kişi şu anda cevap veremiyor']))?.outcome, 'hung_up');
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.parseUstaCall)(conversation('busy', []))?.outcome, 'busy');
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.parseUstaCall)(conversation('no_answer', []))?.outcome, 'no_answer');
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.parseUstaCall)(conversation('answered', [], 'processing')), null);
    });
    (0, node_test_1.it)('a staff call with only a phone number is matched to the usta by phone', () => {
        const manual = [
            { providerId: '', phone: '+905551112233', at: 1, conversationId: 'a' },
            { providerId: 'other', phone: '+905551112233', at: 2, conversationId: 'b' },
            { providerId: 'u1', phone: '', at: 3, conversationId: 'c' },
        ];
        strict_1.default.deepEqual((0, provider_outreach_1.manualCallsFor)(manual, 'u1', '+905551112233').map((c) => c.conversationId), ['a', 'c']);
        strict_1.default.deepEqual((0, provider_outreach_1.manualCallsFor)(manual, 'u2', ''), []);
    });
    (0, node_test_1.it)('the same call seen in two places counts once', () => {
        const stored = call('2026-12-10T10:05', 'reached');
        const logged = { ...stored, at: stored.at + 4000, outcome: null };
        strict_1.default.equal((0, provider_outreach_1.mergeCalls)([stored], [logged]).length, 1);
        strict_1.default.equal((0, provider_outreach_1.mergeCalls)([logged], [stored])[0].outcome, 'reached');
        strict_1.default.equal((0, provider_outreach_1.mergeCalls)([stored], [call('2026-12-11T10:05')]).length, 2);
    });
    (0, node_test_1.it)('reads facts from a user doc', () => {
        const f = (0, provider_outreach_1.outreachFacts)('u1', { isTestAccount: true, serviceCategories: ['elektrik'] }, { nowMs: 0, calls: [], listingCount: 0 });
        strict_1.default.equal(f.isTestAccount, true);
        strict_1.default.equal(f.hasProductTrade, true);
        strict_1.default.equal(f.onboardingIncomplete, true);
    });
});
(0, node_test_1.describe)('providerOutreachAutomation endpoint', () => {
    const root = (0, node_path_1.join)(__dirname, '..', '..');
    const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'provider_outreach.ts'), 'utf8');
    const index = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
    (0, node_test_1.it)('same shared-secret pattern as resolveCrmCaseAutomation, and exported', () => {
        strict_1.default.match(src, /cors: false, invoker: 'public', secrets: \[CRM_AUTOMATION_KEY, ELEVENLABS_API_KEY\]/);
        strict_1.default.match(src, /safeEqualStrings\(providedKey, CRM_AUTOMATION_KEY\.value\(\)\)/);
        strict_1.default.match(index, /\n  providerOutreachAutomation,/);
    });
    (0, node_test_1.it)('the office note never reaches the spoken script', () => {
        const dial = src.slice(src.indexOf('await triggerProviderApplicationFollowUpCall('), src.indexOf('if (placed.ok && note)'));
        strict_1.default.doesNotMatch(dial, /\bnote\b/);
    });
});
(0, node_test_1.describe)('usta documents: a rejected one is missing again', () => {
    const doc = (status) => ({ status });
    const user = (status) => ({
        verificationDocuments: {
            identity_document: doc('approved'),
            residence_address_document: doc('pending'),
            criminal_record_document: doc(status),
        },
    });
    (0, node_test_1.it)('so reminders and calls go on', () => {
        strict_1.default.deepEqual((0, provider_outreach_1.missingRequiredDocs)(user('rejected')).map((d) => d.id), ['criminal_record_document']);
        strict_1.default.equal((0, provider_outreach_1.hasRejectedDoc)(user('rejected')), true);
        const facts = (0, provider_outreach_1.outreachFacts)('u1', { ...user('rejected'), serviceCategories: ['elektrik'] }, { nowMs: 0, calls: [], listingCount: 0 });
        strict_1.default.equal(facts.onboardingIncomplete, true);
    });
    (0, node_test_1.it)('uploaded documents waiting for review are not chased', () => {
        strict_1.default.deepEqual((0, provider_outreach_1.missingRequiredDocs)(user('pending')), []);
        strict_1.default.equal((0, provider_outreach_1.hasRejectedDoc)(user('pending')), false);
        strict_1.default.equal((0, provider_outreach_1.hasRejectedDoc)({}), false);
    });
});
