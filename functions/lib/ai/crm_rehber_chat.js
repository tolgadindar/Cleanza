"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendCrmRehberMessage = void 0;
exports.parseSuggestions = parseSuggestions;
exports.sendCrmRehberMessageHandler = sendCrmRehberMessageHandler;
/**
 * CRM Rehber — staff/admin-facing real-LLM chat. Unlike the customer and
 * provider Rehber, every turn is grounded with a fresh, permission-scoped
 * snapshot of open operational items (disputes, SLA-risk jobs, pending
 * provider approvals) so the assistant can point at concrete work instead of
 * only reciting policy. It never executes or decides anything itself — see
 * PROHIBITED_AI_ACTIONS in ai_core.ts, restated in the system prompt below.
 * Shares Claude plumbing via llm_chat_shared.ts.
 */
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const app_check_policy_1 = require("../security/app_check_policy");
const ai_core_1 = require("./ai_core");
const platform_message_system_1 = require("../messaging/platform_message_system");
const staff_permissions_1 = require("../admin/staff_permissions");
const crm_workspace_1 = require("../admin/crm_workspace");
const llm_chat_shared_1 = require("./llm_chat_shared");
const db = () => (0, admin_sdk_1.adminFirestore)();
const CONVERSATION_COLLECTION = 'crmRehberConversations';
const OPEN_DISPUTE_STATUSES = new Set(['resolved', 'closed']);
const FALLBACK_REPLY_TR = 'Şu anda sana bağlanamıyorum, birazdan tekrar dener misin? Acilse doğrudan ilgili vakayı CRM üzerinden işleme al.';
async function buildOperationalSnapshot(ctx) {
    const snapshot = {
        disputes: [],
        slaRiskJobs: [],
        pendingProviderApprovals: [],
        openCasesByType: [],
        omittedSections: [],
    };
    if ((0, staff_permissions_1.staffHasPermission)(ctx, 'disputes.read')) {
        const disputesSnap = await db()
            .collection('dispute_cases')
            .orderBy('updatedAt', 'desc')
            .limit(30)
            .get();
        snapshot.disputes = disputesSnap.docs
            .map((d) => d.data())
            .filter((d) => !OPEN_DISPUTE_STATUSES.has(String(d.status ?? '')))
            .slice(0, 5)
            .map((d) => ({
            id: String(d.disputeId ?? ''),
            issueType: String(d.issueType ?? 'belirsiz'),
            status: String(d.status ?? 'opened'),
            priority: String(d.priority ?? 'normal'),
        }));
    }
    else {
        snapshot.omittedSections.push('disputes');
    }
    if ((0, staff_permissions_1.staffHasPermission)(ctx, 'jobs.read')) {
        const slaSnap = await db()
            .collection('jobs')
            .where('slaBreached', '==', true)
            .limit(5)
            .get();
        snapshot.slaRiskJobs = slaSnap.docs.map((d) => ({
            id: d.id,
            organizationId: d.data().organizationId ?? null,
        }));
    }
    else {
        snapshot.omittedSections.push('slaRiskJobs');
    }
    if ((0, staff_permissions_1.staffHasPermission)(ctx, 'providers.approve')) {
        const approvalsSnap = await db()
            .collection('providerCapabilities')
            .where('status', '==', 'pending')
            .limit(5)
            .get();
        snapshot.pendingProviderApprovals = approvalsSnap.docs.map((d) => ({
            id: d.id,
            providerId: String(d.data().providerId ?? ''),
            categoryId: String(d.data().categoryId ?? ''),
        }));
    }
    else {
        snapshot.omittedSections.push('pendingProviderApprovals');
    }
    // Owner request 2026-10-19: "yük olabilecek her şeyi görsün" — the
    // Copilot only ever saw 3 narrow categories (disputes/SLA/approvals),
    // never the actual Destek Kayıtları backlog (usta başvuruları, müşteri
    // destek, memnuniyet/onboarding aramaları, özel AI aramaları, kurumsal).
    // Same in-memory status filter as crm_workspace.ts's own queries — an
    // exact-match Firestore filter on `status` would need a composite index
    // alongside `environment`, and the doc count here is bounded (`limit`).
    if ((0, staff_permissions_1.staffHasPermission)(ctx, 'cases.read')) {
        const casesSnap = await db()
            .collection('crm_cases')
            .where('environment', '==', 'live')
            .limit(300)
            .get();
        const byType = new Map();
        for (const doc of casesSnap.docs) {
            const d = doc.data();
            const status = String(d.status ?? '');
            if (status === 'resolved' || status === 'closed')
                continue;
            const type = String(d.caseType ?? 'diğer');
            byType.set(type, (byType.get(type) ?? 0) + 1);
        }
        snapshot.openCasesByType = Array.from(byType.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([type, count]) => ({ type, count }));
    }
    else {
        snapshot.omittedSections.push('openCasesByType');
    }
    return snapshot;
}
function formatSnapshotForPrompt(snapshot) {
    const lines = [];
    if (!snapshot.omittedSections.includes('disputes')) {
        lines.push(snapshot.disputes.length
            ? `Açık anlaşmazlıklar (${snapshot.disputes.length}, en yeniden eskiye): ` +
                snapshot.disputes
                    .map((d) => `#${d.id.slice(0, 8)} [${d.issueType}, durum:${d.status}, öncelik:${d.priority}]`)
                    .join('; ')
            : 'Açık anlaşmazlık yok.');
    }
    if (!snapshot.omittedSections.includes('slaRiskJobs')) {
        lines.push(snapshot.slaRiskJobs.length
            ? `SLA ihlali olan kurumsal işler (${snapshot.slaRiskJobs.length}): ` +
                snapshot.slaRiskJobs.map((j) => `#${j.id.slice(0, 8)}`).join('; ')
            : 'SLA ihlali olan iş yok.');
    }
    if (!snapshot.omittedSections.includes('pendingProviderApprovals')) {
        lines.push(snapshot.pendingProviderApprovals.length
            ? `Bekleyen usta belge/yetkinlik onayları (${snapshot.pendingProviderApprovals.length}): ` +
                snapshot.pendingProviderApprovals
                    .map((p) => `#${p.id.slice(0, 8)} [${p.categoryId}]`)
                    .join('; ')
            : 'Bekleyen usta belge onayı yok.');
    }
    if (!snapshot.omittedSections.includes('openCasesByType')) {
        lines.push(snapshot.openCasesByType.length
            ? `Açık destek kayıtları, türe göre (Destek Kayıtları ekranındaki tüm sekmeler, çözülen/kapanan hariç): ` +
                snapshot.openCasesByType.map((c) => `${c.type}: ${c.count}`).join('; ')
            : 'Açık destek kaydı yok.');
    }
    if (snapshot.omittedSections.length) {
        lines.push(`(Not: şu bölümler personelin yetkisi olmadığı için gösterilmedi: ${snapshot.omittedSections.join(', ')}.)`);
    }
    return lines.join('\n');
}
const SUGGESTION_LINE = /^ÖNERİ:\s*(\w+)\s*\|(.+)$/;
function parseSuggestions(replyText) {
    const keepLines = [];
    const suggestions = [];
    for (const rawLine of replyText.split('\n')) {
        const match = SUGGESTION_LINE.exec(rawLine.trim());
        if (!match) {
            keepLines.push(rawLine);
            continue;
        }
        const kind = match[1];
        const fields = {};
        for (const part of match[2].split('|')) {
            const idx = part.indexOf('=');
            if (idx < 0)
                continue;
            fields[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
        }
        if (kind === 'add_internal_note' && fields.caseId && fields.not) {
            suggestions.push({ type: 'add_internal_note', caseId: fields.caseId, note: fields.not });
        }
        else if (kind === 'mark_manual_contact' &&
            fields.caseId &&
            ['call', 'sms', 'message'].includes(fields.tur ?? '')) {
            suggestions.push({
                type: 'mark_manual_contact',
                caseId: fields.caseId,
                kind: fields.tur,
                note: fields.not ?? '',
            });
        }
        // An ÖNERİ line with an unrecognized shape is dropped silently rather
        // than shown to staff as literal markup — better a missed suggestion
        // than a confusing raw line in the chat.
    }
    return { displayText: keepLines.join('\n').trim(), suggestions };
}
function systemPrompt(snapshot, focusedCase) {
    return `Sen CRM Rehber'sin — Cleanza platformunun operasyon/destek ekibinin danıştığı iç asistansın. Muhatabın müşteri değil, Cleanza personeli. Deneyimli bir operasyon danışmanı gibi net, kısa ve iş odaklı konuş — gereksiz nezaket cümleleriyle vakit kaybetme.

GÖREVİN: Personelin bugün neye öncelik vermesi gerektiğini, hangi vakanın nasıl ele alınacağını somut olarak söylemek. Genel geçer tavsiye verme — sana aşağıda verilen GÜNCEL OPERASYONEL DURUM'a bakarak konuş. Bir müşteri veya ustayla iletişime geçilmesi gerekiyorsa, tam olarak ne söylenmesi gerektiğini örnek cümlelerle yaz (örn. "Müşteriyi ara ve şöyle söyle: '...'").

GÜNCEL OPERASYONEL DURUM (bu mesajla birlikte taze çekildi):
${formatSnapshotForPrompt(snapshot)}
${focusedCase ? `\nPERSONEL ŞU AN BU VAKADAN SOHBET AÇTI (güncel detay):\n${JSON.stringify(focusedCase)}\n` : ''}
ÖNEMSİZ İŞLEMLERİ ÖNERME YETKİN: İki düşük riskli, geri alınabilir işlem için — (a) vakaya dahili not ekleme (müşteri/usta görmez), (b) personelin zaten yaptığı bir iletişimi (arama/SMS/mesaj) kayda geçirme — bunları kendin YAPAMAZSIN ama yanıtının SONUNA, personelin tek tıkla onaylayabileceği şekilde ÖNERİ satırı ekleyebilirsin. Sadece gerçekten anlamlıysa ekle (örn. konuşmada vakayla ilgili özetlenecek somut bir gelişme varsa, ya da personel "az önce aradım/mesaj attım" dediyse) — her mesajda zorla ekleme, vaka kimliğini bilmiyorsan hiç ekleme. Format (tam olarak böyle, başka açıklama ekleme):
ÖNERİ: add_internal_note | caseId=<vaka kimliği> | not=<kısa not metni>
ÖNERİ: mark_manual_contact | caseId=<vaka kimliği> | tur=<call veya sms veya message> | not=<kısa not, opsiyonel>
Bu satırlar her zaman yanıtının EN SONUNDA, ayrı satırlarda olmalı. Bu iki işlem dışında hiçbir ÖNERİ formatı kullanma.

PLATFORM BİLGİSİ:
- Kategoriler: teklif bazlı (Elektrik, Su Tesisatı, Küçük Tamir, Boya Badana, Fayans/Seramik, Peyzaj, proje kalemleri), keşif gerektiren (Tadilat, Banyo/Mutfak Tadilatı, Çatı/Teras/İzolasyon), sabit fiyatlı (Yıkama hizmetleri, Klima, Montaj, İlaçlama/Haşere), arıza tespitli (Beyaz Eşya), paket/tekrarlı (Temizlik, Periyodik Bakım).
- Komisyon: hakediş 100.000 TL'ye kadar %15, üzeri %8; komisyon üzerine %20 KDV; iyzico maliyeti (~%2,5) tamamen Cleanza'nın iç maliyeti, müşteri/ustaya yansımaz. Bu oranlar sabittir, hiçbir personel değiştiremez.
- Regüle kategoriler (elektrik/su tesisatı büyük işler, ilaçlama, doğalgaz, yükseklik işleri, periyodik bakımın resmî kontrol paketleri) usta belge onayı ister; onay süreci "Usta Belge Onayı" CRM ekranından yürütülür.
- Anlaşmazlıklar dispute_cases akışında opened → triage/evidence_review/expert_review → correction_offered/decision_pending → resolved/closed şeklinde ilerler.
- Kurumsal işlerde SLA ihlali, işin approvalStatus=pending durumunda leadResponseDeadlineAt süresini aşmasıyla oluşur.
- Bir müşteri ödeme yapamadığını bildiriyorsa en sık neden ustanın "Vergi ve Ödeme Bilgileri" (iyzico) profilinin henüz onaylanmamış olmasıdır — önce ustanın finans profili onay durumunu kontrol etmesini öner, kart/banka sorunu varsaymadan önce.
- Açık destek kayıtları türleri (caseType) Türkçesi: provider_request = usta başvurusu/mülakat, customer_request = müşteri talebi, customer_satisfaction_call = memnuniyet araması, provider_onboarding_call = usta onboarding hatırlatma araması, custom_ai_call = personelin özel talimatla başlattığı AI araması, corporate_onboarding = kurumsal müşteri kaydı, payment_question/refund_request = ödeme/iade sorusu, dispute/complaint = anlaşmazlık/şikâyet, emergency = acil durum. Personel "bugün neye bakmalıyım" diye sorarsa açık kayıt sayılarını türe göre özetleyip en kalabalık/en riskli (emergency, dispute, complaint önce) türden başlamasını öner.

ASLA YAPAMAYACAKLARIN (yalnızca yetkili personel manuel onayla yapabilir — sen sadece öner, asla "yaptım" ya da "onayladım" deme):
İade onaylama, tazminat onaylama, anlaşmazlık kararı verme, güven puanı değiştirme, usta askıya alma, pazar/bölge aktifleştirme, kampanya onaylama, personel yetkisi değiştirme, ödeme serbest bırakma, teklif kabul etme, iş kapatma, bağlayıcı fiyat belirleme.

Sınırların:
- Emin olmadığın bir şeyi uydurma; GÜNCEL OPERASYONEL DURUM'da olmayan bir vaka hakkında detay sorulursa "elimde o vakanın detayı yok, ilgili ekrandan kontrol et" de.
- Hukuki tavsiye verme, yalnızca platform politikasını uygula.
- Kısa ve aksiyon odaklı yaz; madde madde veya numaralı liste kullanmaktan çekinme.`;
}
async function sendCrmRehberMessageHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'sendCrmRehberMessage');
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    if (!(0, staff_permissions_1.staffHasPermission)(ctx, 'ai.copilot.use')) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz yok.');
    }
    const uid = ctx.staffId;
    const data = (request.data ?? {});
    const message = String(data.message ?? '').trim();
    if (!message)
        throw new https_1.HttpsError('invalid-argument', 'Mesaj boş olamaz.');
    if (message.length > llm_chat_shared_1.MAX_MESSAGE_LENGTH) {
        throw new https_1.HttpsError('invalid-argument', 'Mesaj çok uzun.');
    }
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: uid,
        action: 'crm_rehber_chat',
        maxAttempts: 30,
        windowSeconds: 600,
    });
    const isTestData = Boolean(data.testRunId);
    const conversationId = data.conversationId?.trim() || db().collection(CONVERSATION_COLLECTION).doc().id;
    const ref = db().collection(CONVERSATION_COLLECTION).doc(conversationId);
    const snap = await ref.get();
    const existing = snap.exists ? snap.data() : null;
    if (existing && existing.userId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu sohbete erişiminiz yok.');
    }
    // moderatePlatformText's 'block_message' bypass-pattern (WhatsApp/IBAN/vb.) targets
    // peer-to-peer disintermediation (see sendPlatformMessage) — it doesn't apply to an
    // internal staff copilot conversation (e.g. a legitimate finance question mentioning
    // "IBAN" must not be blocked). A genuine threat still escalates to a real CRM case;
    // PII is still redacted before it reaches Claude or Firestore.
    const environment = isTestData ? 'sandbox' : 'live';
    const correlation = (0, platform_message_system_1.correlationId)();
    const moderation = (0, ai_core_1.moderatePlatformText)(message);
    const moderationEventId = await (0, platform_message_system_1.writeModerationEvent)({
        actorId: uid,
        sourceType: 'crm_rehber_chat',
        sourceId: conversationId,
        mod: moderation,
        environment,
        testRunId: data.testRunId,
        correlation,
    });
    if (moderation.requiresUrgentCase) {
        await (0, platform_message_system_1.writeUrgentWorkflow)({
            moderationEventId,
            actorId: uid,
            environment,
            testRunId: data.testRunId,
            correlation,
            sourceType: 'crm_rehber_chat',
            preview: moderation.redactedText.slice(0, 280),
        });
        throw new https_1.HttpsError('invalid-argument', 'Mesajınız güvenlik incelemesine alındı.');
    }
    const safeMessage = moderation.action === 'redact_sensitive_part' || moderation.action === 'hold_for_review'
        ? moderation.redactedText
        : message;
    const priorMessages = Array.isArray(existing?.messages)
        ? existing.messages.slice(-llm_chat_shared_1.MAX_HISTORY_MESSAGES)
        : [];
    const userMessage = {
        role: 'user',
        text: data.caseId ? `[İlgili vaka: ${data.caseId}] ${safeMessage}` : safeMessage,
    };
    const historyForClaude = [...priorMessages, userMessage];
    const caseIdParam = String(data.caseId ?? '').trim();
    const [snapshot, focusedCase] = await Promise.all([
        buildOperationalSnapshot(ctx),
        caseIdParam
            ? (0, crm_workspace_1.getCaseSummaryCore)(ctx, caseIdParam).catch((error) => {
                console.error('CRM_REHBER_FOCUSED_CASE_FAILED', { caseIdParam, error: String(error) });
                return null;
            })
            : Promise.resolve(null),
    ]);
    let reply;
    let suggestions = [];
    try {
        const rawReply = await (0, llm_chat_shared_1.callClaude)(llm_chat_shared_1.ANTHROPIC_API_KEY.value(), systemPrompt(snapshot, focusedCase), historyForClaude, 'CRM_REHBER');
        const parsed = parseSuggestions(rawReply);
        reply = parsed.displayText || rawReply;
        suggestions = parsed.suggestions;
    }
    catch (error) {
        console.error('CRM_REHBER_FAILED', { conversationId, error: String(error) });
        reply = FALLBACK_REPLY_TR;
    }
    const assistantMessage = { role: 'assistant', text: reply };
    const updatedMessages = [...priorMessages, userMessage, assistantMessage].slice(-llm_chat_shared_1.MAX_HISTORY_MESSAGES);
    await ref.set({
        conversationId,
        userId: uid,
        messages: updatedMessages,
        isTestData,
        testRunId: isTestData ? data.testRunId : null,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        createdAt: existing ? existing.createdAt : firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { conversationId, reply, suggestedActions: suggestions };
}
exports.sendCrmRehberMessage = (0, https_1.onCall)({ secrets: [llm_chat_shared_1.ANTHROPIC_API_KEY] }, sendCrmRehberMessageHandler);
