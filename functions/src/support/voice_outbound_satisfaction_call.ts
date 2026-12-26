import { defineSecret } from 'firebase-functions/params';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { normalizePhoneE164 } from '../identity/phone_verification_core';
import { customerCallScript } from './customer_call_script';

/**
 * ElevenLabs outbound-call API key (separate from ELEVENLABS_WEBHOOK_SECRET,
 * which only verifies inbound post-call webhooks). Set with:
 *   firebase functions:secrets:set ELEVENLABS_API_KEY
 */
export const ELEVENLABS_API_KEY = defineSecret('ELEVENLABS_API_KEY');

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

type Json = Record<string, unknown>;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

export function satisfactionCaseId(jobId: string): string {
  return `satisfaction_${jobId}`;
}

export function providerOnboardingCallCaseId(providerId: string): string {
  return `provider_onboarding_call_${providerId}`;
}

// Owner decision 2026-10-13: "bu saatte aramamı olur, bu tür aramalar
// 09.00-19.00 arası olsun" — no automated outbound call, of any kind
// (satisfaction / provider onboarding / support callback / application
// interview), outside business hours. Checked here, in the one function
// every call type already funnels through, rather than in each trigger.
// No exception: the 05:00-22:00 first call of 2026-12-10 ended 2026-12-24.
export function isWithinIstanbulBusinessHours(date: Date = new Date()): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Istanbul',
      hour: 'numeric',
      hour12: false,
    }).format(date),
  );
  return hour >= 9 && hour < 19;
}

/**
 * The agent's own opening ("Merhaba {{customer_name}}, ben Elif, ...") with the
 * name left out, for calls that have no name to say. Lead calls send an empty
 * customer_name on purpose (a public form's text never reaches the agent), and
 * the agent's version then opens with "Merhaba , ben Elif". Same wording as the
 * agent's first message in ElevenLabs, name removed; undefined when there is a
 * name, so the agent's own sentence is used.
 */
export function namelessFirstMessage(dynamicVariables: Record<string, string>): string | undefined {
  if (text(dynamicVariables.customer_name)) return undefined;
  const topic = text(dynamicVariables.call_topic);
  const intro = "Merhaba, ben Elif, Cleanza'dan AI asistanınızım.";
  return topic
    ? `${intro} ${topic} hakkında bir dakikanızı alabilir miyim?`
    : `${intro} Bir dakikanızı alabilir miyim?`;
}

/**
 * Shared low-level placer for both the satisfaction call and the provider
 * onboarding-reminder call below — same agent ("Elif"), same 0850 number;
 * the two calls only differ in which dynamic variables they pass, and
 * Elif's own prompt branches on `call_purpose` to decide what to say.
 * Never throws — callers are fire-and-forget from a cron/trigger and must
 * never fail the caller's own flow.
 */
async function placeOutboundCall(params: {
  logContext: Json;
  toNumber: string;
  dynamicVariables: Record<string, string>;
  /**
   * Replaces the agent's own opening sentence for this call. Works only while
   * the agent allows the "first message" override (ElevenLabs > agent >
   * Security). When it is not given and the call has no name to say, the
   * agent's opening without the name is sent instead (namelessFirstMessage).
   */
  firstMessage?: string;
}): Promise<{ ok: true; conversationId: string } | { ok: false }> {
  const { logContext, toNumber, dynamicVariables } = params;
  const firstMessage = params.firstMessage || namelessFirstMessage(dynamicVariables);
  try {
    if (!isWithinIstanbulBusinessHours()) {
      console.log('VOICE_OUTBOUND_CALL_SKIPPED_OFF_HOURS', logContext);
      return { ok: false };
    }
    const db = adminFirestore();
    const configSnap = await db.collection('system_settings').doc('voiceOutboundConfig').get();
    const config = configSnap.data() ?? {};
    if (config.enabled === false) return { ok: false };

    const agentId = text(config.agentId) || DEFAULT_AGENT_ID;
    const agentPhoneNumberId = text(config.agentPhoneNumberId) || DEFAULT_AGENT_PHONE_NUMBER_ID;

    const response = await fetch(OUTBOUND_CALL_URL, {
      method: 'POST',
      headers: {
        'xi-api-key': ELEVENLABS_API_KEY.value(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        agent_id: agentId,
        agent_phone_number_id: agentPhoneNumberId,
        to_number: toNumber,
        conversation_initiation_client_data: {
          dynamic_variables: dynamicVariables,
          ...(firstMessage
            ? { conversation_config_override: { agent: { first_message: firstMessage } } }
            : {}),
        },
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

    const result = (await response.json().catch(() => ({}))) as Json;
    const conversationId = text(result.conversation_id);
    console.log('VOICE_OUTBOUND_CALL_PLACED', { ...logContext, conversationId });
    return { ok: true, conversationId };
  } catch (error) {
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
export async function triggerSatisfactionCall(params: {
  jobId: string;
  customerId: string;
  job: Json;
}): Promise<void> {
  const { jobId, customerId, job } = params;
  try {
    const db = adminFirestore();
    const configSnap = await db.collection('system_settings').doc('voiceOutboundConfig').get();
    const config = configSnap.data() ?? {};
    // No doc yet = on by default (owner decision 2026-10-10: ship it).
    // An explicit doc can still turn it off or repoint it without a redeploy.
    if (config.enabled === false) return;

    const agentId = text(config.agentId) || DEFAULT_AGENT_ID;
    const agentPhoneNumberId = text(config.agentPhoneNumberId) || DEFAULT_AGENT_PHONE_NUMBER_ID;

    const userSnap = await db.collection('users').doc(customerId).get();
    const user = userSnap.data() ?? {};
    const toNumber = normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber);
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
    if (!result.ok) return;

    await db.collection('crm_cases').doc(satisfactionCaseId(jobId)).set(
      {
        outboundCallTriggered: true,
        outboundCallAt: adminFieldValue().serverTimestamp(),
        outboundCallConversationId: result.conversationId || null,
      },
      { merge: true },
    );
  } catch (error) {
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
export async function triggerProviderOnboardingCall(params: {
  providerId: string;
  providerName: string;
  toNumber: string;
  missingDocumentsText: string;
}): Promise<void> {
  const { providerId, providerName, toNumber, missingDocumentsText } = params;
  const result = await placeOutboundCall({
    logContext: { providerId, kind: 'provider_onboarding' },
    toNumber,
    dynamicVariables: {
      call_purpose: 'provider_onboarding',
      call_topic: 'usta başvurunuz',
      case_id: providerOnboardingCallCaseId(providerId),
      customer_name: providerName,
      missing_documents: missingDocumentsText,
    },
  });
  if (!result.ok) return;
  await recordProviderOnboardingCall({
    providerId,
    providerName,
    missingDocumentsText,
    conversationId: result.conversationId,
  });
}

/**
 * Application follow-up call to an usta (only through provider_outreach.ts,
 * which applies the calling rules first). Uses the agent's `custom` purpose so
 * the owner-approved script drives the talk without editing the agent prompt.
 * `call_topic` stays a short phrase because the agent reads it aloud in its
 * first sentence; the script goes only in `custom_instructions`. Same
 * provider_onboarding_call CRM case as triggerProviderOnboardingCall.
 */
export async function triggerProviderApplicationFollowUpCall(params: {
  providerId: string;
  providerName: string;
  toNumber: string;
  instructions: string;
  spokenTopic: string;
  missingDocumentsText: string;
}): Promise<{ ok: boolean; conversationId?: string }> {
  const { providerId, providerName, toNumber, instructions, spokenTopic, missingDocumentsText } = params;
  const result = await placeOutboundCall({
    logContext: { providerId, kind: 'provider_application_follow_up' },
    toNumber,
    dynamicVariables: {
      call_purpose: 'custom',
      call_topic: spokenTopic,
      case_id: providerOnboardingCallCaseId(providerId),
      customer_name: providerName,
      custom_instructions: instructions,
    },
  });
  if (!result.ok) return { ok: false };
  await recordProviderOnboardingCall({
    providerId,
    providerName,
    missingDocumentsText,
    conversationId: result.conversationId,
  });
  return { ok: true, conversationId: result.conversationId };
}

// Spoken names, keyed by the ids in provider_onboarding_nurture.ts ALWAYS_REQUIRED_DOCS.
const SPOKEN_DOCUMENT_NAMES: Array<[string, string]> = [
  ['identity_document', 'kimlik kartının fotoğrafı'],
  ['residence_address_document', 'ikamet belgesi'],
  ['criminal_record_document', 'adli sicil kaydı'],
];

/**
 * The full sentence the owner approved 2026-12-10 ("Evet, bu metinle").
 * NOT IN USE: its promise that customers and other ustas cannot see the
 * documents is not true while the download links sit on the `users` doc that
 * any signed-in user can read for an approved usta. Use it again only after
 * that is fixed.
 */
export const FULL_DOCUMENT_PRIVACY_SENTENCE =
  "Belgeleriniz yalnız Cleanza'nın doğrulama ekibince görülür; müşterilere ve diğer ustalara gösterilmez, " +
  'sadece kimlik ve güvenlik doğrulaması için kullanılır. İsterseniz önce uygulamada bölgenizdeki işlere bakın, ' +
  'teklif vermek istediğinizde belgelerinizi yükleyin.';

/** The same sentence without that promise; Elif says it word for word wherever a call asks for documents. */
export const DOCUMENT_PRIVACY_SENTENCE =
  'Belgeleriniz sadece kimlik ve güvenlik doğrulaması için kullanılır. İsterseniz önce uygulamada bölgenizdeki ' +
  'işlere bakın, teklif vermek istediğinizde belgelerinizi yükleyin.';
const DOCUMENT_PRIVACY_INSTRUCTION = `Belge güvenliğini şu cümleyle aynen anlat: "${DOCUMENT_PRIVACY_SENTENCE}"`;

/**
 * Owner 2026-12-26: Elif calls every ad lead first; the owner talks only to the
 * people who insist. This sentence is how she hands one over, and
 * voice_handoff.ts looks for it in the transcript to open the owner's case:
 * change both together.
 */
export const HANDOFF_SENTENCE = 'Yetkilimiz sizi arayacak.';
export const HANDOFF_INSTRUCTION =
  'Kişi yetkiliyle ya da gerçek bir insanla görüşmekte ısrar ederse veya sorununu çözemediğini görürsen ' +
  `şu cümleyi aynen söyle: "${HANDOFF_SENTENCE}" Gün ve saat sözü verme; bu cümleyi başka durumda söyleme.`;

/**
 * Script approved by the owner 2026-12-09, upload/product locations corrected
 * with their approval 2026-12-10 (an usta could not find the upload screen);
 * change it only with a new approval. The quoted names are the app's own labels.
 * Only the document list follows the usta (what is still missing), plus the
 * short opening for someone who has not picked category/city yet.
 */
export function providerApplicationFollowUpInstructions(params: {
  needsInterview: boolean;
  missingDocumentIds: string[];
}): string {
  const missing = SPOKEN_DOCUMENT_NAMES.filter(([id]) => params.missingDocumentIds.includes(id));
  const names = missing.map(([, name]) => name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} ve ${names[names.length - 1]}` : names[0];
  const needsEDevlet = missing.some(([id]) => id !== 'identity_document');
  return [
    params.needsInterview
      ? 'Önce uygulamayı açıp hizmet kategorisini ve şehrini seçmesi gerektiğini kısaca söyle.'
      : '',
    'Usta başvurusu takip araması.',
    "Ustaya Cleanza'ya başvurduğu için teşekkür et.",
    names.length > 0
      ? "Başvurusunun onaylanması için uygulamaya girince ana ekrandaki 'Belgelerimi Yükle' butonundan " +
        `${['bir', 'iki', 'üç'][names.length - 1]} belge yüklemesi gerektiğini söyle: ${list}. ` +
        "Hesap menüsündeki 'Sözleşmelerim ve Belgelerim' bölümü değil."
      : '',
    names.length > 0 ? DOCUMENT_PRIVACY_INSTRUCTION : '',
    needsEDevlet ? "İkamet ve adli sicil e-Devlet'ten ücretsiz alınır." : '',
    'Belgeler yüklenince ekibimiz hızlıca inceler; onaylanınca bölgesindeki işleri görüp teklif verebilir.',
    'Ayrıca montajını yapabileceği ürünler satıyorsa (avize, TV askı, korniş, klima, kombi, su arıtma, batarya gibi) onaydan sonra sağ üstteki hesap menüsündeki \'Ürünlerim (Montaj Dahil Satış)\' bölümünden fiyatı ve montaj ücretiyle ekleyebileceğini söyle.',
    'Ustadan üyelik ya da başvuru ücreti alınmadığını söyleyebilirsin.',
    'Belge yüklemede zorlanırsa yardım isteyip istemediğini sor ve not al.',
    HANDOFF_INSTRUCTION,
    'Kısa ve kibar ol, baskı yapma.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** CRM trail for an onboarding call: one case per usta + an activity per call. Never throws. */
async function recordProviderOnboardingCall(params: {
  providerId: string;
  providerName: string;
  missingDocumentsText: string;
  conversationId: string;
}): Promise<void> {
  const { providerId, providerName, missingDocumentsText, conversationId } = params;
  const caseId = providerOnboardingCallCaseId(providerId);
  try {
    const db = adminFirestore();
    const caseRef = db.collection('crm_cases').doc(caseId);
    const caseSnap = await caseRef.get();
    if (!caseSnap.exists) {
      // Lazy import: crm_workspace.ts imports ELEVENLABS_API_KEY from this file,
      // so a top-level import here would create a load-order-dependent circular
      // require that leaves one side's exports undefined (observed 2026-10-12).
      const { nextCaseNumber } = await import('../admin/crm_workspace');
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
        createdAt: adminFieldValue().serverTimestamp(),
        updatedAt: adminFieldValue().serverTimestamp(),
        resolvedAt: null,
        resolutionCode: null,
        isLocked: false,
      });
    }
    await caseRef.set(
      {
        outboundCallTriggered: true,
        outboundCallAt: adminFieldValue().serverTimestamp(),
        outboundCallConversationId: conversationId || null,
        updatedAt: adminFieldValue().serverTimestamp(),
      },
      { merge: true },
    );
    await db.collection('crm_case_activities').doc().set({
      caseId: caseRef.id,
      action: 'customer_contacted',
      actorStaffId: 'system',
      actorRole: 'system',
      // The case keeps only the latest conversation id; each call keeps its own here.
      metadata: { source: 'voice_ai_outbound', kind: 'provider_onboarding', conversationId: conversationId || null },
      environment: 'live',
      isTestData: false,
      testRunId: null,
      createdAt: adminFieldValue().serverTimestamp(),
    });
  } catch (error) {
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
export async function triggerCustomerSupportCallbackCall(params: {
  caseId: string;
  customerId: string;
  customerName: string;
  toNumber: string;
  subject: string;
  categoryLabel: string;
}): Promise<void> {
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
  if (!result.ok) return;

  try {
    const db = adminFirestore();
    await db.collection('crm_cases').doc(caseId).set(
      {
        outboundCallTriggered: true,
        outboundCallAt: adminFieldValue().serverTimestamp(),
        outboundCallConversationId: result.conversationId || null,
        source: 'voice_ai_outbound',
        updatedAt: adminFieldValue().serverTimestamp(),
      },
      { merge: true },
    );
    await db.collection('crm_case_activities').doc().set({
      caseId,
      action: 'customer_contacted',
      actorStaffId: 'system',
      actorRole: 'system',
      metadata: { source: 'voice_ai_outbound', kind: 'customer_support_callback' },
      environment: 'live',
      isTestData: false,
      testRunId: null,
      createdAt: adminFieldValue().serverTimestamp(),
    });
  } catch (error) {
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
export const CUSTOM_CALL_TOPIC_MAX_CHARS = 60;
export const DEFAULT_CUSTOM_CALL_TOPIC = 'Cleanza ile ilgili kısa bir konu';

/**
 * The agent says `call_topic` ALOUD in its first sentence ("… hakkında bir
 * dakikanızı alabilir miyim?"), so it must never be cut from the instructions:
 * until 2026-12-10 it was, and Elif read the staff script to the person called.
 */
export function customCallVariables(params: {
  caseId: string;
  targetName: string;
  topic: string;
  callTopic?: string;
}): Record<string, string> {
  return {
    call_purpose: 'custom',
    call_topic: text(params.callTopic).slice(0, CUSTOM_CALL_TOPIC_MAX_CHARS) || DEFAULT_CUSTOM_CALL_TOPIC,
    case_id: params.caseId,
    customer_name: params.targetName,
    custom_instructions: params.topic,
  };
}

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
export async function triggerCustomOutboundCall(params: {
  caseId: string;
  targetName: string;
  toNumber: string;
  topic: string;
  callTopic?: string;
  /** An approved opening sentence said instead of the agent's own. */
  firstMessage?: string;
}): Promise<{ ok: boolean; conversationId?: string }> {
  const { caseId, toNumber } = params;
  const result = await placeOutboundCall({
    logContext: { caseId, kind: 'custom' },
    toNumber,
    dynamicVariables: customCallVariables(params),
    firstMessage: params.firstMessage,
  });
  if (!result.ok) return { ok: false };

  try {
    const db = adminFirestore();
    await db.collection('crm_cases').doc(caseId).set(
      {
        outboundCallTriggered: true,
        outboundCallAt: adminFieldValue().serverTimestamp(),
        outboundCallConversationId: result.conversationId || null,
        updatedAt: adminFieldValue().serverTimestamp(),
      },
      { merge: true },
    );
    await db.collection('crm_case_activities').doc().set({
      caseId,
      action: 'customer_contacted',
      actorStaffId: 'system',
      actorRole: 'system',
      metadata: { source: 'voice_ai_outbound', kind: 'custom' },
      environment: 'live',
      isTestData: false,
      testRunId: null,
      createdAt: adminFieldValue().serverTimestamp(),
    });
  } catch (error) {
    console.error('CUSTOM_AI_CALL_CASE_LOG_FAILED', {
      caseId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
  return { ok: true, conversationId: result.conversationId };
}

export async function triggerProviderApplicationInterviewCall(params: {
  caseId: string;
  providerId: string;
  providerName: string;
  toNumber: string;
  category: string;
  city: string;
}): Promise<void> {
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
  if (!result.ok) return;

  try {
    const db = adminFirestore();
    await db.collection('crm_cases').doc(caseId).set(
      {
        outboundCallTriggered: true,
        outboundCallAt: adminFieldValue().serverTimestamp(),
        outboundCallConversationId: result.conversationId || null,
        source: 'voice_ai_outbound',
        updatedAt: adminFieldValue().serverTimestamp(),
      },
      { merge: true },
    );
    await db.collection('crm_case_activities').doc().set({
      caseId,
      action: 'customer_contacted',
      actorStaffId: 'system',
      actorRole: 'system',
      metadata: { source: 'voice_ai_outbound', kind: 'provider_application_interview' },
      environment: 'live',
      isTestData: false,
      testRunId: null,
      createdAt: adminFieldValue().serverTimestamp(),
    });
  } catch (error) {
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
export async function triggerCustomerLeadFollowUpCall(params: {
  leadId: string;
  toNumber: string;
  serviceLabel: string;
  attempt: number;
  /** The request link is switched on: Elif announces the SMS (customer_request_link.ts). */
  withLink: boolean;
}): Promise<{ ok: boolean; conversationId?: string }> {
  const { leadId, toNumber, serviceLabel, attempt, withLink } = params;
  const result = await placeOutboundCall({
    logContext: { leadId, kind: 'customer_lead_follow_up', attempt },
    toNumber,
    dynamicVariables: {
      call_purpose: 'custom',
      call_topic: `${serviceLabel} talebiniz`,
      case_id: `lead_${leadId}`,
      customer_name: '',
      custom_instructions: customerLeadFollowUpInstructions(serviceLabel, withLink),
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
export async function triggerProviderLeadFollowUpCall(params: {
  leadId: string;
  toNumber: string;
  attempt: number;
  /** The sign-up link SMS of this application has actually left. */
  smsSent: boolean;
}): Promise<{ ok: boolean; conversationId?: string }> {
  const { leadId, toNumber, attempt } = params;
  const result = await placeOutboundCall({
    logContext: { leadId, kind: 'provider_lead_follow_up', attempt },
    toNumber,
    dynamicVariables: {
      call_purpose: 'custom',
      call_topic: 'usta başvurunuz',
      case_id: `provider_lead_${leadId}`,
      customer_name: '',
      custom_instructions: providerLeadFollowUpInstructions(params.smsSent),
    },
  });
  return result.ok ? { ok: true, conversationId: result.conversationId } : { ok: false };
}

/**
 * For someone who applied and has not finished signing up. Script approved by the
 * owner 2026-12-09; the sign-up steps were replaced with their approval
 * 2026-12-10 ("Evet, onaylıyorum"). Change it only with a new approval. The
 * "we will send" line for an SMS that has not left: approved 2026-12-11. No
 * claim about commission anywhere (owner, 2026-12-11): product sales are
 * billed a monthly commission. The product question is asked of every
 * applicant, not only when they bring it up: approved 2026-12-11 ("Önce Elif
 * sorusu") to find ustas who will list products.
 * Claims stay within what is true today (no job/earning promises).
 */
export function providerLeadFollowUpInstructions(smsSent: boolean): string {
  return [
    'Açılışta kendini tanıttın; kendini ya da yapay zekâ olduğunu tekrar anlatma.',
    "Kişinin Cleanza'ya usta olarak başvurduğunu ve başvurusunun alındığını söyle.",
    smsSent
      ? 'Usta başvurusu için ona bir SMS gönderdiğimizi söyle.'
      : 'Usta başvurusu için ona SMS ile bir bağlantı göndereceğimizi söyle.',
    "SMS'teki linke tıklayıp e-posta adresini yazması ve şifresini oluşturması gerektiğini, böylece hesabının hemen açılacağını söyle.",
    'Sonra uygulamadan bölgesindeki işleri görebileceğini söyle.',
    'Hesap onayı için kimlik, ikamet ve adli sicil belgesini uygulamadan yüklemesi gerektiğini söyle.',
    DOCUMENT_PRIVACY_INSTRUCTION,
    'Ustadan üyelik ya da başvuru ücreti alınmadığını söyleyebilirsin.',
    'Avize, klima, kombi, beyaz eşya, su arıtma veya batarya gibi ürün satıp satmadığını sor.',
    'Satıyorsa, onaydan sonra uygulamadaki Ürünlerim bölümünden ürünlerini montaj fiyatıyla ekleyebileceğini ve ekibimizin yüklemede yardım edeceğini söyle.',
    'İş, kazanç, fiyat veya süre sözü verme.',
    HANDOFF_INSTRUCTION,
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
export function wasCustomerReached(conversation: unknown): boolean {
  const body = (conversation ?? {}) as {
    metadata?: { phone_call?: { call_result?: unknown } | null } | null;
    transcript?: unknown;
  };
  if (body.metadata?.phone_call?.call_result !== 'answered') return false;
  if (!Array.isArray(body.transcript)) return false;
  const said = body.transcript
    .filter((turn: Json) => turn?.role === 'user')
    .map((turn: Json) => text(turn.message).toLocaleLowerCase('tr-TR'));
  if (said.some((line) => MACHINE_PHRASES.some((phrase) => line.includes(phrase)))) return false;
  // "..." is the platform's silence marker; a bare "alo" is not a conversation.
  return said.some((line) =>
    (line.match(/\p{L}+/gu) ?? []).some((word) => !GREETING_ONLY_WORDS.includes(word)),
  );
}

export type UstaCallReport = {
  outcome: 'reached' | 'hung_up' | 'busy' | 'no_answer';
  /** What the usta said, lower-cased; machine announcements excluded. */
  userLines: string[];
  /** What Elif got to say before being cut off, lower-cased. */
  agentLines: string[];
  phone: string;
};

/**
 * Outcome of an usta call. "Reached" means they actually said something (at
 * least one user message that is not silence or a voicemail announcement).
 * null while ElevenLabs is still working on the conversation.
 */
export function parseUstaCall(conversation: unknown): UstaCallReport | null {
  const body = (conversation ?? {}) as {
    status?: unknown;
    metadata?: { phone_call?: { call_result?: unknown; external_number?: unknown } | null } | null;
    transcript?: unknown;
  };
  if (['initiated', 'in-progress', 'processing'].includes(text(body.status))) return null;
  const callResult = text(body.metadata?.phone_call?.call_result);
  const userLines = (Array.isArray(body.transcript) ? body.transcript : [])
    .filter((turn: Json) => turn?.role === 'user')
    .map((turn: Json) => text(turn.message).toLocaleLowerCase('tr-TR'))
    .filter((line) => /\p{L}/u.test(line) && !MACHINE_PHRASES.some((phrase) => line.includes(phrase)));
  const agentLines = (Array.isArray(body.transcript) ? body.transcript : [])
    .filter((turn: Json) => turn?.role === 'agent')
    .map((turn: Json) => text(turn.message).toLocaleLowerCase('tr-TR'))
    .filter((line) => line.length > 0);
  const outcome =
    callResult === 'voicemail'
      ? 'no_answer'
      : userLines.length > 0
        ? 'reached'
        : callResult === 'busy'
          ? 'busy'
          : callResult === 'answered'
            ? 'hung_up'
            : 'no_answer';
  return { outcome, userLines, agentLines, phone: text(body.metadata?.phone_call?.external_number) };
}

/**
 * What the agent's "data collection" fields say about a call, by field id
 * (analysis.data_collection_results.<id>.value). A field the agent does not
 * have, or could not fill, is simply absent or null: never guess it.
 */
export type CallAnswers = Record<string, unknown>;

export function parseCallAnswers(conversation: unknown): CallAnswers {
  const results = (conversation as { analysis?: { data_collection_results?: unknown } | null } | null)?.analysis
    ?.data_collection_results;
  const answers: CallAnswers = {};
  if (!results || typeof results !== 'object') return answers;
  for (const [id, entry] of Object.entries(results as Json)) {
    answers[id] = (entry as Json | null)?.value ?? null;
  }
  return answers;
}

/** Never throws. 'unreadable' = API key refused; null = not available (yet). */
export async function fetchCallWithAnswers(
  conversationId: string,
): Promise<{ report: UstaCallReport; answers: CallAnswers } | 'unreadable' | null> {
  try {
    const response = await fetch(`${CONVERSATION_URL}${encodeURIComponent(conversationId)}`, {
      headers: { 'xi-api-key': ELEVENLABS_API_KEY.value() },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error('VOICE_CALL_RESULT_UNAVAILABLE', { conversationId, status: response.status });
      return response.status === 401 || response.status === 403 ? 'unreadable' : null;
    }
    const body = await response.json();
    const report = parseUstaCall(body);
    return report ? { report, answers: parseCallAnswers(body) } : null;
  } catch (error) {
    console.error('VOICE_CALL_RESULT_UNAVAILABLE', {
      conversationId,
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/** Never throws. 'unreadable' = API key refused; null = not available (yet). */
export async function fetchUstaCall(conversationId: string): Promise<UstaCallReport | 'unreadable' | null> {
  const call = await fetchCallWithAnswers(conversationId);
  return call && call !== 'unreadable' ? call.report : call;
}

/** `unreadable` = our API key may not read results at all (HTTP 401/403). */
export type CallResult = 'reached' | 'not_reached' | 'unreadable';

/**
 * Asks ElevenLabs how an earlier follow-up call went (read-only, no webhook
 * needed). Never throws; a passing failure (timeout, 404, 5xx) counts as not
 * reached.
 */
export async function fetchCallResult(leadId: string, conversationId: string): Promise<CallResult> {
  try {
    const response = await fetch(`${CONVERSATION_URL}${encodeURIComponent(conversationId)}`, {
      headers: { 'xi-api-key': ELEVENLABS_API_KEY.value() },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error('VOICE_CALL_RESULT_UNAVAILABLE', { leadId, status: response.status });
      return response.status === 401 || response.status === 403 ? 'unreadable' : 'not_reached';
    }
    return wasCustomerReached(await response.json()) ? 'reached' : 'not_reached';
  } catch (error) {
    console.error('VOICE_CALL_RESULT_UNAVAILABLE', {
      leadId,
      message: error instanceof Error ? error.message : String(error),
    });
    return 'not_reached';
  }
}

export function customerLeadFollowUpInstructions(serviceLabel: string, withLink = false): string {
  return [
    ...customerCallScript(serviceLabel, withLink),
    HANDOFF_INSTRUCTION,
    'Kişi böyle bir talep açmadığını söylerse özür dile, bir daha aranmayacağını belirt ve görüşmeyi kibarca bitir.',
  ].join(' ');
}
