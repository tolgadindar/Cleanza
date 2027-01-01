import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDigest,
  callsOf,
  DAY_MS,
  decideLead,
  eligibleFromMs,
  FollowUpSettings,
  HOUR_MS,
  isCallWindow,
  isProductCategoryUsta,
  MINUTE_MS,
  needsApprovalTask,
  needsProductTask,
  PRODUCT_MARKETPLACE_LAUNCH_MS,
  readSettings,
  taskId,
} from './provider_lead_follow_up';
import { providerLeadFollowUpInstructions } from '../support/voice_outbound_satisfaction_call';

// Wednesday 2026-12-16 11:00 Istanbul (08:00 UTC).
const WED_11 = Date.parse('2026-12-16T08:00:00Z');
const ENABLED_AT = WED_11 - 10 * DAY_MS;

const settings: FollowUpSettings = {
  enabled: true,
  enabledAtMs: ENABLED_AT,
  backlogFromMs: null,
  dailyCallCap: 10,
  instantDailyCallCap: 20,
  taskAssigneeStaffId: '',
};

function lead(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { status: 'new', phone: '+905551112233', createdAt: WED_11 - 3 * HOUR_MS, ...overrides };
}

describe('readSettings', () => {
  it('is off by default and bounds the daily cap', () => {
    const s = readSettings(undefined);
    assert.equal(s.enabled, false);
    assert.equal(s.dailyCallCap, 10);
    assert.equal(readSettings({ dailyCallCap: 999 }).dailyCallCap, 10);
    assert.equal(readSettings({ dailyCallCap: 0 }).dailyCallCap, 0);
  });

  it('backlogFrom can open enrollment before enabledAt', () => {
    const s = readSettings({ enabled: true, enabledAt: ENABLED_AT, backlogFrom: '2026-11-30' });
    assert.equal(eligibleFromMs(s), Date.parse('2026-11-30'));
  });
});

describe('isCallWindow', () => {
  it('Mon-Sat 09-19 Istanbul only', () => {
    assert.equal(isCallWindow(WED_11), true);
    assert.equal(isCallWindow(Date.parse('2026-12-16T16:30:00Z')), false); // 19:30
    assert.equal(isCallWindow(Date.parse('2026-12-16T05:30:00Z')), false); // 08:30
    assert.equal(isCallWindow(Date.parse('2026-12-20T08:00:00Z')), false); // Sunday
  });
});

describe('decideLead', () => {
  it('never calls leads from before enrollment (no backlog blast)', () => {
    const d = decideLead(lead({ createdAt: ENABLED_AT - HOUR_MS }), settings, WED_11);
    assert.deepEqual(d, { kind: 'end', state: 'skipped', reason: 'before_enrollment' });
  });

  it('never calls when the feature has no enrollment start', () => {
    const d = decideLead(lead(), { ...settings, enabledAtMs: null }, WED_11);
    assert.equal(d.kind, 'end');
  });

  it('first call at once, without waiting for the owner', () => {
    assert.deepEqual(decideLead(lead({ createdAt: WED_11 - MINUTE_MS }), settings, WED_11), { kind: 'call', attempt: 1 });
    assert.deepEqual(decideLead(lead(), settings, WED_11), { kind: 'call', attempt: 1 });
  });

  it('waits outside the call window', () => {
    assert.deepEqual(decideLead(lead(), settings, Date.parse('2026-12-20T08:00:00Z')), { kind: 'wait' });
  });

  it('reads the first call result before anything else', () => {
    const l = lead({ followUp: { calls: [{ at: WED_11 - HOUR_MS, conversationId: 'c1', result: null }] } });
    assert.deepEqual(decideLead(l, settings, WED_11), { kind: 'read_result', index: 0 });
    const tooSoon = lead({ followUp: { calls: [{ at: WED_11 - 10 * MINUTE_MS, conversationId: 'c1', result: null }] } });
    assert.deepEqual(decideLead(tooSoon, settings, WED_11), { kind: 'wait' });
  });

  it('stops once a person was reached', () => {
    const l = lead({ followUp: { calls: [{ at: WED_11 - HOUR_MS, conversationId: 'c1', result: 'reached' }] } });
    assert.deepEqual(decideLead(l, settings, WED_11), { kind: 'end', state: 'reached', reason: 'reached' });
  });

  it('second call only the next business day, from 10:00', () => {
    const first = { at: WED_11 - 3 * HOUR_MS, conversationId: 'c1', result: 'not_reached' };
    const l = lead({ createdAt: WED_11 - DAY_MS, followUp: { calls: [first] } });
    assert.deepEqual(decideLead(l, settings, WED_11), { kind: 'wait' }); // 3 h later
    const nextDay0930 = Date.parse('2026-12-17T06:30:00Z');
    const l2 = lead({ createdAt: WED_11 - DAY_MS, followUp: { calls: [{ ...first, at: WED_11 - 4 * HOUR_MS }] } });
    assert.deepEqual(decideLead(l2, settings, nextDay0930), { kind: 'wait' });
    assert.deepEqual(decideLead(l2, settings, nextDay0930 + HOUR_MS), { kind: 'call', attempt: 2 });
  });

  it('at most two calls, then a human takes over', () => {
    const calls = [
      { at: WED_11 - 2 * DAY_MS, conversationId: 'c1', result: 'not_reached' },
      { at: WED_11 - DAY_MS, conversationId: 'c2', result: 'not_reached' },
    ];
    const d = decideLead(lead({ createdAt: WED_11 - 3 * DAY_MS, followUp: { calls } }), settings, WED_11);
    assert.deepEqual(d, { kind: 'end', state: 'unreached', reason: 'max_calls' });
  });

  it('never calls blind when results cannot be read', () => {
    const calls = [{ at: WED_11 - DAY_MS, conversationId: 'c1', result: 'unreadable' }];
    const d = decideLead(lead({ createdAt: WED_11 - 2 * DAY_MS, followUp: { calls } }), settings, WED_11);
    assert.deepEqual(d, { kind: 'end', state: 'unreached', reason: 'unreadable' });
  });

  it('a call that was never placed counts as not reached', () => {
    const l = lead({ followUp: { calls: [{ at: WED_11 - HOUR_MS, conversationId: null, result: null }] } });
    assert.deepEqual(decideLead(l, settings, WED_11), { kind: 'wait' }); // gap to call 2
    assert.equal(callsOf(l).length, 1);
  });

  it('respects an in-flight claim and opt-out', () => {
    assert.deepEqual(decideLead(lead({ followUp: { claimAt: WED_11 - MINUTE_MS } }), settings, WED_11), {
      kind: 'wait',
    });
    assert.equal(decideLead(lead({ followUp: { optOut: true } }), settings, WED_11).kind, 'end');
  });

  it('skips leads that are not new', () => {
    assert.equal(decideLead(lead({ status: 'registered' }), settings, WED_11).kind, 'end');
  });
});

const completeDocs = {
  identity_document: { status: 'uploaded' },
  residence_address_document: { status: 'uploaded' },
  criminal_record_document: { status: 'uploaded' },
};

describe('needsApprovalTask', () => {
  const ready = {
    userType: 'provider',
    providerStatus: 'pending_review',
    serviceCategories: ['Elektrik'],
    verificationDocuments: completeDocs,
    updatedAt: WED_11 - 13 * HOUR_MS,
  };

  it('documents complete and waiting 12 h -> task', () => {
    assert.equal(needsApprovalTask(ready, WED_11), true);
  });

  it('not while documents are missing or rejected (nurture handles those)', () => {
    assert.equal(needsApprovalTask({ ...ready, verificationDocuments: {} }, WED_11), false);
    const rejected = { ...completeDocs, criminal_record_document: { status: 'rejected' } };
    assert.equal(needsApprovalTask({ ...ready, verificationDocuments: rejected }, WED_11), false);
  });

  it('not too early, not test data, not already approved', () => {
    assert.equal(needsApprovalTask({ ...ready, updatedAt: WED_11 - HOUR_MS }, WED_11), false);
    assert.equal(needsApprovalTask({ ...ready, isTestData: true }, WED_11), false);
    assert.equal(needsApprovalTask({ ...ready, isProviderApproved: true }, WED_11), false);
  });
});

describe('needsProductTask', () => {
  const usta = { userType: 'provider', providerStatus: 'approved', serviceCategories: ['Kombi ve Klima'] };

  it('approved product usta with no listing, 3 days after launch', () => {
    assert.equal(needsProductTask(usta, 0, PRODUCT_MARKETPLACE_LAUNCH_MS + 3 * DAY_MS), true);
    assert.equal(needsProductTask(usta, 0, PRODUCT_MARKETPLACE_LAUNCH_MS + DAY_MS), false);
    assert.equal(needsProductTask(usta, 1, WED_11), false);
  });

  it('waits 3 days after a later approval', () => {
    assert.equal(needsProductTask({ ...usta, approvedAt: WED_11 - DAY_MS }, 0, WED_11), false);
  });

  it('only product categories', () => {
    assert.equal(isProductCategoryUsta({ serviceCategories: ['Temizlik'] }), false);
    assert.equal(isProductCategoryUsta({ primaryCategory: 'Su Arıtma' }), true);
    assert.equal(needsProductTask({ ...usta, serviceCategories: ['Temizlik'] }, 0, WED_11), false);
  });
});

describe('taskId', () => {
  it('is stable per usta and kind, and hides the uid', () => {
    assert.equal(taskId('approval', 'u1'), taskId('approval', 'u1'));
    assert.notEqual(taskId('approval', 'u1'), taskId('product', 'u1'));
    assert.ok(!taskId('approval', 'secret-uid').includes('secret-uid'));
  });
});

describe('buildDigest', () => {
  it('lists manual calls and ready approvals first', () => {
    const d = buildDigest({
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
    assert.match(d.subject, /1 elle arama, 1 onay bekliyor/);
    assert.ok(d.body.indexOf('ELLE ARAYIN') < d.body.indexOf('BELGESİ TAMAM'));
    assert.match(d.body, /wa\.me\/905554445566/);
    assert.match(d.pushBody, /1 ustaya ürün yardımı/);
    // Nothing automatic reaches F any more, so F is not listed as being reminded.
    assert.match(d.body, /OTOMATİK HATIRLATMA BİTTİ \(elle ulaşın\):\n- F\n/);
    assert.match(d.body, /SMS ve Elif hatırlatıyor\):\n- D\n/);
  });
});

describe('providerLeadFollowUpInstructions', () => {
  it('sends the applicant to the sign-up link, not to the old phone-code sign-up', () => {
    const sent = providerLeadFollowUpInstructions(true);
    assert.match(sent, /bir SMS gönderdiğimizi söyle/);
    assert.match(sent, /linke tıklayıp e-posta adresini yazması ve şifresini oluşturması/);
    assert.match(sent, /bölgesindeki işleri görebileceğini/);
    assert.doesNotMatch(sent, /şifre ve e-posta gerekmez|Play Store/);
  });

  it('never claims an SMS was sent when it was not', () => {
    const notSent = providerLeadFollowUpInstructions(false);
    assert.match(notSent, /SMS ile bir bağlantı göndereceğimizi söyle/);
    assert.doesNotMatch(notSent, /gönderdiğimizi|Play Store/);
  });

  it('makes no job or earning promise and has the opt-out line', () => {
    const text = providerLeadFollowUpInstructions(true);
    assert.match(text, /yapay zekâ olduğunu tekrar anlatma/);
    assert.match(text, /sözü verme/);
    assert.match(text, /bir daha aranmayacağını/);
    assert.match(text, /Ustadan üyelik ya da başvuru ücreti alınmadığını söyleyebilirsin\./);
    assert.doesNotMatch(text, /komisyon/i);
  });

  it('asks every applicant whether they sell products, then explains how to list them', () => {
    for (const smsSent of [true, false]) {
      const text = providerLeadFollowUpInstructions(smsSent);
      assert.match(text, /gibi ürün satıp satmadığını sor\./);
      assert.match(text, /Satıyorsa, onaydan sonra uygulamadaki Ürünlerim bölümünden ürünlerini montaj fiyatıyla ekleyebileceğini/);
      assert.doesNotMatch(text, /ürün satıyorsa,/);
    }
  });

  it('explains what the documents are for, word for word, with no promise about who sees them', () => {
    const text = providerLeadFollowUpInstructions(true);
    assert.ok(
      text.includes(
        'Belge güvenliğini şu cümleyle aynen anlat: "Belgeleriniz sadece kimlik ve güvenlik doğrulaması için kullanılır. İsterseniz önce uygulamada bölgenizdeki işlere bakın, teklif vermek istediğinizde belgelerinizi yükleyin."',
      ),
    );
    assert.doesNotMatch(text, /doğrulama ekibince|gösterilmez/);
  });
});
