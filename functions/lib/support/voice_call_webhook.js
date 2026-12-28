"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.backfillVoiceRecordingUrls = exports.elevenlabsPostCallWebhook = exports.OWNER_CALLBACK_BODY = exports.OWNER_CALLBACK_TITLE = exports.ELEVENLABS_WEBHOOK_SECRET = void 0;
exports.verifyElevenLabsSignature = verifyElevenLabsSignature;
exports.classifyVoiceCall = classifyVoiceCall;
exports.wantsOwner = wantsOwner;
exports.customerLeadIdOf = customerLeadIdOf;
exports.voiceRecordingUrl = voiceRecordingUrl;
exports.buildVoiceCase = buildVoiceCase;
exports.backfillVoiceRecordingUrlsHandler = backfillVoiceRecordingUrlsHandler;
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const params_1 = require("firebase-functions/params");
const https_1 = require("firebase-functions/v2/https");
const crm_workspace_1 = require("../admin/crm_workspace");
const staff_permissions_1 = require("../admin/staff_permissions");
const customer_request_link_1 = require("../marketplace/customer_request_link");
const provider_quick_lead_1 = require("../marketplace/provider_quick_lead");
const email_provider_1 = require("../notifications/email_provider");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const push_provider_1 = require("../notifications/push_provider");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const voice_handoff_1 = require("./voice_handoff");
const voice_outbound_no_answer_1 = require("./voice_outbound_no_answer");
const voice_outbound_satisfaction_call_1 = require("./voice_outbound_satisfaction_call");
/**
 * ElevenLabs sesli yapay zeka ajanı (0850 hattı) görüşme bitince "post_call_transcription"
 * webhook'u gönderir. Burada imza doğrulanır, görüşme CRM'e `crm_cases` kaydı olarak
 * (kaynak: voice_ai) yazılır; acil durumda personele ayrıca bildirim gider.
 * Vaka kimliği görüşme kimliğinden türetilir, tekrar gelen webhook çift kayıt oluşturmaz.
 */
exports.ELEVENLABS_WEBHOOK_SECRET = (0, params_1.defineSecret)('ELEVENLABS_WEBHOOK_SECRET');
const SIGNATURE_TOLERANCE_SECONDS = 30 * 60;
const EMERGENCY_PATTERN = /gaz kokus|gaz kaçağ|yangın|kıvılcım|elektrik çarp|çarpıl|su baskın|su bas(tı|ıyor)|yaralan|duman|patlama|acil/i;
const PROVIDER_PATTERN = /usta olarak|çalışmak istiyorum|başvuru|iş arıyorum/i;
const CORPORATE_PATTERN = /site yönet|apartman yönet|yönetici|işletme|şirket|emlak|kurumsal|arıza listesi/i;
const COMPLAINT_PATTERN = /şikayet|şikâyet|memnun değil|rezalet|berbat|dolandır/i;
function text(value) {
    return String(value ?? '').trim();
}
function verifyElevenLabsSignature(header, rawBody, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
    if (!header || !secret)
        return false;
    const parts = Object.fromEntries(header.split(',').map((part) => {
        const idx = part.indexOf('=');
        return [part.slice(0, idx).trim(), part.slice(idx + 1).trim()];
    }));
    const timestamp = Number(parts.t);
    const provided = parts.v0;
    if (!Number.isFinite(timestamp) || !provided)
        return false;
    if (Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS)
        return false;
    const expected = (0, crypto_1.createHmac)('sha256', secret).update(`${parts.t}.${rawBody}`).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    return a.length === b.length && (0, crypto_1.timingSafeEqual)(a, b);
}
function classifyVoiceCall(userText, summary) {
    const all = `${userText} ${summary}`;
    if (EMERGENCY_PATTERN.test(userText) || /ACİL/.test(summary))
        return 'emergency';
    if (COMPLAINT_PATTERN.test(all))
        return 'complaint';
    if (CORPORATE_PATTERN.test(userText))
        return 'corporate_onboarding';
    if (PROVIDER_PATTERN.test(userText))
        return 'provider_request';
    return 'customer_request';
}
const KIND_LABEL = {
    emergency: 'ACİL',
    provider_request: 'Usta başvurusu',
    corporate_onboarding: 'Kurumsal',
    complaint: 'Şikâyet',
    customer_request: 'Müşteri talebi',
};
/**
 * An outbound AI satisfaction call (voice_outbound_satisfaction_call.ts)
 * sends `job_id` as a dynamic variable when placing the call; ElevenLabs is
 * expected to echo it back on this same post-call webhook. The exact echo
 * path hasn't been confirmed against a real payload yet (needs live
 * ElevenLabs credentials to verify) — checked defensively across the
 * plausible shapes so a path mismatch degrades to "treat as inbound call"
 * rather than silently dropping the result.
 */
function extractOutboundJobId(payloadData) {
    const initData = (payloadData.conversation_initiation_client_data ?? {});
    const fromInitData = initData.dynamic_variables?.job_id;
    if (fromInitData)
        return text(fromInitData);
    const metadata = (payloadData.metadata ?? {});
    const fromMetadata = metadata.dynamic_variables?.job_id;
    if (fromMetadata)
        return text(fromMetadata);
    const fromTopLevel = payloadData.dynamic_variables?.job_id;
    return fromTopLevel ? text(fromTopLevel) : '';
}
/**
 * Same echo pattern as `extractOutboundJobId`, generalized to `case_id` —
 * every outbound-call trigger in voice_outbound_satisfaction_call.ts now
 * sends it (owner request 2026-10-18: auto-close cases once the call that
 * was placed for them actually concludes, not just mark them "contacted").
 */
function extractOutboundCaseId(payloadData) {
    const initData = (payloadData.conversation_initiation_client_data ?? {});
    const fromInitData = initData.dynamic_variables?.case_id;
    if (fromInitData)
        return text(fromInitData);
    const metadata = (payloadData.metadata ?? {});
    const fromMetadata = metadata.dynamic_variables?.case_id;
    if (fromMetadata)
        return text(fromMetadata);
    const fromTopLevel = payloadData.dynamic_variables?.case_id;
    return fromTopLevel ? text(fromTopLevel) : '';
}
function linesOf(transcript, role) {
    const turns = (Array.isArray(transcript) ? transcript : []);
    return turns.filter((turn) => text(turn?.role) === role).map((turn) => text(turn?.message));
}
/** Whether this call has to go on to the owner; the rule is in voice_handoff.ts. */
function wantsOwner(transcript) {
    return (0, voice_handoff_1.linesWantOwner)(linesOf(transcript, 'agent'), linesOf(transcript, 'user'));
}
/** The customer request (customer_quick_leads) this call was about, '' for any other call. */
function customerLeadIdOf(caseId) {
    return caseId.startsWith('lead_') ? caseId.slice('lead_'.length) : '';
}
exports.OWNER_CALLBACK_TITLE = 'Sizinle konuşmak isteyen var';
exports.OWNER_CALLBACK_BODY = 'Elif ile görüşen biri yetkiliyle konuşmak istiyor. Numara ve görüşme CRM vakasında.';
/** Tells the owner alone (in-app, push, e-mail). No phone or name in any of them. Never throws. */
async function alertOwner(caseId, conversationId) {
    const title = exports.OWNER_CALLBACK_TITLE;
    const body = exports.OWNER_CALLBACK_BODY;
    const results = await Promise.allSettled([
        (0, notification_engine_1.createNotificationForUser)(staff_permissions_1.PROTECTED_SUPER_ADMIN_UID, 'customerSupportCaseReceived', { title, body, actionRoute: '/crm/dashboard' }, { notificationId: `voice_handoff_${conversationId}`, channelAllowlist: ['inApp'] }),
        (0, push_provider_1.sendPushToUser)(staff_permissions_1.PROTECTED_SUPER_ADMIN_UID, title, body, { type: 'crm_case', caseId }),
        (0, provider_quick_lead_1.resolveLeadAlertRecipient)().then((toEmail) => (0, email_provider_1.sendEmailNotification)({ toEmail, subject: 'Elif: sizinle konuşmak isteyen var', body })),
    ]);
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0)
        console.error('VOICE_OWNER_ALERT_FAILED', { caseId, failed });
}
/** ElevenLabs konuşma geçmişi/ses kaydı linki — tüm çağrı yerlerinde aynı. */
function voiceRecordingUrl(conversationId) {
    return `https://elevenlabs.io/app/agents/history/${conversationId}`;
}
function buildVoiceCase(payloadData) {
    const conversationId = text(payloadData.conversation_id);
    const transcript = (Array.isArray(payloadData.transcript) ? payloadData.transcript : []);
    const userText = transcript
        .filter((turn) => text(turn.role) === 'user')
        .map((turn) => text(turn.message))
        .filter(Boolean)
        .join(' ');
    const analysis = (payloadData.analysis ?? {});
    const metadata = (payloadData.metadata ?? {});
    const phoneCall = (metadata.phone_call ?? {});
    const summary = text(analysis.transcript_summary);
    const title = text(analysis.call_summary_title);
    const caller = text(phoneCall.external_number);
    const durationSecs = Number(metadata.call_duration_secs ?? 0);
    const kind = classifyVoiceCall(userText, summary);
    const skip = !conversationId || userText.length < 2;
    const lines = [
        `Kaynak: 0850 sesli yapay zeka (Baran)`,
        `Arayan: ${caller || 'bilinmiyor'}`,
        `Süre: ${Number.isFinite(durationSecs) ? Math.round(durationSecs) : 0} sn`,
        `Tür: ${KIND_LABEL[kind]}`,
        '',
        `Özet: ${summary || 'Özet üretilemedi.'}`,
        '',
        'Arayan sözleri:',
        userText.slice(0, 1500),
        '',
        `Kayıt: ${voiceRecordingUrl(conversationId)}`,
    ];
    return {
        skip,
        conversationId,
        kind,
        subject: `Telefon (YZ): ${title || KIND_LABEL[kind]}`.slice(0, 140),
        description: lines.join('\n'),
        priority: kind === 'emergency' ? 'critical' : kind === 'complaint' ? 'high' : 'normal',
    };
}
/**
 * The call Elif made for a support request (customer_support_callback.ts). The
 * customer's own text stays on the case and the case stays open: she only
 * collected details, the answer is still owed. False for a repeated webhook.
 */
async function recordSupportCallback(caseId, built, toOwner) {
    const db = (0, admin_sdk_1.adminFirestore)();
    const ref = db.collection('crm_cases').doc(caseId);
    const isNew = await db.runTransaction(async (tx) => {
        const current = ((await tx.get(ref)).data() ?? {});
        if (text(current.voiceConversationId) === built.conversationId)
            return false;
        tx.set(ref, {
            description: `${text(current.description)}\n\n--- Elif ile görüşme ---\n${built.description}`,
            voiceConversationId: built.conversationId,
            recordingUrl: voiceRecordingUrl(built.conversationId),
            ...(toOwner ? { callback: { ownerAlerted: true } } : {}),
            outboundCallCompletedAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
        return true;
    });
    if (!isNew)
        return false;
    if (toOwner)
        await alertOwner(caseId, built.conversationId);
    if (built.kind === 'emergency')
        await alertEmergency(built.conversationId);
    return true;
}
async function alertEmergency(conversationId) {
    await (0, notification_triggers_helpers_1.notifyStaffAlert)({
        dedupeKey: `voice_emergency_${conversationId}`,
        title: 'ACİL: Telefon araması',
        body: 'Sesli yapay zeka hattına acil durum içeren bir arama geldi. Detay ve arayan numara CRM vakasında.',
    }).catch((error) => console.error('VOICE_EMERGENCY_ALERT_FAILED', error instanceof Error ? error.message : String(error)));
}
/** The failure event carries no dynamic variables, only the conversation id. */
async function caseIdForConversation(conversationId) {
    if (!conversationId)
        return '';
    const snap = await (0, admin_sdk_1.adminFirestore)()
        .collection('crm_cases')
        .where('outboundCallConversationId', '==', conversationId)
        .limit(1)
        .get();
    return snap.docs[0]?.id ?? '';
}
function failureDetail(reason) {
    if (text(reason) === 'busy')
        return 'hat meşguldü.';
    if (text(reason) === 'no-answer')
        return 'telefon açılmadı.';
    return 'bağlantı kurulamadı.';
}
function silentCallDetail(data) {
    const seconds = Math.round(Number(data.metadata?.call_duration_secs) || 0);
    return seconds > 0 ? `arama ${seconds} saniye sürdü, karşı taraf konuşmadı.` : 'telefon açılmadı.';
}
exports.elevenlabsPostCallWebhook = (0, https_1.onRequest)({ cors: false, invoker: 'public', secrets: [exports.ELEVENLABS_WEBHOOK_SECRET, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).send('method_not_allowed');
        return;
    }
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body ?? {});
    const signature = text(req.header('elevenlabs-signature'));
    if (!verifyElevenLabsSignature(signature, rawBody, exports.ELEVENLABS_WEBHOOK_SECRET.value())) {
        res.status(401).send('invalid_signature');
        return;
    }
    const body = (req.body ?? {});
    const data = (body.data ?? {});
    const outboundJobId = extractOutboundJobId(data);
    const outboundCaseId = extractOutboundCaseId(data) || (outboundJobId ? (0, voice_outbound_satisfaction_call_1.satisfactionCaseId)(outboundJobId) : '');
    // The call never connected (busy, no answer, SIP error). Sent only if the
    // ElevenLabs webhook subscribes to `call_initiation_failure`.
    if (text(body.type) === 'call_initiation_failure') {
        const conversationId = text(data.conversation_id);
        const caseId = outboundCaseId || (await caseIdForConversation(conversationId));
        const closed = Boolean(caseId) &&
            (await (0, voice_outbound_no_answer_1.closeUnansweredOutboundCase)({ caseId, conversationId, detail: failureDetail(data.failure_reason) }));
        res.status(200).send(closed ? 'outbound_call_unreached' : 'ignored_failure');
        return;
    }
    if (text(body.type) !== 'post_call_transcription') {
        res.status(200).send('ignored_type');
        return;
    }
    const built = buildVoiceCase(data);
    if (built.skip) {
        // Nobody spoke. An inbound call like that is noise, but an outbound one
        // still has a case waiting for its result.
        const closed = Boolean(outboundCaseId && built.conversationId) &&
            (await (0, voice_outbound_no_answer_1.closeUnansweredOutboundCase)({
                caseId: outboundCaseId,
                conversationId: built.conversationId,
                detail: silentCallDetail(data),
            }));
        res.status(200).send(closed ? 'outbound_call_unreached' : 'ignored_empty_call');
        return;
    }
    const db = (0, admin_sdk_1.adminFirestore)();
    let toOwner = wantsOwner(data.transcript);
    const customerLeadId = customerLeadIdOf(outboundCaseId);
    if (customerLeadId) {
        const linkResult = await (0, customer_request_link_1.sendRequestLinkAfterCall)({
            leadId: customerLeadId,
            conversationId: built.conversationId,
            agentLines: linesOf(data.transcript, 'agent'),
            userLines: linesOf(data.transcript, 'user'),
            answers: (0, voice_outbound_satisfaction_call_1.parseCallAnswers)(data),
        });
        if (linkResult !== 'off') {
            await db
                .collection('customer_quick_leads')
                .doc(customerLeadId)
                .update({
                lastCallSummary: text(data.analysis?.transcript_summary).slice(0, 1500),
                lastCallRecordingUrl: voiceRecordingUrl(built.conversationId),
            })
                .catch((error) => console.error('LEAD_CALL_SUMMARY_FAILED', error instanceof Error ? error.message : String(error)));
        }
        // The request card has the call now; a second, unlinked case would only be
        // more to close. Emergencies, complaints and "yetkili" still get theirs.
        if ((linkResult === 'sent' || linkResult === 'no_usta' || linkResult === 'already_handled') &&
            !toOwner && built.kind !== 'emergency' && built.kind !== 'complaint') {
            res.status(200).send('lead_link_handled');
            return;
        }
    }
    if (outboundCaseId) {
        const outboundRef = db.collection('crm_cases').doc(outboundCaseId);
        const outboundSnap = await outboundRef.get();
        if (outboundSnap.exists) {
            // A cold call to a shop: "yetkiliyle görüşün" there means the shop's own
            // manager, and seller_prospect_outreach.ts already hands on the warm ones.
            const tags = outboundSnap.data()?.tags;
            if (Array.isArray(tags) && tags.includes('customer_support')) {
                const recorded = await recordSupportCallback(outboundCaseId, built, toOwner);
                res.status(200).send(recorded ? 'support_callback_recorded' : 'duplicate');
                return;
            }
            if (Array.isArray(tags) && tags.includes('seller_prospect'))
                toOwner = false;
            await outboundRef.set({
                description: built.description,
                voiceConversationId: built.conversationId,
                recordingUrl: voiceRecordingUrl(built.conversationId),
                outboundCallCompletedAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            }, { merge: true });
            await db.collection('crm_case_activities').doc().set({
                caseId: outboundCaseId,
                action: 'customer_contacted',
                actorStaffId: 'system',
                actorRole: 'system',
                metadata: { source: 'voice_ai_outbound' },
                environment: 'live',
                isTestData: false,
                testRunId: null,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            });
            // Owner request 2026-10-18: the call concluding IS the action — the
            // case should close itself here instead of waiting for a staff
            // member to open it and press "Çözüldü". Idempotent/never-throws
            // (resolveCrmCaseSystemCore), so a duplicate webhook delivery or an
            // already-closed case is a safe no-op, not an error response.
            await (0, crm_workspace_1.resolveCrmCaseSystemCore)({
                caseId: outboundCaseId,
                resolutionCode: 'auto_resolved_call_completed',
                extraMetadata: { source: 'voice_ai_outbound' },
            });
            if (!toOwner) {
                res.status(200).send('outbound_call_recorded_and_resolved');
                return;
            }
            // The call itself is over and its case closed; the owner gets an open
            // case of their own below, which nothing closes automatically.
        }
        // Case doc missing (deleted, or echo matched by coincidence) — fall
        // through to the normal inbound-style handling below so the
        // transcript still lands somewhere instead of being dropped.
    }
    const ref = db.collection('crm_cases').doc(`voice_${built.conversationId}`);
    const priority = toOwner && built.kind !== 'emergency' ? 'high' : built.priority;
    const queue = (0, crm_workspace_1.routeCaseQueue)(built.kind, priority);
    const assignedAgentId = toOwner ? staff_permissions_1.PROTECTED_SUPER_ADMIN_UID : null;
    try {
        await ref.create({
            caseId: ref.id,
            caseNumber: await (0, crm_workspace_1.nextCaseNumber)(),
            caseType: built.kind,
            priority,
            status: toOwner ? 'assigned' : 'new',
            customerId: null,
            providerId: null,
            jobId: null,
            assignedAgentId,
            assignedTeam: queue,
            queue,
            subject: toOwner ? `Yetkili araması isteniyor: ${built.subject}`.slice(0, 140) : built.subject,
            description: toOwner && outboundCaseId ? `${built.description}\nİlgili kayıt: ${outboundCaseId}` : built.description,
            tags: [
                'voice_ai',
                'phone',
                ...(built.kind === 'emergency' ? ['emergency'] : []),
                ...(toOwner ? ['owner_callback'] : []),
            ],
            source: 'voice_ai',
            voiceConversationId: built.conversationId,
            recordingUrl: voiceRecordingUrl(built.conversationId),
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            resolvedAt: null,
            resolutionCode: null,
            isLocked: false,
        });
        await db.collection('crm_case_activities').doc().set({
            caseId: ref.id,
            action: 'case_created',
            actorStaffId: 'system',
            actorRole: 'system',
            metadata: { source: 'voice_ai' },
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
        if (assignedAgentId) {
            await db.collection('crm_case_activities').doc().set({
                caseId: ref.id,
                action: 'agent_assigned',
                actorStaffId: 'system',
                actorRole: 'system',
                metadata: { source: 'voice_ai', queue },
                environment: 'live',
                isTestData: false,
                testRunId: null,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
    }
    catch (error) {
        const code = error.code;
        if (code === 6 || code === 'already-exists') {
            res.status(200).send('duplicate');
            return;
        }
        console.error('VOICE_CALL_CASE_FAILED', error instanceof Error ? error.message : String(error));
        res.status(500).send('case_failed');
        return;
    }
    if (toOwner)
        await alertOwner(ref.id, built.conversationId);
    if (built.kind === 'emergency')
        await alertEmergency(built.conversationId);
    res.status(200).send('ok');
});
/**
 * One-time maintenance: `recordingUrl` only started being written to
 * `crm_cases` on 2026-10-12 (red-team contact-history fix) — older voice-AI
 * cases already carry `voiceConversationId` (set since the inbound/outbound
 * flows were first built) but never got the derived URL field, so the CRM
 * "Ses Kaydını Dinle" button is blank for them. This recomputes the URL from
 * the existing conversation id — no guessing, no call to ElevenLabs, purely
 * deterministic — and also reports how many `provider_onboarding_call` cases
 * exist, since that path only creates a case once a nurture tier has
 * `call: true`, which is not the case for any tier today (see
 * provider_onboarding_nurture.ts TIERS) — expected count is 0 until the
 * owner turns a tier's `call` flag on.
 */
async function backfillVoiceRecordingUrlsHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.update');
    if (ctx.roleTemplate !== 'super_admin') {
        throw new https_1.HttpsError('permission-denied', 'Bu bakım işlemi yalnızca super_admin rolüne açık.');
    }
    const db = (0, admin_sdk_1.adminFirestore)();
    const snap = await db.collection('crm_cases').where('voiceConversationId', '!=', null).limit(500).get();
    let scanned = 0;
    let updated = 0;
    const updatedCaseIds = [];
    const batch = db.batch();
    for (const doc of snap.docs) {
        scanned += 1;
        const data = doc.data();
        const conversationId = String(data.voiceConversationId ?? '').trim();
        if (!conversationId || data.recordingUrl)
            continue;
        batch.set(doc.ref, { recordingUrl: voiceRecordingUrl(conversationId) }, { merge: true });
        updated += 1;
        if (updatedCaseIds.length < 20)
            updatedCaseIds.push(doc.id);
    }
    if (updated > 0)
        await batch.commit();
    const onboardingCallSnap = await db
        .collection('crm_cases')
        .where('caseType', '==', 'provider_onboarding_call')
        .limit(50)
        .get();
    const uid = String(request.auth?.uid ?? '');
    await db.collection('adminAuditEvents').add({
        actorUid: uid,
        action: 'crm_backfill_voice_recording_urls',
        targetType: 'crm_cases',
        targetId: 'bulk',
        reason: `${scanned} tarandı, ${updated} güncellendi.`,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    }).catch((error) => {
        console.error('CRM_BACKFILL_AUDIT_FAILED', { uid, error });
    });
    return {
        ok: true,
        scanned,
        updated,
        updatedCaseIds,
        providerOnboardingCallCasesFound: onboardingCallSnap.size,
    };
}
exports.backfillVoiceRecordingUrls = (0, https_1.onCall)(backfillVoiceRecordingUrlsHandler);
