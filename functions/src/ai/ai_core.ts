/**
 * Phase 18 — AI governance, sanitization, moderation and policy engine.
 * Deterministic, explainable assistance — no opaque external ML in sandbox path.
 */
export const AI_PROMPT_VERSION = 'ai-v18-1';
export const AI_MODEL_POLICY = 'cleanza-policy-v1';
export const AI_CIRCUIT_BREAKER_THRESHOLD = 5;

export type ActorType = 'customer' | 'provider' | 'agent' | 'system';
export type RiskLevel = 'clear' | 'low' | 'medium' | 'high' | 'critical';
export type ModerationAction =
  | 'allow'
  | 'allow_with_warning'
  | 'redact_sensitive_part'
  | 'hold_for_review'
  | 'block_message'
  | 'create_urgent_case'
  | 'create_security_event';

export type Environment = 'sandbox' | 'live';

export const CUSTOMER_AI_FALLBACK_TR =
  'Akıllı asistan şu anda kullanılamıyor. Hizmet talebinizi standart form üzerinden oluşturabilirsiniz.';

const SENSITIVE_FIELD_PATTERNS = [
  /phone/i,
  /email/i,
  /iban/i,
  /tax/i,
  /identity/i,
  /submerchant/i,
  /card/i,
  /password/i,
  /token/i,
  /secret/i,
  /internalnotes/i,
  /fraud/i,
  /homeaddress/i,
  /fulladdress/i,
];

const PHONE_PATTERNS = [
  /\b0?\s*5\d{2}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g,
  /\b\+90[\s.-]?5\d{2}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/gi,
  /\b(sıfır|sifir|beş|bes|üç|uc|dokuz)\s*(yüz|yuz)?\s*(otuz|kırk|elli)?/gi,
];

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const IBAN_PATTERN = /\bTR\d{2}\s?\d{4}\s?\d{4}\s?\d{4}\s?\d{4}\s?\d{4}\s?\d{2}\b/gi;
// No `/g` flag on these: they're only ever used with `.test()` below, never
// `.exec()`/`.matchAll()`. A `g`-flagged RegExp keeps `lastIndex` on the
// object itself, so repeated `.test()` calls on these shared module-level
// patterns advance state across unrelated messages and can silently skip a
// real match on a later call.
const BYPASS_PATTERNS = [
  /whatsapp|watsap|wp\s*den|numaram[ıi]|telefonum|instagram|telegram|iban|havale|elden\s*öde|cleanza\s*d[ıi][şs]/i,
  /platform\s*d[ıi][şs][ıi]/i,
];

// `oldur` (diacritic-less fallback for "öldür") has no word boundary, so it also
// matched ordinary verb stems like "doldur-" (fill out) and "soldur-" (fade) —
// e.g. "tüm profilimi doldurdum" was flagged as a critical threat. The negative
// lookbehind keeps it matching "oldururum" at a word start (no preceding letter)
// without matching inside a longer word.
// `şiddet(li)`/`siddet(li)` excludes the adjectival "şiddetli" ("şiddetli yağmur",
// "şiddetli su kaçağı") — common, benign home-services language — while still
// catching bare "şiddet". `tehdit` excludes the explicit negation "tehdit değil".
const THREAT_PATTERNS = [
  /öldür|(?<![a-zçğıöşüA-ZÇĞIİÖŞÜ])oldur|vururum|yakarım|yakarız|tehdit(?!\s*değil)|şiddet(?!li)|siddet(?!li)|tecavüz|tecavuz/i,
];

export function text(value: unknown): string {
  return String(value ?? '').trim();
}

export function sanitizeForAi(
  input: Record<string, unknown>,
  purpose: string,
): { sanitized: Record<string, unknown>; removedFieldGroups: string[] } {
  const removed = new Set<string>();
  const walk = (obj: Record<string, unknown>, path = ''): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      const fullKey = path ? `${path}.${key}` : key;
      if (SENSITIVE_FIELD_PATTERNS.some((p) => p.test(key))) {
        removed.add(key);
        continue;
      }
      if (purpose !== 'agent_copilot_internal' && /internalnotes|private/i.test(key)) {
        removed.add('private_notes');
        continue;
      }
      if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
        out[key] = walk(value as Record<string, unknown>, fullKey);
      } else if (typeof value === 'string') {
        out[key] = redactSensitiveFragments(value).text;
      } else {
        out[key] = value;
      }
    }
    return out;
  };
  return { sanitized: walk(input), removedFieldGroups: [...removed] };
}

export function redactSensitiveFragments(raw: string): {
  text: string;
  hits: string[];
} {
  const hits: string[] = [];
  let textOut = raw;
  const apply = (pattern: RegExp, label: string) => {
    if (pattern.test(textOut)) hits.push(label);
    textOut = textOut.replace(pattern, '[gizlendi]');
  };
  apply(PHONE_PATTERNS[0], 'phone');
  apply(PHONE_PATTERNS[1], 'phone_intl');
  apply(EMAIL_PATTERN, 'email');
  apply(IBAN_PATTERN, 'iban');
  return { text: textOut, hits };
}

export function moderatePlatformText(message: string): {
  riskLevel: RiskLevel;
  action: ModerationAction;
  redactedText: string;
  reasons: string[];
  deterministicHits: string[];
  requiresUrgentCase: boolean;
} {
  const reasons: string[] = [];
  const deterministicHits: string[] = [];
  let riskLevel: RiskLevel = 'clear';
  let action: ModerationAction = 'allow';

  const redacted = redactSensitiveFragments(message);
  if (redacted.hits.includes('phone') || redacted.hits.includes('phone_intl')) {
    deterministicHits.push('phone');
    riskLevel = 'medium';
    action = 'redact_sensitive_part';
    reasons.push('phone_detected');
  }
  if (redacted.hits.includes('email')) {
    deterministicHits.push('email');
    riskLevel = riskLevel === 'clear' ? 'medium' : riskLevel;
    action = 'redact_sensitive_part';
    reasons.push('email_detected');
  }
  if (redacted.hits.includes('iban')) {
    deterministicHits.push('iban');
    riskLevel = 'high';
    action = 'hold_for_review';
    reasons.push('iban_detected');
  }

  for (const pattern of BYPASS_PATTERNS) {
    if (pattern.test(message)) {
      deterministicHits.push('platform_bypass');
      riskLevel = 'high';
      action = 'block_message';
      reasons.push('platform_bypass');
      break;
    }
  }

  for (const pattern of THREAT_PATTERNS) {
    if (pattern.test(message)) {
      deterministicHits.push('threat');
      riskLevel = 'critical';
      action = 'create_urgent_case';
      reasons.push('threat_detected');
      break;
    }
  }

  if (riskLevel === 'clear' && deterministicHits.length === 0) {
    return {
      riskLevel: 'clear',
      action: 'allow',
      redactedText: message,
      reasons: [],
      deterministicHits: [],
      requiresUrgentCase: false,
    };
  }

  return {
    riskLevel,
    action,
    redactedText: redacted.text,
    reasons,
    deterministicHits,
    requiresUrgentCase: riskLevel === 'critical',
  };
}

export type CustomerDraft = {
  category: string;
  subcategory: string;
  customerDescription: string;
  scopeAttributes: Record<string, unknown>;
  urgency: string;
  safetyFlags: string[];
  mediaRequired: boolean;
  discoveryRequired: boolean;
  estimatedDurationBand: string;
  priceRangeReference: string | null;
  preferredSchedule: Record<string, unknown> | null;
  serviceCity: string;
  serviceDistrict: string;
  missingFields: string[];
  confidence: number;
  isBindingPrice: false;
};

export function classifyCustomerIntent(description: string): {
  intent: string;
  category: string;
  subcategory: string;
  confidence: number;
} {
  const d = description.toLocaleLowerCase('tr-TR');
  const rules: Array<{ category: string; subcategory: string; confidence: number; pattern: RegExp }> = [
    { category: 'Su Tesisatı', subcategory: 'plumbing', confidence: 0.88, pattern: /musluk|tesisat|su kaç|kaçırıyor|tıkanık|gider|klozet|rezervuar|petek|boru|sızıntı/i },
    { category: 'Boya/Badana', subcategory: 'genel', confidence: 0.85, pattern: /boya|badana|duvar boya|tavan boya|astar/i },
    { category: 'İlaçlama / Haşere', subcategory: 'pest', confidence: 0.9, pattern: /hamam\s*böceği|hamamböceği|karınca|\bfare\b|kemirgen|tahtakurusu|pire|kene|sivrisinek|sinek|güve|\beşek\s*arısı\b|\barı\b|haşere|ilaçlama|böcek|dezenfeksiyon/i },
    { category: 'Elektrik', subcategory: 'genel', confidence: 0.86, pattern: /elektrik|priz|sigorta|aydınlatma|ampul|kablo|kısa devre/i },
    { category: 'Kombi ve Klima', subcategory: 'hvac', confidence: 0.84, pattern: /klima|kombi|petek temiz|kalorifer|havalandırma|gaz kaç|soğutma|ısıtma/i },
    { category: 'Beyaz Eşya', subcategory: 'appliance', confidence: 0.83, pattern: /beyaz eşya|bulaşık mak|çamaşır mak|buzdolabı|fırın|kurutma|ankastre/i },
    { category: 'Montaj', subcategory: 'install', confidence: 0.8, pattern: /montaj|asma|duvar montaj|tv montaj|dolap montaj|raf montaj/i },
    { category: 'Tadilat', subcategory: 'renovation', confidence: 0.82, pattern: /tadilat|yenileme|mutfak revizyon|banyo revizyon|alçı|sıva|fayans|seramik/i },
    { category: 'Peyzaj', subcategory: 'landscape', confidence: 0.8, pattern: /peyzaj|bahçe|çim|ağaç|budama|sulama|çit|havuz temiz/i },
    { category: 'Kapı/Pencere', subcategory: 'door_window', confidence: 0.79, pattern: /kapı|pencere|cam değ|kilit|sineklik|panjur|jaluzi/i },
    { category: 'Periyodik Bakım', subcategory: 'periodic', confidence: 0.78, pattern: /periyodik|bakım plan|sözleşmeli bakım|düzenli bakım|yıllık bakım/i },
    { category: 'Temizlik', subcategory: 'ev', confidence: 0.77, pattern: /temizli|temizlik|temizle|halı yıka|koltuk yıka|cam temiz|detaylı temiz/i },
  ];
  for (const rule of rules) {
    if (rule.pattern.test(d)) {
      return { intent: 'service_request', category: rule.category, subcategory: rule.subcategory, confidence: rule.confidence };
    }
  }
  if (/garanti|şikayet|sikayet|sorun/.test(d)) {
    return { intent: 'post_job_claim', category: '', subcategory: '', confidence: 0.7 };
  }
  if (/iptal|ertele|yeniden plan/.test(d)) {
    return { intent: 'reschedule_guidance', category: '', subcategory: '', confidence: 0.75 };
  }
  return { intent: 'ambiguous', category: '', subcategory: '', confidence: 0.35 };
}

export function buildCustomerDraft(params: {
  description: string;
  city?: string;
  district?: string;
  priceRangeText?: string | null;
  largeUncertain?: boolean;
}): { draft: CustomerDraft; assistantMessage: string; clarifyingQuestion: string | null } {
  const classified = classifyCustomerIntent(params.description);
  const missing: string[] = [];
  if (!classified.category) missing.push('category');
  if (!params.city) missing.push('serviceCity');
  if (!params.district) missing.push('serviceDistrict');
  if (params.description.length < 12) missing.push('description');

  const discoveryRequired = params.largeUncertain === true || /geniş|belirsiz|keşif|kesif|büyük/.test(params.description);
  const mediaRequired = /foto|video|görsel|goruntu/.test(params.description) || discoveryRequired;

  const draft: CustomerDraft = {
    category: classified.category || 'Belirsiz',
    subcategory: classified.subcategory || 'genel',
    customerDescription: params.description,
    scopeAttributes: { intent: classified.intent },
    urgency: /acil|hemen/.test(params.description) ? 'high' : 'normal',
    safetyFlags: /gaz|elektrik\s*kaçağı|yangın|yangin/.test(params.description) ? ['safety_review'] : [],
    mediaRequired,
    discoveryRequired,
    estimatedDurationBand: discoveryRequired ? '4h+' : '1-3h',
    priceRangeReference: params.priceRangeText ?? null,
    preferredSchedule: null,
    serviceCity: params.city || 'İzmir',
    serviceDistrict: params.district || '',
    missingFields: missing,
    confidence: classified.confidence,
    isBindingPrice: false,
  };

  let assistantMessage = 'Talebinizi anladım. Onaylamadan önce taslağı kontrol edin.';
  let clarifyingQuestion: string | null = null;
  if (params.priceRangeText || params.largeUncertain) {
    assistantMessage = params.priceRangeText
      ? `Tahmini fiyat aralığı: ${params.priceRangeText}. Bu bir tahmindir; net fiyat inceleme veya keşif sonrası belirlenir.`
      : 'Bu kapsam için keşif gerekebilir. Fiyat şu an bağlayıcı bir tahmindir.';
  }
  if (missing.includes('category')) {
    clarifyingQuestion = 'Hangi hizmete ihtiyacınız var? (ör. elektrik, temizlik, boya)';
    if (!params.priceRangeText && !params.largeUncertain) {
      assistantMessage = 'Hizmet türünü netleştirmem gerekiyor.';
    }
  } else if (missing.includes('serviceDistrict')) {
    clarifyingQuestion = 'Hizmet hangi ilçede olacak?';
    if (!params.priceRangeText) {
      assistantMessage = 'Konum bilgisi eksik.';
    }
  }

  return { draft, assistantMessage, clarifyingQuestion };
}

export function buildProviderBrief(jobs: Array<Record<string, unknown>>): {
  todaySummary: string;
  nextAction: string;
  evidenceReminder: string;
  eligibilityNote: string | null;
} {
  const count = jobs.length;
  const next = jobs[0];
  const status = text(next?.status);
  let nextAction = 'Bugün planlanan iş yok.';
  if (next) {
    nextAction = status === 'assigned'
      ? 'Sıradaki adım: işe gitmeden önce müşteri kapsamını ve adres özetini kontrol edin.'
      : `Sıradaki adım: iş durumu "${status}" — gerekli kanıt veya OTP adımını tamamlayın.`;
  }
  return {
    todaySummary: count > 0 ? `Bugün ${count} iş planlandı.` : 'Bugün planlı iş bulunmuyor.',
    nextAction,
    evidenceReminder: 'Kapanıştan önce önce/sonra fotoğraf kanıtı gerekebilir.',
    eligibilityNote: null,
  };
}

export function buildAgentCopilotSummary(ctx: {
  caseType?: string;
  missingEvidence?: string[];
  slaRisk?: boolean;
  suggestedPermission?: string;
}): {
  ozet: string;
  riskler: string[];
  eksikBilgiler: string[];
  onerilenSonrakiAdim: string;
  gerekliYetki: string;
  taslakMesaj: string;
} {
  return {
    ozet: ctx.caseType
      ? `${ctx.caseType} kaydı için operasyon özeti hazır.`
      : 'Kayıt özeti hazır.',
    riskler: ctx.slaRisk ? ['SLA riski — gecikme olabilir'] : [],
    eksikBilgiler: ctx.missingEvidence ?? [],
    onerilenSonrakiAdim: 'Eksik kanıtları isteyin ve durumu güncelleyin.',
    gerekliYetki: ctx.suggestedPermission ?? 'cases.update',
    taslakMesaj: 'Merhaba, kaydınızla ilgili ek bilgiye ihtiyacımız var.',
  };
}

export const PROHIBITED_AI_ACTIONS = new Set([
  'approve_refund',
  'approve_compensation',
  'decide_dispute',
  'change_trust_score',
  'suspend_provider',
  'activate_market',
  'approve_campaign',
  'change_staff_permissions',
  'release_payment',
  'accept_offer',
  'close_job',
  'set_binding_price',
]);

export function validateRecommendationExecution(params: {
  recommendationType: string;
  actorPermissions: Record<string, boolean>;
  requiredPermission?: string;
  recommendationExpiresAt?: string;
  now?: Date;
  alreadyExecuted?: boolean;
}): { ok: boolean; reason?: string } {
  if (PROHIBITED_AI_ACTIONS.has(params.recommendationType)) {
    return { ok: false, reason: 'prohibited_ai_action' };
  }
  if (params.alreadyExecuted) {
    return { ok: true, reason: 'idempotent' };
  }
  const exp = params.recommendationExpiresAt ? new Date(params.recommendationExpiresAt) : null;
  const now = params.now ?? new Date();
  if (exp && exp.getTime() < now.getTime()) {
    return { ok: false, reason: 'stale_recommendation' };
  }
  const perm = params.requiredPermission;
  if (perm && params.actorPermissions[perm] !== true) {
    return { ok: false, reason: 'permission_denied' };
  }
  return { ok: true };
}

export function circuitBreakerOpen(failureCount: number): boolean {
  return failureCount >= AI_CIRCUIT_BREAKER_THRESHOLD;
}

export function sanitizeCustomerAiProjection(data: Record<string, unknown>): Record<string, unknown> {
  const out = { ...data };
  for (const key of ['promptVersion', 'modelPolicy', 'sanitizedInput', 'internalNotes', 'fraudFlags']) {
    delete out[key];
  }
  return out;
}

export function sanitizeProviderAiProjection(data: Record<string, unknown>): Record<string, unknown> {
  const out = { ...data };
  for (const key of ['competitorOffers', 'customerPaymentMethod', 'backupProviderIds', 'promptVersion']) {
    delete out[key];
  }
  return out;
}
