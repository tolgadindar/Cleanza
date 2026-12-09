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

/** Mirrors lib/core/services/service_catalog.dart's RegulatedSubcategory. */
export type RegulatedSubcategory = {
  id: string;
  label: string;
  requiredProviderDocuments: string[];
  regulatedWorkIndicators?: string[];
};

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
  /** See lib/core/services/service_catalog.dart's field doc for the
   * three-state requiredProviderDocuments/regulatedWorkIndicators
   * semantics (usta belge sistemi, operatör onayı 2026-08-03). Mirrors
   * the Dart catalog — keep both in sync. */
  requiredProviderDocuments: string[];
  regulatedWorkIndicators?: string[];
  /** See lib/core/services/service_catalog.dart's field doc — when
   * non-empty, overrides requiredProviderDocuments/regulatedWorkIndicators
   * above (category branches into independently-gated sub-specialties). */
  regulatedSubcategories?: RegulatedSubcategory[];
  /** See lib/core/services/service_catalog.dart's field doc — yumuşak
   * eşleştirme sinyali (katı filtre değil), boşsa kategori ekipman farkı
   * gözetmez. Mirrors the Dart catalog — keep both in sync. */
  requiredEquipment?: string[];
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
    allowedProviderRoles: NORMAL_EMERGENCY,
    requiredProviderDocuments: ['elektrik_mesleki_yeterlilik_belgesi'],
    regulatedWorkIndicators: ['panel_yenileme', 'tesisat_yenileme', 'komple_tesisat', 'topraklama'],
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
    allowedProviderRoles: NORMAL_EMERGENCY,
    requiredProviderDocuments: ['su_tesisati_mesleki_belge'],
    regulatedWorkIndicators: ['komple_tesisat', 'banyo_tesisati', 'tesisat_yenileme'],
    intakeFormSchemaId: 'intake_su_tesisati', riskLevel: 'high',
    requiredEquipment: ['Tesisat Kamerası (Tıkanıklık Tespit)', 'Tıkanıklık Açma Makinesi (Spiral/Hidrojet)'],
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
    allowedProviderRoles: NORMAL,
    requiredProviderDocuments: ['yuksekte_calisma_egitimi_beyani'],
    regulatedWorkIndicators: ['dis_cephe', 'iskele', 'yukseklik'],
    intakeFormSchemaId: 'intake_boya', riskLevel: 'normal',
    requiredEquipment: ['Boya Püskürtme Makinesi', 'İskele/Yüksekte Çalışma Ekipmanı'],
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
    allowedProviderRoles: DISCOVERY_OPERATOR,
    requiredProviderDocuments: ['yuksekte_calisma_egitimi_beyani'],
    discoveryFormSchemaId: 'discovery_tadilat', intakeFormSchemaId: 'intake_tadilat',
    riskLevel: 'high',
    requiredEquipment: ['İskele/Yüksekte Çalışma Ekipmanı', 'Membran Kaynak Makinesi'],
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
    riskLevel: 'normal', requiredEquipment: ['Profesyonel Halı Yıkama Makinesi'], aliases: ['hali'],
  }),
  svc({
    serviceId: 'koltuk_yikama', serviceName: 'Koltuk Yıkama', family: 'washing',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'package_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_yikama', workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'normal', requiredEquipment: ['Profesyonel Koltuk Yıkama Makinesi'], aliases: ['koltuk'],
  }),
  svc({
    serviceId: 'yatak_yikama', serviceName: 'Yatak Yıkama', family: 'washing',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'package_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_yikama', workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'normal', requiredEquipment: ['Yatak Yıkama/UV Dezenfeksiyon Cihazı'], aliases: ['yatak', 'baza'],
  }),
  svc({
    serviceId: 'perde_yikama', serviceName: 'Perde Yıkama', family: 'washing',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'package_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_yikama', workflowTemplateId: 'fixed_price_direct',
    riskLevel: 'normal', requiredEquipment: ['Perde Yıkama Ekipmanı'], aliases: ['perde'],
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
    requiredEquipment: ['İlaçlama Pompası/Sprey Ekipmanı'],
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
    requiredProviderDocuments: ['periyodik_kontrol_yetki_belgesi'],
    regulatedWorkIndicators: ['resmi_kontrol', 'topraklama_raporu', 'kaldirma_ekipmani_raporu', 'authorized_periodic_inspection'],
    intakeFormSchemaId: 'intake_periodic_maintenance', workflowTemplateId: 'recurring_service',
    riskLevel: 'normal',
    safetyNotes: 'Her iş paketi kendi kategorisine yetkili ustaya açılır.',
    aliases: ['periyodik bakim', 'bakim plani', 'onleyici bakim'],
  }),
  svc({
    serviceId: 'klima', serviceName: 'Klima', family: 'hvac',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'fixed_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL,
    // Usta belge sistemi (operatör onayı 2026-08-03): dallanmış kategori —
    // düz requiredProviderDocuments/regulatedWorkIndicators kasıtlı boş,
    // bkz. regulatedSubcategories (Dart mirror: service_catalog.dart).
    requiredProviderDocuments: [],
    regulatedSubcategories: [
      { id: 'klima', label: 'Klima', requiredProviderDocuments: [] },
      {
        id: 'kombi_dogalgaz', label: 'Kombi / Doğalgaz',
        requiredProviderDocuments: ['dogalgaz_teknik_servis_yeterlilik_belgesi'],
        regulatedWorkIndicators: ['dogalgaz', 'gaz_hatti', 'yanma_sistemi', 'kombi'],
      },
      // Ürün pazaryeri klima satış + montajı (sahip onayı 2026-12-08):
      // F-gaz mesleki yeterlilik. Gösterge yalnız ürün siparişi kapı
      // kaydında geçer (product_order_core.ts), normal klima işi etkilenmez.
      {
        id: 'klima_fgaz', label: 'Klima Satış + Montaj (F-gaz)',
        requiredProviderDocuments: ['fgaz_mesleki_yeterlilik_belgesi'],
        regulatedWorkIndicators: ['klima_fgaz_montaj'],
      },
    ],
    intakeFormSchemaId: 'intake_klima', riskLevel: 'high',
    safetyNotes: 'Gaz/elektrik güvenliği ve yükseklik riskine dikkat.',
    requiredEquipment: ['Vakum Pompası', 'Manifold Seti'],
    aliases: ['klima bakim', 'klima temizlik', 'klima ariza', 'klima montaj', 'hvac'],
  }),
  svc({
    serviceId: 'beyaz_esya', serviceName: 'Beyaz Eşya', family: 'appliance',
    fulfillmentModel: 'diagnostic_then_repair', pricingModel: 'diagnostic_fee_then_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_beyaz_esya', workflowTemplateId: 'diagnostic_then_repair',
    riskLevel: 'normal',
    requiredEquipment: ['Taşıma El Arabası'],
    aliases: ['camasir makinesi', 'bulasik makinesi', 'buzdolabi', 'firin', 'ocak', 'davlumbaz'],
  }),
  svc({
    serviceId: 'montaj', serviceName: 'Montaj', family: 'installation',
    fulfillmentModel: 'fixed_price_direct', pricingModel: 'fixed_price',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_montaj', riskLevel: 'normal',
    // 'kapi_pencere' master kategorisi linkedServiceIds ile zaten montaj'a
    // bağlı (bkz. Dart mimari not) — ayrı serviceId değil, alias.
    aliases: ['mobilya montaj', 'raf montaj', 'perde montaj', 'tv aski', 'avize', 'dusakabin', 'dolap', 'kapı / pencere', 'kapi pencere'],
  }),
  svc({
    serviceId: 'peyzaj', serviceName: 'Peyzaj', family: 'repair_technical',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_peyzaj', riskLevel: 'normal',
    requiredEquipment: ['Çim Biçme Makinesi', 'Budama Ekipmanı'],
    aliases: ['bahce', 'peyzaj duzenleme', 'cim', 'sulama', 'bahce duvari', 'dis alan', 'bahce temizlik'],
  }),
  svc({
    serviceId: 'kirim_sokum', serviceName: 'Kırım / Söküm', family: 'renovation_project',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: false, teamEligible: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    riskLevel: 'normal', requiredEquipment: ['Kırıcı (Yıkım Ekipmanı)'], aliases: ['kirim', 'sokum', 'yikim', 'demolition'],
  }),
  svc({
    serviceId: 'alci_siva', serviceName: 'Alçı / Sıva', family: 'paint_surface',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    riskLevel: 'normal', requiredEquipment: ['Sıva Makinesi'], aliases: ['alci', 'siva', 'alci siva'],
  }),
  svc({
    serviceId: 'su_yalitimi', serviceName: 'Su Yalıtımı', family: 'renovation_project',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    riskLevel: 'normal', requiredEquipment: ['Membran Kaynak Makinesi', 'İskele/Yüksekte Çalışma Ekipmanı'],
    aliases: ['izolasyon', 'su izolasyonu', 'yalitim', 'waterproofing'],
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
    riskLevel: 'normal', requiredEquipment: ['Şap Makinesi'], aliases: ['sap', 'zemin hazirlik', 'screed'],
  }),
  svc({
    serviceId: 'moloz_nakliye', serviceName: 'Moloz / Nakliye Destek', family: 'moving_debris',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    teamEligible: true,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_moloz', riskLevel: 'normal',
    requiredEquipment: ['Nakliye Aracı'],
    aliases: ['moloz', 'nakliye', 'esya tasima', 'atik', 'hafriyat'],
  }),
  svc({
    serviceId: 'cilingir', serviceName: 'Çilingir', family: 'repair_technical',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: false,
    allowedProviderRoles: NORMAL_EMERGENCY, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_cilingir', riskLevel: 'normal',
    requiredEquipment: ['Kilit Açma/Değiştirme Takımı'],
    aliases: ['kilit', 'anahtar', 'anahtarci', 'kapi kilidi', 'kasa acma', 'kilit degisimi', 'kapida kaldim', 'celik kapi kilidi'],
  }),
  svc({
    serviceId: 'su_aritma', serviceName: 'Su Arıtma', family: 'installation',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: false,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_su_aritma', riskLevel: 'normal',
    requiredEquipment: ['Su Arıtma Montaj Seti'],
    aliases: ['su aritma cihazi', 'su filtresi', 'filtre degisimi', 'reverse osmoz', 'ro cihazi'],
  }),
  svc({
    serviceId: 'demir_dograma', serviceName: 'Demir Doğrama', family: 'installation',
    fulfillmentModel: 'direct_offer', pricingModel: 'provider_offer',
    requiresDiscoveryDefault: false, requiresDiagnosticDefault: false,
    canRequireDiscovery: true, discoverySizeThreshold: 15,
    allowedProviderRoles: NORMAL, requiredProviderDocuments: [],
    intakeFormSchemaId: 'intake_demir_dograma', riskLevel: 'normal',
    requiredEquipment: ['Kaynak Makinesi'],
    aliases: ['korkuluk', 'demir kapi', 'guvenlik kapisi', 'ferforje', 'demir pencere', 'demir parmaklik'],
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
