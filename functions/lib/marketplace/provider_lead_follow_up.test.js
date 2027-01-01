"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const provider_lead_follow_up_1 = require("./provider_lead_follow_up");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
// Wednesday 2026-12-16 11:00 Istanbul (08:00 UTC).
const WED_11 = Date.parse('2026-12-16T08:00:00Z');
const ENABLED_AT = WED_11 - 10 * provider_lead_follow_up_1.DAY_MS;
const settings = {
    enabled: true,
    enabledAtMs: ENABLED_AT,
    backlogFromMs: null,
    dailyCallCap: 10,
    instantDailyCallCap: 20,
    taskAssigneeStaffId: '',
};
function lead(overrides = {}) {
    return { status: 'new', phone: '+905551112233', createdAt: WED_11 - 3 * provider_lead_follow_up_1.HOUR_MS, ...overrides };
}
(0, node_test_1.describe)('readSettings', () => {
    (0, node_test_1.it)('is off by default and bounds the daily cap', () => {
        const s = (0, provider_lead_follow_up_1.readSettings)(undefined);
        strict_1.default.equal(s.enabled, false);
        strict_1.default.equal(s.dailyCallCap, 10);
        strict_1.default.equal((0, provider_lead_follow_up_1.readSettings)({ dailyCallCap: 999 }).dailyCallCap, 10);
        strict_1.default.equal((0, provider_lead_follow_up_1.readSettings)({ dailyCallCap: 0 }).dailyCallCap, 0);
    });
    (0, node_test_1.it)('backlogFrom can open enrollment before enabledAt', () => {
        const s = (0, provider_lead_follow_up_1.readSettings)({ enabled: true, enabledAt: ENABLED_AT, backlogFrom: '2026-11-30' });
        strict_1.default.equal((0, provider_lead_follow_up_1.eligibleFromMs)(s), Date.parse('2026-11-30'));
    });
});
(0, node_test_1.describe)('isCallWindow', () => {
    (0, node_test_1.it)('Mon-Sat 09-19 Istanbul only', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.isCallWindow)(WED_11), true);
        strict_1.default.equal((0, provider_lead_follow_up_1.isCallWindow)(Date.parse('2026-12-16T16:30:00Z')), false); // 19:30
        strict_1.default.equal((0, provider_lead_follow_up_1.isCallWindow)(Date.parse('2026-12-16T05:30:00Z')), false); // 08:30
        strict_1.default.equal((0, provider_lead_follow_up_1.isCallWindow)(Date.parse('2026-12-20T08:00:00Z')), false); // Sunday
    });
});
(0, node_test_1.describe)('decideLead', () => {
    (0, node_test_1.it)('never calls leads from before enrollment (no backlog blast)', () => {
        const d = (0, provider_lead_follow_up_1.decideLead)(lead({ createdAt: ENABLED_AT - provider_lead_follow_up_1.HOUR_MS }), settings, WED_11);
        strict_1.default.deepEqual(d, { kind: 'end', state: 'skipped', reason: 'before_enrollment' });
    });
    (0, node_test_1.it)('never calls when the feature has no enrollment start', () => {
        const d = (0, provider_lead_follow_up_1.decideLead)(lead(), { ...settings, enabledAtMs: null }, WED_11);
        strict_1.default.equal(d.kind, 'end');
    });
    (0, node_test_1.it)('first call at once, without waiting for the owner', () => {
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(lead({ createdAt: WED_11 - provider_lead_follow_up_1.MINUTE_MS }), settings, WED_11), { kind: 'call', attempt: 1 });
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(lead(), settings, WED_11), { kind: 'call', attempt: 1 });
    });
    (0, node_test_1.it)('waits outside the call window', () => {
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(lead(), settings, Date.parse('2026-12-20T08:00:00Z')), { kind: 'wait' });
    });
    (0, node_test_1.it)('reads the first call result before anything else', () => {
        const l = lead({ followUp: { calls: [{ at: WED_11 - provider_lead_follow_up_1.HOUR_MS, conversationId: 'c1', result: null }] } });
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(l, settings, WED_11), { kind: 'read_result', index: 0 });
        const tooSoon = lead({ followUp: { calls: [{ at: WED_11 - 10 * provider_lead_follow_up_1.MINUTE_MS, conversationId: 'c1', result: null }] } });
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(tooSoon, settings, WED_11), { kind: 'wait' });
    });
    (0, node_test_1.it)('stops once a person was reached', () => {
        const l = lead({ followUp: { calls: [{ at: WED_11 - provider_lead_follow_up_1.HOUR_MS, conversationId: 'c1', result: 'reached' }] } });
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(l, settings, WED_11), { kind: 'end', state: 'reached', reason: 'reached' });
    });
    (0, node_test_1.it)('second call only the next business day, from 10:00', () => {
        const first = { at: WED_11 - 3 * provider_lead_follow_up_1.HOUR_MS, conversationId: 'c1', result: 'not_reached' };
        const l = lead({ createdAt: WED_11 - provider_lead_follow_up_1.DAY_MS, followUp: { calls: [first] } });
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(l, settings, WED_11), { kind: 'wait' }); // 3 h later
        const nextDay0930 = Date.parse('2026-12-17T06:30:00Z');
        const l2 = lead({ createdAt: WED_11 - provider_lead_follow_up_1.DAY_MS, followUp: { calls: [{ ...first, at: WED_11 - 4 * provider_lead_follow_up_1.HOUR_MS }] } });
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(l2, settings, nextDay0930), { kind: 'wait' });
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(l2, settings, nextDay0930 + provider_lead_follow_up_1.HOUR_MS), { kind: 'call', attempt: 2 });
    });
    (0, node_test_1.it)('at most two calls, then a human takes over', () => {
        const calls = [
            { at: WED_11 - 2 * provider_lead_follow_up_1.DAY_MS, conversationId: 'c1', result: 'not_reached' },
            { at: WED_11 - provider_lead_follow_up_1.DAY_MS, conversationId: 'c2', result: 'not_reached' },
        ];
        const d = (0, provider_lead_follow_up_1.decideLead)(lead({ createdAt: WED_11 - 3 * provider_lead_follow_up_1.DAY_MS, followUp: { calls } }), settings, WED_11);
        strict_1.default.deepEqual(d, { kind: 'end', state: 'unreached', reason: 'max_calls' });
    });
    (0, node_test_1.it)('never calls blind when results cannot be read', () => {
        const calls = [{ at: WED_11 - provider_lead_follow_up_1.DAY_MS, conversationId: 'c1', result: 'unreadable' }];
        const d = (0, provider_lead_follow_up_1.decideLead)(lead({ createdAt: WED_11 - 2 * provider_lead_follow_up_1.DAY_MS, followUp: { calls } }), settings, WED_11);
        strict_1.default.deepEqual(d, { kind: 'end', state: 'unreached', reason: 'unreadable' });
    });
    (0, node_test_1.it)('a call that was never placed counts as not reached', () => {
        const l = lead({ followUp: { calls: [{ at: WED_11 - provider_lead_follow_up_1.HOUR_MS, conversationId: null, result: null }] } });
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(l, settings, WED_11), { kind: 'wait' }); // gap to call 2
        strict_1.default.equal((0, provider_lead_follow_up_1.callsOf)(l).length, 1);
    });
    (0, node_test_1.it)('respects an in-flight claim and opt-out', () => {
        strict_1.default.deepEqual((0, provider_lead_follow_up_1.decideLead)(lead({ followUp: { claimAt: WED_11 - provider_lead_follow_up_1.MINUTE_MS } }), settings, WED_11), {
            kind: 'wait',
        });
        strict_1.default.equal((0, provider_lead_follow_up_1.decideLead)(lead({ followUp: { optOut: true } }), settings, WED_11).kind, 'end');
    });
    (0, node_test_1.it)('skips leads that are not new', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.decideLead)(lead({ status: 'registered' }), settings, WED_11).kind, 'end');
    });
});
const completeDocs = {
    identity_document: { status: 'uploaded' },
    residence_address_document: { status: 'uploaded' },
    criminal_record_document: { status: 'uploaded' },
};
(0, node_test_1.describe)('needsApprovalTask', () => {
    const ready = {
        userType: 'provider',
        providerStatus: 'pending_review',
        serviceCategories: ['Elektrik'],
        verificationDocuments: completeDocs,
        updatedAt: WED_11 - 13 * provider_lead_follow_up_1.HOUR_MS,
    };
    (0, node_test_1.it)('documents complete and waiting 12 h -> task', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.needsApprovalTask)(ready, WED_11), true);
    });
    (0, node_test_1.it)('not while documents are missing or rejected (nurture handles those)', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.needsApprovalTask)({ ...ready, verificationDocuments: {} }, WED_11), false);
        const rejected = { ...completeDocs, criminal_record_document: { status: 'rejected' } };
        strict_1.default.equal((0, provider_lead_follow_up_1.needsApprovalTask)({ ...ready, verificationDocuments: rejected }, WED_11), false);
    });
    (0, node_test_1.it)('not too early, not test data, not already approved', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.needsApprovalTask)({ ...ready, updatedAt: WED_11 - provider_lead_follow_up_1.HOUR_MS }, WED_11), false);
        strict_1.default.equal((0, provider_lead_follow_up_1.needsApprovalTask)({ ...ready, isTestData: true }, WED_11), false);
        strict_1.default.equal((0, provider_lead_follow_up_1.needsApprovalTask)({ ...ready, isProviderApproved: true }, WED_11), false);
    });
});
(0, node_test_1.describe)('needsProductTask', () => {
    const usta = { userType: 'provider', providerStatus: 'approved', serviceCategories: ['Kombi ve Klima'] };
    (0, node_test_1.it)('approved product usta with no listing, 3 days after launch', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.needsProductTask)(usta, 0, provider_lead_follow_up_1.PRODUCT_MARKETPLACE_LAUNCH_MS + 3 * provider_lead_follow_up_1.DAY_MS), true);
        strict_1.default.equal((0, provider_lead_follow_up_1.needsProductTask)(usta, 0, provider_lead_follow_up_1.PRODUCT_MARKETPLACE_LAUNCH_MS + provider_lead_follow_up_1.DAY_MS), false);
        strict_1.default.equal((0, provider_lead_follow_up_1.needsProductTask)(usta, 1, WED_11), false);
    });
    (0, node_test_1.it)('waits 3 days after a later approval', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.needsProductTask)({ ...usta, approvedAt: WED_11 - provider_lead_follow_up_1.DAY_MS }, 0, WED_11), false);
    });
    (0, node_test_1.it)('only product categories', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.isProductCategoryUsta)({ serviceCategories: ['Temizlik'] }), false);
        strict_1.default.equal((0, provider_lead_follow_up_1.isProductCategoryUsta)({ primaryCategory: 'Su Arıtma' }), true);
        strict_1.default.equal((0, provider_lead_follow_up_1.needsProductTask)({ ...usta, serviceCategories: ['Temizlik'] }, 0, WED_11), false);
    });
});
(0, node_test_1.describe)('taskId', () => {
    (0, node_test_1.it)('is stable per usta and kind, and hides the uid', () => {
        strict_1.default.equal((0, provider_lead_follow_up_1.taskId)('approval', 'u1'), (0, provider_lead_follow_up_1.taskId)('approval', 'u1'));
        strict_1.default.notEqual((0, provider_lead_follow_up_1.taskId)('approval', 'u1'), (0, provider_lead_follow_up_1.taskId)('product', 'u1'));
        strict_1.default.ok(!(0, provider_lead_follow_up_1.taskId)('approval', 'secret-uid').includes('secret-uid'));
    });
});
(0, node_test_1.describe)('buildDigest', () => {
    (0, node_test_1.it)('lists manual calls and ready approvals first', () => {
        const d = (0, provider_lead_follow_up_1.buildDigest)({
            dayKey: '2026-12-16',
            newLeads24h: 3,
            waitingLeads: [{ name: 'A', phone: '+905551112233', state: 'henüz aranmadı' }],
            unreachedLeads: [{ name: 'B', phone: '+905554445566' }],
            pendingApproval: [
                { name: 'C', ready: true },
                { name: 'D', ready: false },
                { name: 'F', ready: false, remindersEnded: true },
            ],
            approvedNoProduct: ['E'],
        });
        strict_1.default.match(d.subject, /1 elle arama, 1 onay bekliyor/);
        strict_1.default.ok(d.body.indexOf('ELLE ARAYIN') < d.body.indexOf('BELGESİ TAMAM'));
        strict_1.default.match(d.body, /wa\.me\/905554445566/);
        strict_1.default.match(d.pushBody, /1 ustaya ürün yardımı/);
        // Nothing automatic reaches F any more, so F is not listed as being reminded.
        strict_1.default.match(d.body, /OTOMATİK HATIRLATMA BİTTİ \(elle ulaşın\):\n- F\n/);
        strict_1.default.match(d.body, /SMS ve Elif hatırlatıyor\):\n- D\n/);
    });
});
(0, node_test_1.describe)('providerLeadFollowUpInstructions', () => {
    (0, node_test_1.it)('sends the applicant to the sign-up link, not to the old phone-code sign-up', () => {
        const sent = (0, voice_outbound_satisfaction_call_1.providerLeadFollowUpInstructions)(true);
        strict_1.default.match(sent, /bir SMS gönderdiğimizi söyle/);
        strict_1.default.match(sent, /linke tıklayıp e-posta adresini yazması ve şifresini oluşturması/);
        strict_1.default.match(sent, /bölgesindeki işleri görebileceğini/);
        strict_1.default.doesNotMatch(sent, /şifre ve e-posta gerekmez|Play Store/);
    });
    (0, node_test_1.it)('never claims an SMS was sent when it was not', () => {
        const notSent = (0, voice_outbound_satisfaction_call_1.providerLeadFollowUpInstructions)(false);
        strict_1.default.match(notSent, /SMS ile bir bağlantı göndereceğimizi söyle/);
        strict_1.default.doesNotMatch(notSent, /gönderdiğimizi|Play Store/);
    });
    (0, node_test_1.it)('makes no job or earning promise and has the opt-out line', () => {
        const text = (0, voice_outbound_satisfaction_call_1.providerLeadFollowUpInstructions)(true);
        strict_1.default.match(text, /yapay zekâ olduğunu tekrar anlatma/);
        strict_1.default.match(text, /sözü verme/);
        strict_1.default.match(text, /bir daha aranmayacağını/);
        strict_1.default.match(text, /Ustadan üyelik ya da başvuru ücreti alınmadığını söyleyebilirsin\./);
        strict_1.default.doesNotMatch(text, /komisyon/i);
    });
    (0, node_test_1.it)('asks every applicant whether they sell products, then explains how to list them', () => {
        for (const smsSent of [true, false]) {
            const text = (0, voice_outbound_satisfaction_call_1.providerLeadFollowUpInstructions)(smsSent);
            strict_1.default.match(text, /gibi ürün satıp satmadığını sor\./);
            strict_1.default.match(text, /Satıyorsa, onaydan sonra uygulamadaki Ürünlerim bölümünden ürünlerini montaj fiyatıyla ekleyebileceğini/);
            strict_1.default.doesNotMatch(text, /ürün satıyorsa,/);
        }
    });
    (0, node_test_1.it)('explains what the documents are for, word for word, with no promise about who sees them', () => {
        const text = (0, voice_outbound_satisfaction_call_1.providerLeadFollowUpInstructions)(true);
        strict_1.default.ok(text.includes('Belge güvenliğini şu cümleyle aynen anlat: "Belgeleriniz sadece kimlik ve güvenlik doğrulaması için kullanılır. İsterseniz önce uygulamada bölgenizdeki işlere bakın, teklif vermek istediğinizde belgelerinizi yükleyin."'));
        strict_1.default.doesNotMatch(text, /doğrulama ekibince|gösterilmez/);
    });
});
