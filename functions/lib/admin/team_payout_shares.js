"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markTeamPayoutSharePaid = exports.setTeamPayoutShares = exports.listTeamPayoutOverview = void 0;
exports.evaluateTeamPayoutShares = evaluateTeamPayoutShares;
/**
 * Cleanza Ekibi hakediş dağılımı (2026-10-04, operatör talebi: ekip lideri
 * hesabına yatan para, ekip üyelerine özelden dağıtılacak).
 *
 * Bu dosya PARA HAREKET ETTİRMEZ. iyzico ödemesi ekip lideri hesabının alt
 * üye iş yerine (sub-merchant) yatar; bu kayıt yalnızca o tutarın üyeler
 * arasında nasıl paylaşılacağını ve özelden yapılan havalenin yapılıp
 * yapılmadığını muhasebe için tutar. Lider payı = ödenebilir tutar - üye
 * payları toplamı (ayrıca kaydedilmez).
 *
 * `teamPayoutShares/{jobId}` firestore.rules'ta hiçbir kurala bağlı değildir
 * (istemci okuyamaz/yazamaz); tüm erişim bu callable'lar üzerinden.
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
const PAID_PAYMENT_STATES = new Set(['paid_held', 'provider_release_approved', 'released', 'provider_paid']);
/** Pure validation of a share split so it can be tested without Firestore. */
function evaluateTeamPayoutShares(input) {
    const fail = (message) => ({ ok: false, message });
    if (!Number.isInteger(input.providerAmountMinor) || input.providerAmountMinor <= 0) {
        return fail('Dağıtılacak tutar bulunamadı.');
    }
    if (!Array.isArray(input.shares))
        return fail('Pay listesi geçersiz.');
    const seen = new Set();
    const shares = [];
    let total = 0;
    for (const raw of input.shares) {
        const memberId = String(raw?.memberId ?? '').trim();
        const amountMinor = Number(raw?.amountMinor);
        if (!memberId)
            return fail('Her pay için bir ekip üyesi seçin.');
        if (memberId === input.leaderId)
            return fail('Lider payı ayrıca girilmez; kalan tutar liderde kalır.');
        if (!input.teamMemberIds.has(memberId))
            return fail('Seçilen kişi Cleanza Ekibi üyesi değil.');
        if (seen.has(memberId))
            return fail('Aynı üye iki kez eklenemez.');
        if (!Number.isInteger(amountMinor) || amountMinor <= 0)
            return fail('Pay tutarı sıfırdan büyük olmalı.');
        seen.add(memberId);
        total += amountMinor;
        shares.push({ memberId, amountMinor });
    }
    if (total > input.providerAmountMinor)
        return fail('Payların toplamı ödenebilir tutarı aşıyor.');
    return { ok: true, shares, leaderRemainderMinor: input.providerAmountMinor - total };
}
async function assertPayoutStaff(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'vouchers.manage');
    return ctx;
}
async function paidPaymentForJob(jobId) {
    const snap = await db().collection('payments').where('jobId', '==', jobId).limit(10).get();
    for (const doc of snap.docs) {
        const data = doc.data();
        if (PAID_PAYMENT_STATES.has(String(data.state ?? ''))) {
            return { providerAmountMinor: Number(data.providerAmountMinor ?? 0), paymentId: doc.id };
        }
    }
    return null;
}
async function teamMemberNames() {
    const snap = await db().collection('users').where('isCleanzaInternalTeam', '==', true).limit(100).get();
    const names = new Map();
    for (const doc of snap.docs) {
        const d = doc.data();
        const name = String(d.legalName ?? d.fullName ?? d.displayName ?? '').trim() ||
            `${String(d.firstName ?? '')} ${String(d.lastName ?? '')}`.trim() || doc.id;
        names.set(doc.id, name);
    }
    return names;
}
/** Paid Cleanza Ekibi jobs with their share split (if any) and the team roster. */
exports.listTeamPayoutOverview = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true }, async (request) => {
    await assertPayoutStaff(request);
    const names = await teamMemberNames();
    const jobsSnap = await db().collection('jobs').where('dispatchedToInternalTeam', '==', true).limit(100).get();
    const paidJobs = jobsSnap.docs.filter((d) => d.data().isPaid === true || d.data().paymentStatus === 'odemeAlindi');
    const rows = await Promise.all(paidJobs.map(async (doc) => {
        const job = doc.data();
        const [payment, sharesSnap] = await Promise.all([
            paidPaymentForJob(doc.id),
            db().collection('teamPayoutShares').doc(doc.id).get(),
        ]);
        const leaderId = String(job.providerId ?? job.acceptedProviderId ?? '');
        const stored = sharesSnap.data()?.shares ?? [];
        return {
            jobId: doc.id,
            title: String(job.title ?? ''),
            status: String(job.status ?? ''),
            leaderId,
            leaderName: names.get(leaderId) ?? leaderId,
            providerAmountMinor: payment?.providerAmountMinor ?? 0,
            shares: stored.map((s) => ({
                memberId: String(s.memberId ?? ''),
                memberName: names.get(String(s.memberId ?? '')) ?? String(s.memberId ?? ''),
                amountMinor: Number(s.amountMinor ?? 0),
                paid: s.paid === true,
                note: String(s.note ?? ''),
            })),
            isTestData: job.isTestData === true,
        };
    }));
    return {
        jobs: rows.filter((r) => r.providerAmountMinor > 0),
        members: [...names.entries()].map(([id, name]) => ({ id, name })),
    };
});
/** Sets the member shares of one paid team job. Locked once any share is marked paid. */
exports.setTeamPayoutShares = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true }, async (request) => {
    const ctx = await assertPayoutStaff(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    const job = jobSnap.data();
    if (!jobSnap.exists || job?.dispatchedToInternalTeam !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş Cleanza Ekibi işi değil.');
    }
    const payment = await paidPaymentForJob(jobId);
    if (!payment)
        throw new https_1.HttpsError('failed-precondition', 'Bu işin ödemesi henüz alınmadı.');
    const ref = db().collection('teamPayoutShares').doc(jobId);
    const existing = await ref.get();
    const existingShares = existing.data()?.shares ?? [];
    if (existingShares.some((s) => s.paid === true)) {
        throw new https_1.HttpsError('failed-precondition', 'Ödemesi yapılmış pay olduğu için dağılım değiştirilemez.');
    }
    const names = await teamMemberNames();
    const leaderId = String(job?.providerId ?? job?.acceptedProviderId ?? '');
    const decision = evaluateTeamPayoutShares({
        providerAmountMinor: payment.providerAmountMinor,
        leaderId,
        teamMemberIds: new Set(names.keys()),
        shares: request.data?.shares,
    });
    if (!decision.ok)
        throw new https_1.HttpsError('invalid-argument', decision.message);
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await ref.set({
        jobId,
        leaderId,
        paymentId: payment.paymentId,
        providerAmountMinor: payment.providerAmountMinor,
        leaderRemainderMinor: decision.leaderRemainderMinor,
        shares: decision.shares.map((s) => ({ memberId: s.memberId, amountMinor: s.amountMinor, paid: false, note: '' })),
        updatedBy: ctx.uid,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: existing.exists ? existing.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
        isTestData: job?.isTestData === true,
    });
    await (0, staff_permissions_1.writeStaffAudit)({ eventType: 'team_payout_shares_set', actorUid: ctx.uid, jobId, shareCount: decision.shares.length });
    return { ok: true, leaderRemainderMinor: decision.leaderRemainderMinor };
});
/** Marks one member's private bank transfer as made (or undoes it). */
exports.markTeamPayoutSharePaid = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true }, async (request) => {
    const ctx = await assertPayoutStaff(request);
    const jobId = String(request.data?.jobId ?? '').trim();
    const memberId = String(request.data?.memberId ?? '').trim();
    const paid = request.data?.paid !== false;
    const note = String(request.data?.note ?? '').trim().slice(0, 200);
    if (!jobId || !memberId)
        throw new https_1.HttpsError('invalid-argument', 'jobId ve memberId gerekli.');
    const ref = db().collection('teamPayoutShares').doc(jobId);
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Bu iş için pay dağılımı yok.');
        const shares = snap.data()?.shares ?? [];
        if (!shares.some((s) => s.memberId === memberId))
            throw new https_1.HttpsError('not-found', 'Üye payı bulunamadı.');
        tx.update(ref, {
            shares: shares.map((s) => s.memberId === memberId
                ? { ...s, paid, note, paidAt: paid ? new Date().toISOString() : null, paidBy: paid ? ctx.uid : null }
                : s),
            updatedBy: ctx.uid,
            updatedAt: FieldValue.serverTimestamp(),
        });
    });
    await (0, staff_permissions_1.writeStaffAudit)({ eventType: 'team_payout_share_paid_changed', actorUid: ctx.uid, jobId, memberId, paid });
    return { ok: true };
});
