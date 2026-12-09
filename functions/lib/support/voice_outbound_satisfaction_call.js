"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ELEVENLABS_API_KEY = void 0;
exports.satisfactionCaseId = satisfactionCaseId;
exports.providerOnboardingCallCaseId = providerOnboardingCallCaseId;
exports.isWithinIstanbulBusinessHours = isWithinIstanbulBusinessHours;
exports.triggerSatisfactionCall = triggerSatisfactionCall;
exports.triggerProviderOnboardingCall = triggerProviderOnboardingCall;
exports.triggerCustomerSupportCallbackCall = triggerCustomerSupportCallbackCall;
exports.triggerCustomOutboundCall = triggerCustomOutboundCall;
exports.triggerProviderApplicationInterviewCall = triggerProviderApplicationInterviewCall;
exports.triggerCustomerLeadFollowUpCall = triggerCustomerLeadFollowUpCall;
exports.triggerProviderLeadFollowUpCall = triggerProviderLeadFollowUpCall;
exports.providerLeadFollowUpInstructions = providerLeadFollowUpInstructions;
exports.wasCustomerReached = wasCustomerReached;
exports.fetchCallResult = fetchCallResult;
exports.customerLeadFollowUpInstructions = customerLeadFollowUpInstructions;
const params_1 = require("firebase-functions/params");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const phone_verification_core_1 = require("../identity/phone_verification_core");
/**
 * ElevenLabs outbound-call API key (separate from ELEVENLABS_WEBHOOK_SECRET,
 * which only verifies inbound post-call webhooks). Set with:
 *   firebase functions:secrets:set ELEVENLABS_API_KEY
 */
exports.ELEVENLABS_API_KEY = (0, params_1.defineSecret)('ELEVENLABS_API_KEY');
// The Cleanza 0850 number is connected via a native SIP trunk (Netgsm), not
// Twilio — confirmed live 2026-10-10 when the Twilio endpoint rejected it
// ("Phone number ... is not a Twilio number", twilio_number_expected).
const OUTBOUND_CALL_URL = 'https://api.elevenlabs.io/v1/convai/sip-trunk/outbound-call';
// "Elif" satisfaction-call agent + the existing Cleanza 0850 number, both
// created in the ElevenLabs dashboard 2026-10-10. Hardcoded because writing
// `system_settings/voiceOutboundConfig` needed Firebase Console access the
// owner's signed-in Google account didn't have at the time; a Firestore doc
// at that path still overrides these (and `enabled:false` still turns the
// feature off) once console access is sorted out.
const DEFAULT_AGENT_ID = 'agent_6601m4eba4mqejstk0fbepd027be';
const DEFAULT_AGENT_PHONE_NUMBER_ID = 'phnum_8501m43n3cbpewern6rd8701dhv3';
function text(value) {
    return String(value ?? '').trim();
}
function satisfactionCaseId(jobId) {
    return `satisfaction_${jobId}`;
}
function providerOnboardingCallCaseId(providerId) {
    return `provider_onboarding_call_${providerId}`;
}
// Owner decision 2026-10-13: "bu saatte aramamı olur, bu tür aramalar
// 09.00-19.00 arası olsun" — no automated outbound call, of any kind
// (satisfaction / provider onboarding / support callback / application
// interview), outside business hours. Checked here, in the one function
// every call type already funnels through, rather than in each trigger.
function isWithinIstanbulBusinessHours(date = new Date()) {
    const hour = Number(new Intl.DateTimeFormat('en-US', {
        timeZone: 'Europe/Istanbul',
        hour: 'numeric',
        hour12: false,
    }).format(date));
    return hour >= 9 && hour < 19;
}
/**
 * Shared low-level placer for both the satisfaction call and the provider
 * onboarding-reminder call below — same agent ("Elif"), same 0850 number;
 * the two calls only differ in which dynamic variables they pass, and
 * Elif's own prompt branches on `call_purpose` to decide what to say.
 * Never throws — callers are fire-and-forget from a cron/trigger and must
 * never fail the caller's own flow.
 */
async function placeOutboundCall(params) {
    const { logContext, toNumber, dynamicVariables } = params;
    try {
        if (!isWithinIstanbulBusinessHours()) {
            console.log('VOICE_OUTBOUND_CALL_SKIPPED_OFF_HOURS', logContext);
            return { ok: false };
        }
        const db = (0, admin_sdk_1.adminFirestore)();
        const configSnap = await db.collection('system_settings').doc('voiceOutboundConfig').get();
        const config = configSnap.data() ?? {};
        if (config.enabled === false)
            return { ok: false };
        const agentId = text(config.agentId) || DEFAULT_AGENT_ID;
        const agentPhoneNumberId = text(config.agentPhoneNumberId) || DEFAULT_AGENT_PHONE_NUMBER_ID;
        const response = await fetch(OUTBOUND_CALL_URL, {
            method: 'POST',
            headers: {
                'xi-api-key': exports.ELEVENLABS_API_KEY.value(),
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                agent_id: agentId,
                agent_phone_number_id: agentPhoneNumberId,
                to_number: toNumber,
                conversation_initiation_client_data: { dynamic_variables: dynamicVariables },
            }),
        });
        if (!response.ok) {
            const bodyText = await response.text().catch(() => '');
            console.error('VOICE_OUTBOUND_CALL_API_FAILED', {
                ...logContext,
                status: response.status,
                body: bodyText.slice(0, 500),
            });
            return { ok: false };
        }
        const result = (await response.json().catch(() => ({})));
        const conversationId = text(result.conversation_id);
        console.log('VOICE_OUTBOUND_CALL_PLACED', { ...logContext, conversationId });
        return { ok: true, conversationId };
    }
    catch (error) {
        console.error('VOICE_OUTBOUND_CALL_FAILED', {
            ...logContext,
            message: error instanceof Error ? error.message : String(error),
        });
        return { ok: false };
    }
}
/**
 * Places an AI (ElevenLabs) outbound satisfaction call right after a real
 * job completes — owner decision 2026-10-08: the 0850 voice agent only
 * answered inbound calls; the manual `customer_satisfaction_call` CRM case
 * (createCustomerSatisfactionCase, crm_workspace.ts) stays as-is and is the
 * fallback staff task — this never replaces it, it's additive. Never
 * throws: the CRM case is the human safety net if the AI can't place the
 * call (not configured yet, no phone on file, ElevenLabs API error).
 *
 * On by default, using the hardcoded agent/number below. Set
 * `system_settings/voiceOutboundConfig` (`enabled: false`, or `agentId` /
 * `agentPhoneNumberId` — the ElevenLabs dashboard IDs, not the raw phone
 * number) to turn it off or repoint it without a redeploy.
 */
async function triggerSatisfactionCall(params) {
    const { jobId, customerId, job } = params;
    try {
        const db = (0, admin_sdk_1.adminFirestore)();
        const configSnap = await db.collection('system_settings').doc('voiceOutboundConfig').get();
        const config = configSnap.data() ?? {};
        // No doc yet = on by default (owner decision 2026-10-10: ship it).
        // An explicit doc can still turn it off or repoint it without a redeploy.
        if (config.enabled === false)
            return;
        const agentId = text(config.agentId) || DEFAULT_AGENT_ID;
        const agentPhoneNumberId = text(config.agentPhoneNumberId) || DEFAULT_AGENT_PHONE_NUMBER_ID;
        const userSnap = await db.collection('users').doc(customerId).get();
        const user = userSnap.data() ?? {};
        const toNumber = (0, phone_verification_core_1.normalizePhoneE164)(user.phoneNumberE164 ?? user.phoneNumber);
        if (!toNumber) {
            console.error('VOICE_OUTBOUND_SATISFACTION_CALL_NO_PHONE', { jobId, customerId });
            return;
        }
        const customerName = text(user.firstName) || text(user.displayName) || 'Müşteri';
        const jobTitle = text(job.title) || text(job.category) || 'iş';
        // Echoed back on the post-call webhook (voice_call_webhook.ts) so the
        // completed call can be matched back to this job's CRM case instead of
        // spawning a disconnected new one — verify the echo path against a real
        // ElevenLabs payload once credentials are live; the webhook side checks
        // a couple of plausible shapes defensively.
        const result = await placeOutboundCall({
            logContext: { jobId },
            toNumber,
            dynamicVariables: {
                call_purpose: 'satisfaction',
                call_topic: `${jobTitle} hizmetiniz`,
                job_id: jobId,
                case_id: satisfactionCaseId(jobId),
                customer_name: customerName,
                job_title: jobTitle,
            },
        });
        if (!result.ok)
            return;
        await db.collection('crm_cases').doc(satisfactionCaseId(jobId)).set({
            outboundCallTriggered: true,
            outboundCallAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            outboundCallConversationId: result.conversationId || null,
        }, { merge: true });
    }
    catch (error) {
        console.error('VOICE_OUTBOUND_SATISFACTION_CALL_FAILED', {
            jobId,
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
/**
 * Places an AI (ElevenLabs, "Elif") outbound call to a provider stuck mid
 * onboarding (registered but documents missing/incomplete) — owner decision
 * 2026-10-10: a new usta lead got zero automated follow-up after signup,
 * only a manual CRM task. Called from providerOnboardingNurtureCron
 * (provider_onboarding_nurture.ts) at the later reminder tiers; never
 * throws, same reasoning as triggerSatisfactionCall — push/SMS/email
 * reminders already went out at earlier tiers, so a failed call here just
 * means one fewer channel reached, not a broken flow.
 */
/**
 * 2026-10-12 red-team denetimi: bu fonksiyon aramayı başlatıyordu ama
 * HİÇBİR Firestore case/activity kaydı yazmıyordu — "AI araması yapıldıysa
 * otomatik 'arandı' işaretlensin" ilkesi burada tamamen eksikti. Şimdi
 * triggerSatisfactionCall ile aynı desen: başarılı çağrıdan sonra bir
 * crm_cases kaydı (yoksa oluşturulur, varsa güncellenir) + crm_case_activities
 * kaydı yazılır, personel CRM'de "bu ustayı AI aradı" diye görebilir.
 */
async function triggerProviderOnboardingCall(params) {
    const { providerId, providerName, toNumber, missingDocumentsText } = params;
    const caseId = providerOnboardingCallCaseId(providerId);
    const result = await placeOutboundCall({
        logContext: { providerId, kind: 'provider_onboarding' },
        toNumber,
        dynamicVariables: {
            call_purpose: 'provider_onboarding',
            call_topic: 'usta başvurunuz',
            case_id: caseId,
            customer_name: providerName,
            missing_documents: missingDocumentsText,
        },
    });
    if (!result.ok)
        return;
    try {
        const db = (0, admin_sdk_1.adminFirestore)();
        const caseRef = db.collection('crm_cases').doc(caseId);
        const caseSnap = await caseRef.get();
        if (!caseSnap.exists) {
            // Lazy import: crm_workspace.ts imports ELEVENLABS_API_KEY from this file,
            // so a top-level import here would create a load-order-dependent circular
            // require that leaves one side's exports undefined (observed 2026-10-12).
            const { nextCaseNumber } = await Promise.resolve().then(() => __importStar(require('../admin/crm_workspace')));
            await caseRef.set({
                caseId: caseRef.id,
                caseNumber: await nextCaseNumber(),
                caseType: 'provider_onboarding_call',
                priority: 'normal',
                status: 'waiting_for_internal_team',
                customerId: null,
                providerId,
                jobId: null,
                assignedAgentId: null,
                assignedTeam: 'provider_operations',
                queue: 'provider_operations',
                subject: `Usta onboarding araması: ${providerName}`,
                description: `Eksik belgeler: ${missingDocumentsText || 'kategori/şehir bilgisi'}`,
                tags: ['voice_ai', 'phone', 'provider_onboarding'],
                source: 'voice_ai_outbound',
                environment: 'live',
                isTestData: false,
                testRunId: null,
                createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                resolvedAt: null,
                resolutionCode: null,
                isLocked: false,
            });
        }
        await caseRef.set({
            outboundCallTriggered: true,
            outboundCallAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            outboundCallConversationId: result.conversationId || null,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        await db.collection('crm_case_activities').doc().set({
            caseId: caseRef.id,
            action: 'customer_contacted',
            actorStaffId: 'system',
            actorRole: 'system',
            metadata: { source: 'voice_ai_outbound', kind: 'provider_onboarding' },
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    catch (error) {
        console.error('PROVIDER_ONBOARDING_CALL_CASE_LOG_FAILED', {
            providerId,
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
/**
 * Owner decision 2026-10-13: a customer who ticks "geri arama istiyorum" on a
 * support request used to just sit in the queue until a staff member noticed
 * and called manually — the same gap the 2026-10-12 red-team audit flagged
 * for every other voice-AI path. Same shared `placeOutboundCall` + same
 * case/activity logging pattern as the two triggers above, so the call shows
 * up as "Arandı (yapay zeka)" in the CRM case list without any staff action.
 * Never throws — the CRM case (already created by submitCustomerSupportCase)
 * is the human safety net if the AI can't place the call.
 */
async function triggerCustomerSupportCallbackCall(params) {
    const { caseId, customerId, customerName, toNumber, subject, categoryLabel } = params;
    const result = await placeOutboundCall({
        logContext: { caseId, customerId, kind: 'customer_support_callback' },
        toNumber,
        dynamicVariables: {
            call_purpose: 'customer_support_callback',
            call_topic: subject.slice(0, 200) || categoryLabel,
            customer_name: customerName,
            support_category: categoryLabel,
        },
    });
    if (!result.ok)
        return;
    try {
        const db = (0, admin_sdk_1.adminFirestore)();
        await db.collection('crm_cases').doc(caseId).set({
            outboundCallTriggered: true,
            outboundCallAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            outboundCallConversationId: result.conversationId || null,
            source: 'voice_ai_outbound',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        await db.collection('crm_case_activities').doc().set({
            caseId,
            action: 'customer_contacted',
            actorStaffId: 'system',
            actorRole: 'system',
            metadata: { source: 'voice_ai_outbound', kind: 'customer_support_callback' },
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    catch (error) {
        console.error('CUSTOMER_SUPPORT_CALLBACK_CASE_LOG_FAILED', {
            caseId,
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
/**
 * Owner request 2026-10-13: discovered live that `createProviderApplicationCase`
 * (crm_workspace.ts) has routed every new usta/keşif-operatörü application to a
 * staff queue for an interview call since 2026-10-?? — with no staff, none of
 * them were ever called ("Mülakat için arayın" sat unread). Same
 * `placeOutboundCall` + case/activity logging pattern as the triggers above.
 * Looks the phone/name up fresh from `users/{providerId}` rather than trusting
 * the case's frozen description text, since the application may have been
 * updated since the case was created.
 */
/**
 * Owner request 2026-10-18: a free-form outbound AI call — staff pick the
 * target and type what the call should be about in plain language, and Elif
 * uses that text as her talking points instead of one of the fixed call
 * purposes above. Unlike the fire-and-forget triggers above (called from
 * background cron/sweep jobs that must never fail their own flow), this one
 * is invoked directly from a staff button press, so it reports success/
 * failure back instead of swallowing it — a silent failure here would leave
 * staff staring at a case that never gets called and never auto-closes.
 */
async function triggerCustomOutboundCall(params) {
    const { caseId, targetName, toNumber, topic } = params;
    const result = await placeOutboundCall({
        logContext: { caseId, kind: 'custom' },
        toNumber,
        dynamicVariables: {
            call_purpose: 'custom',
            call_topic: topic.slice(0, 200),
            case_id: caseId,
            customer_name: targetName,
            custom_instructions: topic,
        },
    });
    if (!result.ok)
        return { ok: false };
    try {
        const db = (0, admin_sdk_1.adminFirestore)();
        await db.collection('crm_cases').doc(caseId).set({
            outboundCallTriggered: true,
            outboundCallAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            outboundCallConversationId: result.conversationId || null,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        await db.collection('crm_case_activities').doc().set({
            caseId,
            action: 'customer_contacted',
            actorStaffId: 'system',
            actorRole: 'system',
            metadata: { source: 'voice_ai_outbound', kind: 'custom' },
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    catch (error) {
        console.error('CUSTOM_AI_CALL_CASE_LOG_FAILED', {
            caseId,
            message: error instanceof Error ? error.message : String(error),
        });
    }
    return { ok: true };
}
async function triggerProviderApplicationInterviewCall(params) {
    const { caseId, providerId, providerName, toNumber, category, city } = params;
    const result = await placeOutboundCall({
        logContext: { caseId, providerId, kind: 'provider_application_interview' },
        toNumber,
        dynamicVariables: {
            call_purpose: 'provider_application_interview',
            call_topic: `${category} başvurunuz`,
            case_id: caseId,
            customer_name: providerName,
            category,
            city,
        },
    });
    if (!result.ok)
        return;
    try {
        const db = (0, admin_sdk_1.adminFirestore)();
        await db.collection('crm_cases').doc(caseId).set({
            outboundCallTriggered: true,
            outboundCallAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            outboundCallConversationId: result.conversationId || null,
            source: 'voice_ai_outbound',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        await db.collection('crm_case_activities').doc().set({
            caseId,
            action: 'customer_contacted',
            actorStaffId: 'system',
            actorRole: 'system',
            metadata: { source: 'voice_ai_outbound', kind: 'provider_application_interview' },
            environment: 'live',
            isTestData: false,
            testRunId: null,
            createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    catch (error) {
        console.error('PROVIDER_APPLICATION_INTERVIEW_CASE_LOG_FAILED', {
            caseId,
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
/**
 * "Cleanza Halletsin" lead follow-up call (customer_lead_follow_up.ts) — same
 * Elif agent, 0850 number and 09:00-19:00 rule (placeOutboundCall) as every
 * other automated call. Unlike triggerCustomOutboundCall it writes no
 * crm_cases doc (a lead is not a case) and its instructions are a fixed
 * template: only the canonical service label goes in, never the visitor's
 * free text (name/note) — the form is public, so that text is untrusted.
 */
async function triggerCustomerLeadFollowUpCall(params) {
    const { leadId, toNumber, serviceLabel, attempt } = params;
    const result = await placeOutboundCall({
        logContext: { leadId, kind: 'customer_lead_follow_up', attempt },
        toNumber,
        dynamicVariables: {
            call_purpose: 'custom',
            call_topic: `${serviceLabel} talebiniz`,
            case_id: `lead_${leadId}`,
            customer_name: '',
            custom_instructions: customerLeadFollowUpInstructions(serviceLabel),
        },
    });
    return result.ok ? { ok: true, conversationId: result.conversationId } : { ok: false };
}
/**
 * Usta ad-lead follow-up call (provider_lead_follow_up.ts): a person who filled
 * the usta form but never opened an account. Same agent, number and 09-19 rule
 * as every other call; no crm_cases doc (a lead is not a case). The lead's
 * name and trades are typed on a public form, so they never reach the prompt:
 * the instructions are a fixed template.
 */
async function triggerProviderLeadFollowUpCall(params) {
    const { leadId, toNumber, attempt } = params;
    const result = await placeOutboundCall({
        logContext: { leadId, kind: 'provider_lead_follow_up', attempt },
        toNumber,
        dynamicVariables: {
            call_purpose: 'custom',
            call_topic: 'usta başvurunuz',
            case_id: `provider_lead_${leadId}`,
            customer_name: '',
            custom_instructions: providerLeadFollowUpInstructions(),
        },
    });
    return result.ok ? { ok: true, conversationId: result.conversationId } : { ok: false };
}
/**
 * Script approved by the owner 2026-12-09 ("Metni onaylıyorum"); change it only
 * with a new approval. Claims stay within what is true today (no job/earning promises).
 */
function providerLeadFollowUpInstructions() {
    return [
        "Cleanza'dan arayan yapay zekâ asistanı olduğunu söyle.",
        "Kişinin Cleanza'ya usta olarak başvurduğunu ve başvurusunun alındığını söyle.",
        "Hesap açmak için Play Store'da 'Cleanza' uygulamasını indirip usta girişinden 'Kayıt Ol' demesini, telefon numarası ve SMS koduyla kayıt olabileceğini anlat; şifre ve e-posta gerekmez.",
        'Hesap onayı için kimlik, ikamet ve adli sicil belgesini uygulamadan yüklemesi gerektiğini söyle.',
        'Ustadan üyelik ücreti veya komisyon alınmadığını söyleyebilirsin.',
        'Avize, klima, kombi, beyaz eşya, su arıtma veya batarya gibi ürün satıyorsa, onaydan sonra uygulamadaki Ürünlerim bölümünden ekleyebileceğini, isterse ekibimizin yardım edeceğini söyle.',
        'İş, kazanç, fiyat veya süre sözü verme.',
        'Takıldığı bir şey olursa ekibimizin ayrıca arayacağını söyle.',
        'Kişi böyle bir başvuru yapmadığını söylerse özür dile, bir daha aranmayacağını belirt ve görüşmeyi kibarca bitir.',
    ].join(' ');
}
const CONVERSATION_URL = 'https://api.elevenlabs.io/v1/convai/conversations/';
// A voicemail / operator announcement is transcribed as a "user" turn and the
// SIP call_result still says "answered" (seen live: a secretary service), and
// the agent has no voicemail_detection tool, so the words are all there is.
const MACHINE_PHRASES = [
    'telesekreter',
    'sekreter servisi',
    'sesli mesaj',
    // Not bare "mesajınız": a customer may say "mesajınız geldi" about our SMS.
    'mesajınız kaydedil',
    'mesajınızı bırak',
    'mesaj bırak',
    'sinyal sesi',
    'bip sesi',
    'kayıt süresi',
    'aradığınız kişi',
    'aradığınız numara',
    'aradığınız abone',
    'ulaşılamıyor',
    'cevap veremiyor',
    'kapsama alanı',
];
const GREETING_ONLY_WORDS = ['alo', 'efendim'];
/**
 * True only on positive proof that a person answered AND said something:
 * metadata.phone_call.call_result is "answered" (documented values: answered,
 * voicemail, busy, no_answer, failed) and the transcript holds a real user
 * turn. Everything else, including a shape we don't recognise, is false —
 * owner rule 2026-12-08: "Müşteri kaçırılmayacak!"
 */
function wasCustomerReached(conversation) {
    const body = (conversation ?? {});
    if (body.metadata?.phone_call?.call_result !== 'answered')
        return false;
    if (!Array.isArray(body.transcript))
        return false;
    const said = body.transcript
        .filter((turn) => turn?.role === 'user')
        .map((turn) => text(turn.message).toLocaleLowerCase('tr-TR'));
    if (said.some((line) => MACHINE_PHRASES.some((phrase) => line.includes(phrase))))
        return false;
    // "..." is the platform's silence marker; a bare "alo" is not a conversation.
    return said.some((line) => (line.match(/\p{L}+/gu) ?? []).some((word) => !GREETING_ONLY_WORDS.includes(word)));
}
/**
 * Asks ElevenLabs how an earlier follow-up call went (read-only, no webhook
 * needed). Never throws; a passing failure (timeout, 404, 5xx) counts as not
 * reached.
 */
async function fetchCallResult(leadId, conversationId) {
    try {
        const response = await fetch(`${CONVERSATION_URL}${encodeURIComponent(conversationId)}`, {
            headers: { 'xi-api-key': exports.ELEVENLABS_API_KEY.value() },
            signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) {
            console.error('VOICE_CALL_RESULT_UNAVAILABLE', { leadId, status: response.status });
            return response.status === 401 || response.status === 403 ? 'unreadable' : 'not_reached';
        }
        return wasCustomerReached(await response.json()) ? 'reached' : 'not_reached';
    }
    catch (error) {
        console.error('VOICE_CALL_RESULT_UNAVAILABLE', {
            leadId,
            message: error instanceof Error ? error.message : String(error),
        });
        return 'not_reached';
    }
}
function customerLeadFollowUpInstructions(serviceLabel) {
    return [
        "Cleanza'dan arayan yapay zekâ asistanı olduğunu söyle.",
        `${serviceLabel} talebinin alındığını bildir.`,
        'Uygun keşif/görüşme gününü ve işin temel bilgilerini sor.',
        'Fiyat ve süre sözü verme.',
        'Ekibimizin arayacağını söyle.',
        'Kişi böyle bir talep açmadığını söylerse özür dile, bir daha aranmayacağını belirt ve görüşmeyi kibarca bitir.',
    ].join(' ');
}
