/**
 * Kategori-bağımsız servis kataloğu (functions tarafı aynası).
 *
 * Dart tarafındaki lib/core/services/service_catalog.dart ile uyumludur.
 * Tek kaynak (single source of truth): job create + routing bu katalogu okur.
 */

import { normalizeTr } from '../marketplace/text_normalize';

export type FulfillmentModel =
  | 'direct_offer'
  | 'fixed_price_direct'
  | 'diagnostic_then_repair'
  | 'discovery_then_workplan'
  | 'package_cleaning'
  | 'recurring_service'
  | 'team_job'
  | 'turnkey_project'
  | 'complaint_inspection';

export type PricingModel =
  | 'provider_offer'
  | 'fixed_price'
  | 'fixed_discovery_fee'
  | 'diagnostic_fee_then_offer'
  | 'package_price'
  | 'admin_quote'
  | 'recurring_contract'
  | 'fixed_internal_fee';

export type ServiceFamily =
  | 'repair_technical'
  | 'renovation_project'
  | 'cleaning'
  | 'washing'
  | 'pest_control'
  | 'hvac'
  | 'appliance'
  | 'paint_surface'
  | 'tile_floor'
  | 'installation'
  | 'moving_debris'
  | 'inspection_complaint';

export type ServiceTypeConfig = {
  serviceId: string;
  serviceName: string;
  family: ServiceFamily;
  fulfillmentModel: FulfillmentModel;
  pricingModel: PricingModel;
  requiresDiscoveryDefault: boolean;
  requiresDiagnosticDefault: boolean;
  alwaysRequiresDiscovery?: boolean;
  canRequireDiscovery?: boolean;
  discoverySizeThreshold?: number;
  sequentialWorkIndicators?: string[];
  multiTradeIndicators?: string[];
  highRiskIndicators?: string[];
  measurementRequired?: boolean;
  teamEligible?: boolean;
  directOfferEligible?: boolean;
  diagnosticEligible?: boolean;
  allowedProviderRoles: string[];
  requiredProviderDocuments: string[];
  intakeFormSchemaId?: string;
  discoveryFormSchemaId?: string;
  workflowTemplateId: string;
  accountingServiceType: string;
  riskLevel: 'normal' | 'high';
  safetyNotes?: string;
  aliases: string[];
};

const ACCOUNTING_LABELS: Record<ServiceFamily, string> = {
  repair_technical: 'Normal Usta Hizmeti',
  renovation_project: 'Keşif Hizmeti',
  cleaning: 'Temizlik Paketi',
  washing: 'Yıkama Hizmeti',
  pest_control: 'İlaçlama Hizmeti',
  hvac: 'Normal Usta Hizmeti',
  appliance: 'Arıza Tespit Hizmeti',
  paint_surface: 'Normal Usta Hizmeti',
  tile_floor: 'Normal Usta Hizmeti',
  installation: 'Normal Usta Hizmeti',
  moving_debris: 'Normal Usta Hizmeti',
  inspection_complaint: 'Şikayet Kontrol Hizmeti',
};

function svc(
  partial: Omit<ServiceTypeConfig, 'accountingServiceType' | 'workflowTemplateId'> & {
    workflowTemplateId?: string;
  },
): ServiceTypeConfig {
  return {
    ...partial,
    workflowTemplateId: partial.workflowTemplateId ?? partial.fulfillmentModel,
    accountingServiceType: ACCOUNTING_LABELS[partial.family],
  };
}

const NORMAL = ['provider_normal'];
const NORMAL_EMERGENCY = ['provider_normal', 'provider_badged_emergency'];
const DISCOVERY_OPERATOR = ['discovery_operator'];
const COMPLAINT_OPERATOR = ['complaint_control_operator'];

const SERVICES: ServiceTypeConfig[] = [
  svc({
    serviceId: 'elektrik', serviceName: 'Elektrik', family: 'repair_technical',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true, diagnosticEligible: true, discoverySizeThreshold: 80,
    sequentialWorkIndicators: ['komple_tesisat', 'tesisat_yenileme', 'panel_yenileme'],
    multiTradeIndicators: ['su_tesisati', 'siva', 'boya'],
    highRiskIndicators: ['kaynagi_belirsiz', 'uncertain_scope', 'not_sure', 'kisa_devre'],
    allowedProviderRoles: NORMAL_EMERGENCY, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_elektrik', riskLevel: 'high',
    aliases: ['elektrikci', 'elektrik ariza', 'elektrik tesisat'],
  }),
  svc({
    serviceId: 'su_tesisati', serviceName: 'Su Tesisatı', family: 'repair_technical',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true, diagnosticEligible: true, discoverySizeThreshold: 40,
    sequentialWorkIndicators: ['komple_tesisat', 'banyo_tesisati', 'tesisat_yenileme'],
    multiTradeIndicators: ['elektrik', 'fayans', 'izolasyon'],
    highRiskIndicators: ['kaynagi_belirsiz', 'uncertain_scope', 'not_sure', 'kacagi_belirsiz', 'nem'],
    allowedProviderRoles: NORMAL_EMERGENCY, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_su_tesisati', riskLevel: 'high',
    aliases: ['tesisat', 'su kacagi', 'tikaniklik', 'sihhi tesisat'],
  }),
  svc({
    serviceId: 'kucuk_tamir', serviceName: 'Küçük Tamir', family: 'repair_technical',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [], riskLevel: 'normal',
    aliases: ['tamir', 'marangoz', 'mobilya tamiri', 'kapi tamiri', 'pencere tamiri'],
  }),
  svc({
    serviceId: 'tadilat', serviceName: 'Tadilat', family: 'renovation_project',
    fulfillmentModel: 'discovery_then_workplan', pricingModel: 'fixed_discovery_fee',
    requiresDiscoveryDefault: true, requiresDiagnosticDefault: false,
    alwaysRequiresDiscovery: true, canRequireDiscovery: true, teamEligible: true,
    directOfferEligible: false, measurementRequired: true,
    allowedProviderRoles: DISCOVERY_OPERATOR, requiredProviderDocuments: [],
    discoveryFormSchemaId: 'discovery_tadilat', intakeFormSchemaId: 'intake_tadilat',
    riskLevel: 'normal', aliases: ['komple tadilat', 'genel tadilat'],
  }),
  svc({
    serviceId: 'banyo_tadilati', serviceName: 'Banyo Tadilatı', family: 'renovation_project',
    fulfillmentModel: 'discovery_then_workplan', pricingModel: 'fixed_discovery_fee',
    requiresDiscoveryDefault: true, requiresDiagnosticDefault: false,
    alwaysRequiresDiscovery: true, canRequireDiscovery: true, teamEligible: true,
    directOfferEligible: false, measurementRequired: true,
    allowedProviderRoles: DISCOVERY_OPERATOR, requiredProviderDocuments: [],
    discoveryFormSchemaId: 'discovery_tadilat', intakeFormSchemaId: 'intake_tadilat',
    riskLevel: 'normal', aliases: ['banyo yenileme', 'banyo'],
  }),
  svc({
    serviceId: 'mutfak_tadilati', serviceName: 'Mutfak Tadilatı', family: 'renovation_project',
    fulfillmentModel: 'discovery_then_workplan', pricingModel: 'fixed_discovery_fee',
    requiresDiscoveryDefault: true, requiresDiagnosticDefault: false,
    alwaysRequiresDiscovery: true, canRequireDiscovery: true, teamEligible: true,
    directOfferEligible: false, measurementRequired: true,
    allowedProviderRoles: DISCOVERY_OPERATOR, requiredProviderDocuments: [],
    discoveryFormSchemaId: 'discovery_tadilat', intakeFormSchemaId: 'intake_tadilat',
    riskLevel: 'normal', aliases: ['mutfak yenileme', 'mutfak'],
  }),
  svc({
    serviceId: 'boya_badana', serviceName: 'Boya Badana', family: 'paint_surface',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true, discoverySizeThreshold: 40, teamEligible: true,
    sequentialWorkIndicators: ['alci', 'siva', 'cok_oda', 'esyali'],
    multiTradeIndicators: ['alci', 'siva', 'elektrik'],
    highRiskIndicators: ['dis_cephe', 'iskele', 'yukseklik', 'exterior', 'scaffolding', 'lift_required'],
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_boya', riskLevel: 'normal',
    aliases: ['boya', 'badana', 'duvar tamiri', 'alci', 'siva'],
  }),
  svc({
    serviceId: 'fayans_seramik', serviceName: 'Fayans / Seramik', family: 'tile_floor',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true, discoverySizeThreshold: 15, teamEligible: true,
    sequentialWorkIndicators: ['sokum', 'izolasyon', 'tesisat', 'sap'],
    multiTradeIndicators: ['su_tesisati', 'izolasyon', 'elektrik'],
    highRiskIndicators: ['nem', 'waterproofing', 'izolasyon', 'demolition'],
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_fayans', riskLevel: 'normal',
    aliases: ['fayans', 'seramik', 'parke', 'zemin kaplama', 'derz', 'silikon'],
  }),
  svc({
    serviceId: 'cati_teras_izolasyon', serviceName: 'Çatı / Teras / İzolasyon',
    family: 'renovation_project',
    fulfillmentModel: 'discovery_then_workplan', pricingModel: 'fixed_discovery_fee',
    requiresDiscoveryDefault: true, requiresDiagnosticDefault: false,
    alwaysRequiresDiscovery: true, canRequireDiscovery: true, measurementRequired: true,
    teamEligible: true, directOfferEligible: false,
    highRiskIndicators: ['yukseklik', 'iskele', 'nem', 'waterproofing'],
    allowedProviderRoles: DISCOVERY_OPERATOR, requiredProviderDocuments: [],
    discoveryFormSchemaId: 'discovery_tadilat', intakeFormSchemaId: 'intake_tadilat',
    riskLevel: 'high',
    aliases: ['cati', 'teras', 'izolasyon', 'su yalitimi', 'membran'],
  }),
  svc({
    serviceId: 'temizlik', serviceName: 'Temizlik', family: 'cleaning',
    fulfillmentModel: 'package_cleaning', pricingModel: 'package_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: false, teamEligible: true, discoverySizeThreshold: 200,
    highRiskIndicators: ['post_construction', 'insaat_sonrasi', 'corporate'],
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_temizlik', workflowTemplateId: 'package_cleaning',
    riskLevel: 'normal',
    aliases: ['ev temizligi', 'ofis temizligi', 'insaat sonrasi temizlik', 'detay temizlik'],
  }),
  svc({
    serviceId: 'hali_yikama', serviceName: 'Halı Yıkama', family: 'washing',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'package_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_yikama', workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'normal', aliases: ['hali'],
  }),
  svc({
    serviceId: 'koltuk_yikama', serviceName: 'Koltuk Yıkama', family: 'washing',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'package_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_yikama', workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'normal', aliases: ['koltuk'],
  }),
  svc({
    serviceId: 'yatak_yikama', serviceName: 'Yatak Yıkama', family: 'washing',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'package_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_yikama', workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'normal', aliases: ['yatak', 'baza'],
  }),
  svc({
    serviceId: 'perde_yikama', serviceName: 'Perde Yıkama', family: 'washing',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'package_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_yikama', workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'normal', aliases: ['perde'],
  }),
  svc({
    serviceId: 'pest_control', serviceName: 'İlaçlama / Haşere', family: 'pest_control',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'fixed_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: ['licensed_pest_control'],
    requiredProviderDocuments: [
      'pest_application_permit',
      'ilaclama_yetki_belgesi',
      'biyosidal_uygulama_belgesi',
    ],
    intakeFormSchemaId: 'intake_pest_control', workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'high',
    safetyNotes: 'Yalnızca yetkili ilaçlama işletmeleri / uygulayıcılar teklif verebilir.',
    aliases: [
      'ilaclama', 'hasere', 'hamam bocegi', 'karinca', 'fare', 'kemirgen',
      'tahta kurusu', 'pire', 'cockroach_and_ant', 'bedbug', 'rodent_control',
    ],
  }),
  svc({
    serviceId: 'periodic_maintenance', serviceName: 'Periyodik Bakım', family: 'repair_technical',
    fulfillmentModel: 'recurring_service', pricingModel: 'recurring_contract',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true, teamEligible: true,
    allowedProviderRoles: ['provider_normal', 'authorized_periodic_control_specialist'],
    requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_periodic_maintenance', workflowTemplateId: 'recurring_service',
    riskLevel: 'normal',
    safetyNotes: 'Her iş paketi kendi kategorisine yetkili ustaya açılır.',
    aliases: ['periyodik bakim', 'bakim plani', 'onleyici bakim'],
  }),
  svc({
    serviceId: 'klima', serviceName: 'Klima', family: 'hvac',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'fixed_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_klima', riskLevel: 'high',
    safetyNotes: 'Gaz/elektrik güvenliği ve yükseklik riskine dikkat.',
    aliases: ['klima bakim', 'klima temizlik', 'klima ariza', 'klima montaj', 'hvac'],
  }),
  svc({
    serviceId: 'beyaz_esya', serviceName: 'Beyaz Eşya', family: 'appliance',
    fulfillmentModel: 'diagnostic_then_repair', pricingModel: 'diagnostic_fee_then_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_beyaz_esya', workflowTemplateId: 'diagnostic_then_repair',
    riskLevel: 'normal',
    aliases: ['camasir makinesi', 'bulasik makinesi', 'buzdolabi', 'firin', 'ocak', 'davlumbaz'],
  }),
  svc({
    serviceId: 'montaj', serviceName: 'Montaj', family: 'installation',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'fixed_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_montaj', riskLevel: 'normal',
    aliases: ['mobilya montaj', 'raf montaj', 'perde montaj', 'tv aski', 'avize', 'dusakabin', 'dolap'],
  }),
  svc({
    serviceId: 'kirim_sokum', serviceName: 'Kırım / Söküm', family: 'renovation_project',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: false, teamEligible: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    riskLevel: 'normal', aliases: ['kirim', 'sokum', 'yikim', 'demolition'],
  }),
  svc({
    serviceId: 'alci_siva', serviceName: 'Alçı / Sıva', family: 'paint_surface',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    riskLevel: 'normal', aliases: ['alci', 'siva', 'alci siva'],
  }),
  svc({
    serviceId: 'su_yalitimi', serviceName: 'Su Yalıtımı', family: 'renovation_project',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    riskLevel: 'normal', aliases: ['izolasyon', 'su izolasyonu', 'yalitim', 'waterproofing'],
  }),
  svc({
    serviceId: 'marangoz_dolap', serviceName: 'Marangoz / Dolap', family: 'installation',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    riskLevel: 'normal', aliases: ['marangoz', 'dolap', 'mobilya'],
  }),
  svc({
    serviceId: 'sap_zemin', serviceName: 'Şap / Zemin Hazırlığı', family: 'tile_floor',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    riskLevel: 'normal', aliases: ['sap', 'zemin hazirlik', 'screed'],
  }),
  svc({
    serviceId: 'moloz_nakliye', serviceName: 'Moloz / Nakliye Destek', family: 'moving_debris',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    teamEligible: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_moloz', riskLevel: 'normal',
    aliases: ['moloz', 'nakliye', 'esya tasima', 'atik', 'hafriyat'],
  }),
  svc({
    serviceId: 'sikayet_kontrol', serviceName: 'Şikayet Kontrol', family: 'inspection_complaint',
    fulfillmentModel: 'complaint_inspection', pricingModel: 'fixed_internal_fee',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: COMPLAINT_OPERATOR, requiredProviderDocuments: [],
    workflowTemplateId: 'complaint_inspection', riskLevel: 'normal',
    aliases: ['sikayet kontrolu', 'kalite kontrol', 'eksik is tespiti'],
  }),
];

export const FALLBACK_SERVICE: ServiceTypeConfig = svc({
  serviceId: 'genel', serviceName: 'Genel Hizmet', family: 'repair_technical',
  fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
  requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
  allowedProviderRoles: NORMAL, requiredProviderDocuments: [], riskLevel: 'normal',
  aliases: [],
});

export function allServices(): ServiceTypeConfig[] {
  return SERVICES;
}

function byServiceId(serviceId?: unknown): ServiceTypeConfig | null {
  const raw = typeof serviceId === 'string' ? serviceId.trim() : '';
  if (!raw) return null;
  const norm = normalizeTr(raw).replace(/\s+/g, '_');
  const direct =
    SERVICES.find((s) => s.serviceId === raw || s.serviceId === norm) ?? null;
  if (direct) return direct;
  return (
    SERVICES.find((s) =>
      s.aliases.some((alias) => {
        const a = normalizeTr(alias).replace(/\s+/g, '_');
        return a === norm || alias === raw;
      }),
    ) ?? null
  );
}

export function resolveServiceConfig(input: {
  serviceId?: unknown;
  serviceName?: unknown;
  categoryId?: unknown;
  categoryName?: unknown;
}): ServiceTypeConfig | null {
  const direct = byServiceId(input.serviceId) ?? byServiceId(input.categoryId);
  if (direct) return direct;

  const candidates = [normalizeTr(input.serviceName), normalizeTr(input.categoryName)].filter(
    (c) => c.length > 0,
  );
  if (candidates.length === 0) return null;

  for (const c of candidates) {
    const exact = SERVICES.find((s) => normalizeTr(s.serviceName) === c);
    if (exact) return exact;
  }
  for (const c of candidates) {
    for (const s of SERVICES) {
      const ns = normalizeTr(s.serviceName);
      if (c.includes(ns) || ns.includes(c)) return s;
      if (s.aliases.some((a) => c.includes(normalizeTr(a)))) return s;
    }
  }
  return null;
}

export function resolveServiceConfigOrFallback(input: {
  serviceId?: unknown;
  serviceName?: unknown;
  categoryId?: unknown;
  categoryName?: unknown;
}): ServiceTypeConfig {
  return resolveServiceConfig(input) ?? FALLBACK_SERVICE;
}
