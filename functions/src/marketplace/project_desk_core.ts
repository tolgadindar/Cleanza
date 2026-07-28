/**
 * Cleanza Project Desk — server-authoritative project risk classification.
 * Deterministic rules first; AI may supply advisory signals separately.
 */
import { classifyCustomerIntent } from '../ai/ai_core';

export const PROJECT_CLASSIFICATIONS = [
  'standard_service',
  'specialist_service',
  'project_review_required',
  'major_project',
] as const;

export type ProjectClassification = (typeof PROJECT_CLASSIFICATIONS)[number];

export const PROJECT_DESK_QUEUES = [
  'yeni_inceleme',
  'bilgi_bekleniyor',
  'danismana_gonderildi',
  'kesif_bekleniyor',
  'teklif_hazirlaniyor',
  'musteri_onayi',
  'uygulama_planlaniyor',
  'devam_eden_projeler',
  'teslim_garanti',
  'reddedilen',
] as const;

export type ProjectDeskQueue = (typeof PROJECT_DESK_QUEUES)[number];

export const PROJECT_DESK_STATUS = 'project_review_required';

export const CUSTOMER_PROJECT_DESK_MESSAGE =
  'Talebiniz Cleanza Proje Masası tarafından inceleniyor.';

export const PROJECT_DECISION_TYPES = [
  'request_more_information',
  'assign_strategic_field_advisor',
  'require_site_inspection',
  'return_to_standard_flow',
  'keep_managed_project',
  'approve_staged_quotation',
  'reject_unsupported',
  'assign_primary_team',
  'assign_backup_team',
] as const;

export type ProjectDecisionType = (typeof PROJECT_DECISION_TYPES)[number];

export const STAGED_PAYMENT_STAGE_KEYS = [
  'discovery_inspection',
  'contract_reservation',
  'project_start',
  'material_procurement',
  'milestone_1',
  'milestone_2',
  'final_delivery',
  'warranty_retention',
] as const;

export type ProjectRiskInput = {
  description?: string;
  title?: string;
  categoryId?: string;
  categoryName?: string;
  serviceId?: string;
  serviceName?: string;
  budgetMin?: number;
  budgetMax?: number;
  propertyType?: string;
  answers?: Record<string, unknown>;
  categories?: string[];
  trades?: string[];
  durationDaysEstimate?: number;
  requiresSiteInspection?: boolean;
  commercialProperty?: boolean;
  aiRecommendation?: ProjectClassification;
};

export type ProjectRiskResult = {
  classification: ProjectClassification;
  riskReasons: string[];
  requiredTrades: string[];
  siteInspectionRequired: boolean;
  marketplaceBlocked: boolean;
  initialQueue: ProjectDeskQueue;
  aiSummary?: string;
};

const HIGH_RISK_KEYWORDS: Array<{ re: RegExp; reason: string; trade?: string }> = [
  { re: /yıkım|kırım|söküm|demolition/i, reason: 'demolition_risk', trade: 'demolition' },
  { re: /taşıyıcı|kolon|kiris|kırsal|statik|betonarme/i, reason: 'structural_work', trade: 'structural' },
  { re: /doğalgaz|gaz tesisat|kombi hatt/i, reason: 'gas_risk', trade: 'gas' },
  { re: /elektrik pano|tesisat yenile|kaçak akım|priz hatt/i, reason: 'electrical_risk', trade: 'electrical' },
  { re: /su kaçağı|gider tıkan|kanalizasyon|sıhhi tesisat/i, reason: 'plumbing_risk', trade: 'plumbing' },
  { re: /yangın|ıslak zemin|güvenlik risk/i, reason: 'safety_exposure', trade: 'safety' },
  { re: /apartman yönetim|site yönetim|aidat kurul/i, reason: 'building_management_permission' },
  { re: /ofis|işyeri|fabrika|depo|ticari/i, reason: 'commercial_property' },
  { re: /aşamalı|etap|fazlı teslim/i, reason: 'staged_delivery_required' },
];

const BUDGET_REVIEW_THRESHOLD_TRY = 150_000;
const BUDGET_MAJOR_THRESHOLD_TRY = 400_000;
const MIN_SCOPE_CHARS = 40;

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function collectCategories(input: ProjectRiskInput): string[] {
  const out = new Set<string>();
  for (const c of [input.categoryId, input.categoryName, input.serviceId, input.serviceName]) {
    const t = text(c);
    if (t) out.add(t.toLowerCase());
  }
  for (const c of input.categories ?? []) {
    const t = text(c);
    if (t) out.add(t.toLowerCase());
  }
  const answers = input.answers ?? {};
  for (const key of ['secondaryCategory', 'additionalCategory', 'trade']) {
    const t = text(answers[key]);
    if (t) out.add(t.toLowerCase());
  }
  return [...out];
}

export function classifyProjectRisk(input: ProjectRiskInput): ProjectRiskResult {
  const description = `${text(input.title)} ${text(input.description)}`.trim();
  const riskReasons: string[] = [];
  const requiredTrades = new Set<string>(input.trades ?? []);
  let siteInspectionRequired = Boolean(input.requiresSiteInspection);

  const budgetMax = Math.max(num(input.budgetMax), num(input.budgetMin));
  if (budgetMax >= BUDGET_MAJOR_THRESHOLD_TRY) {
    riskReasons.push('estimated_budget_major');
  } else if (budgetMax >= BUDGET_REVIEW_THRESHOLD_TRY) {
    riskReasons.push('estimated_budget_high');
  }

  const categories = collectCategories(input);
  if (categories.length > 1) {
    riskReasons.push('multiple_service_categories');
  }

  if (description.length > 0 && description.length < MIN_SCOPE_CHARS) {
    riskReasons.push('unclear_customer_scope');
  }

  if (input.commercialProperty || /ticari|işyeri|ofis/i.test(text(input.propertyType))) {
    riskReasons.push('commercial_property');
  }

  const duration = num(input.durationDaysEstimate);
  if (duration >= 14) {
    riskReasons.push('duration_threshold_exceeded');
  }

  for (const rule of HIGH_RISK_KEYWORDS) {
    if (rule.re.test(description)) {
      riskReasons.push(rule.reason);
      if (rule.trade) requiredTrades.add(rule.trade);
    }
  }

  if (/keşif|yerinde inceleme|saha inceleme/i.test(description)) {
    siteInspectionRequired = true;
    riskReasons.push('mandatory_site_inspection');
  }

  let aiSummary: string | undefined;
  if (description.length >= 12) {
    try {
      const ai = classifyCustomerIntent(description);
      aiSummary = `${ai.intent}/${ai.category}/${ai.subcategory}`;
      if (ai.confidence >= 0.55 && ai.category) {
        requiredTrades.add(text(ai.category).toLowerCase());
      }
    } catch {
      // AI advisory only — never sole authority.
    }
  }

  if (input.aiRecommendation === 'major_project') {
    riskReasons.push('ai_recommends_major_project');
  } else if (input.aiRecommendation === 'project_review_required') {
    riskReasons.push('ai_recommends_project_review');
  }

  let classification: ProjectClassification = 'standard_service';
  if (
    riskReasons.includes('estimated_budget_major') ||
    (riskReasons.filter((r) => !r.startsWith('ai_')).length >= 4)
  ) {
    classification = 'major_project';
  } else if (
    riskReasons.length >= 2 ||
    riskReasons.includes('structural_work') ||
    riskReasons.includes('demolition_risk') ||
    riskReasons.includes('estimated_budget_high') ||
    riskReasons.includes('ai_recommends_project_review') ||
    riskReasons.includes('ai_recommends_major_project')
  ) {
    classification = 'project_review_required';
  } else if (
    riskReasons.some((r) =>
      ['electrical_risk', 'gas_risk', 'plumbing_risk', 'structural_work'].includes(r),
    )
  ) {
    classification = 'specialist_service';
  }

  const marketplaceBlocked =
    classification === 'project_review_required' || classification === 'major_project';

  return {
    classification,
    riskReasons: [...new Set(riskReasons)],
    requiredTrades: [...requiredTrades].filter(Boolean),
    siteInspectionRequired,
    marketplaceBlocked,
    initialQueue: 'yeni_inceleme',
    aiSummary,
  };
}

export function isProjectDeskMarketplaceBlocked(job: Record<string, unknown>): boolean {
  const status = text(job.status);
  if (status === PROJECT_DESK_STATUS) return true;
  const desk = job.projectDesk;
  if (desk && typeof desk === 'object') {
    const blocked = (desk as Record<string, unknown>).marketplaceBlocked;
    if (blocked === true) return true;
  }
  const classification = text(job.projectClassification);
  return classification === 'project_review_required' || classification === 'major_project';
}

export function buildProjectDeskJobPatch(risk: ProjectRiskResult): Record<string, unknown> {
  if (!risk.marketplaceBlocked) {
    return {
      projectClassification: risk.classification,
      projectDesk: {
        classification: risk.classification,
        riskReasons: risk.riskReasons,
        requiredTrades: risk.requiredTrades,
        siteInspectionRequired: risk.siteInspectionRequired,
        marketplaceBlocked: false,
        queue: null,
        customerVisibleStatus: null,
      },
    };
  }

  return {
    status: PROJECT_DESK_STATUS,
    offerStatus: 'project_desk_review',
    projectClassification: risk.classification,
    visibleToNormalProviders: false,
    visibleToDiscoveryProviders: false,
    visibleToDiscoveryOperators: false,
    visibleToTeams: false,
    projectDesk: {
      classification: risk.classification,
      riskReasons: risk.riskReasons,
      requiredTrades: risk.requiredTrades,
      siteInspectionRequired: risk.siteInspectionRequired,
      marketplaceBlocked: true,
      queue: risk.initialQueue,
      customerVisibleStatus: CUSTOMER_PROJECT_DESK_MESSAGE,
      aiSummary: risk.aiSummary ?? null,
      createdAt: new Date().toISOString(),
    },
  };
}
