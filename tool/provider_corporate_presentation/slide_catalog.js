/**
 * Ordered slide catalog — provider & corporate roles (sandbox presentation).
 * roleStep is 1-based within each role dropdown.
 */
const ROLES = {
  STANDARD: {
    roleKey: 'standard-provider',
    role: 'Standard Provider / Standart Usta',
    personaStorage: 'provider_normal',
    homeRoute: '/#/provider-home',
  },
  BADGED: {
    roleKey: 'badged-provider',
    role: 'Badged Provider / Rozetli Usta',
    personaStorage: 'provider_badged',
    homeRoute: '/#/provider-home',
  },
  DISCOVERY: {
    roleKey: 'discovery-operator',
    role: 'Discovery Operator / Keşif Operatörü',
    personaStorage: 'discovery_operator',
    homeRoute: '/#/discovery-home',
  },
  TEAM_LEADER: {
    roleKey: 'team-leader',
    role: 'Team Leader / Ekip Lideri',
    personaStorage: 'team_leader',
    homeRoute: '/#/team-workspace',
  },
  TEAM_MEMBER: {
    roleKey: 'team-member',
    role: 'Team Member / Ekip Ustası',
    personaStorage: 'team_member',
    homeRoute: '/#/team-workspace',
  },
  CORPORATE: {
    roleKey: 'corporate-customer',
    role: 'Corporate Customer / Kurumsal Müşteri',
    personaStorage: 'corporate_requester',
    homeRoute: '/#/corporate-home',
  },
};

function std(roleStep, slug, screenTitle, route, description, expected, action, actionParams = {}) {
  const r = ROLES.STANDARD;
  return { ...r, roleStep, slug, screenTitle, route, description, expectedBehavior: expected, action, actionParams };
}

function badged(roleStep, slug, screenTitle, route, description, expected, action, actionParams = {}) {
  const r = ROLES.BADGED;
  return { ...r, roleStep, slug, screenTitle, route, description, expectedBehavior: expected, action, actionParams };
}

function disc(roleStep, slug, screenTitle, route, description, expected, action, actionParams = {}) {
  const r = ROLES.DISCOVERY;
  return { ...r, roleStep, slug, screenTitle, route, description, expectedBehavior: expected, action, actionParams };
}

function leader(roleStep, slug, screenTitle, route, description, expected, action, actionParams = {}) {
  const r = ROLES.TEAM_LEADER;
  return { ...r, roleStep, slug, screenTitle, route, description, expectedBehavior: expected, action, actionParams };
}

function member(roleStep, slug, screenTitle, route, description, expected, action, actionParams = {}) {
  const r = ROLES.TEAM_MEMBER;
  return { ...r, roleStep, slug, screenTitle, route, description, expectedBehavior: expected, action, actionParams };
}

function corp(roleStep, slug, screenTitle, route, description, expected, action, actionParams = {}) {
  const r = ROLES.CORPORATE;
  return { ...r, roleStep, slug, screenTitle, route, description, expectedBehavior: expected, action, actionParams };
}

function blockedSlide(base, roleStep, slug, screenTitle, route, description, blocker) {
  return {
    ...base,
    roleStep,
    slug,
    screenTitle,
    route,
    description,
    expectedBehavior: description,
    action: 'blocked',
    actionParams: { blocker },
  };
}

const STANDARD_PROVIDER_SLIDES = [
  std(1, 'approved-dashboard', 'Approved Provider Dashboard', '/#/provider-home',
    'Onaylı standart ustanın ana çalışma alanı.',
    'İlanlar sekmesi, filtreler ve alt menü görünür.', 'goto'),
  std(2, 'job-list', 'Available Jobs List', '/#/provider-home',
    'Açık ilan listesi ve filtreler.',
    'İş kartları veya boş durum mesajı listelenir.', 'goto'),
  std(3, 'job-detail', 'Job Detail', '(UI) Detayı Gör',
    'Seçilen ilanın detay ekranı.',
    'Kategori, kapsam, konum ve teklif aksiyonları görünür.', 'click', { text: /Detayı Gör/i }),
  std(4, 'customer-scope', 'Provider-Facing Customer Scope', '(UI) Job detail scope',
    'Ustaya gösterilen müşteri kapsamı.',
    'Hizmet türü, açıklama ve kategori yanıtları okunabilir.', 'back_then_click', { text: /Detayı Gör/i }),
  std(5, 'address-privacy', 'Address Privacy', '(UI) Job detail location',
    'Tam adres gizliliği.',
    'Yalnızca il/ilçe/mahalle; tam adres teklif sonrası notu.', 'noop'),
  std(6, 'submit-offer', 'Submit Offer', '(UI) Teklif Ver',
    'Teklif verme formu veya diyalog.',
    'Teklif tutarı ve gönder aksiyonu.', 'click', { text: /Teklif Ver/i }),
  std(7, 'offers-tab', 'Offers', '/#/provider-home',
    'Ustanın teklifleri sekmesi.',
    'Gönderilen/bekleyen teklifler listelenir.', 'tab', { label: /Teklifler/i }),
  std(8, 'messages-tab', 'Messages', '/#/messages',
    'Mesajlaşma ekranı.',
    'Konuşma listesi veya boş durum.', 'goto'),
  std(9, 'schedule', 'Schedule / Availability', '(UI) Müsaitlik',
    'Takvim ve müsaitlik yönetimi.',
    'Haftalık program ve kapalı zamanlar.', 'icon', { label: /Müsaitlik/i }),
  std(10, 'on-the-way', 'On the Way', '(workflow) advanceProviderWorkflow',
    'Yola çıktım durumu.',
    'Aktif atanmış işte yola çıkış aksiyonu.', 'blocked', { blocker: 'Sandbox ortamında on_the_way durumundaki atanmış iş bulunamadı; deep-link yok.' }),
  std(11, 'arrived', 'Arrived', '(workflow) advanceProviderWorkflow',
    'Ulaştım durumu.', 'Varış onayı.', 'blocked', { blocker: 'arrived durumuna erişilemedi.' }),
  std(12, 'start-job', 'Start Job', '(workflow) advanceProviderWorkflow',
    'İşe başlama.', 'Başladım aksiyonu.', 'blocked', { blocker: 'started durumuna erişilemedi.' }),
  std(13, 'evidence', 'Job Evidence', '(workflow) evidence stages',
    'Önce/sıra/sonra kanıt yükleme.', 'Kanıt aşamaları.', 'blocked', { blocker: 'Aktif iş kanıt aşamasına ulaşılamadı.' }),
  std(14, 'completion', 'Completion Request', '(workflow) complete',
    'İş bitirme talebi.', 'Bitirdim aksiyonu.', 'blocked', { blocker: 'Tamamlanmaya hazır aktif iş yok.' }),
  std(15, 'otp', 'OTP Completion', '(workflow) confirmJobOtp',
    'OTP ile teslim.', 'OTP giriş ekranı.', 'blocked', { blocker: 'OTP bekleyen iş sandbox’ta yok.' }),
  std(16, 'payment-release', 'Payment Release Request', '(workflow) payment release',
    'Ödeme serbest bırakma talebi.', 'Serbest bırak aksiyonu.', 'blocked', { blocker: 'Ödeme serbest bırakma ekranına erişilemedi.' }),
  std(17, 'earnings', 'Earnings', '/#/provider-home',
    'Kazanç ve ödeme durumu.', 'Kazanç özeti.', 'tab', { label: /Kazanç/i }),
  std(18, 'academy', 'Academy', '(UI) Cleanza Akademi',
    'Usta akademisi eğitimleri.', 'Kurs listesi.', 'icon', { label: /Akademi/i }),
  std(19, 'profile', 'Profile', '/#/provider-home',
    'Usta profili.', 'Profil menüsü.', 'tab', { label: /Profil/i }),
  std(20, 'documents', 'Documents', '(UI) Sözleşmelerim',
    'Belgeler ve sözleşmeler.', 'Belgelerim menüsü.', 'profile_item', { text: /Sözleşmelerim ve Belgelerim/i }),
  std(21, 'service-areas', 'Service Areas', '(UI) Çalışma Bölgeleri',
    'Hizmet bölgeleri yönetimi.', 'Bölge seçimi.', 'profile_item', { text: /Çalışma Bölgeleri/i }),
  std(22, 'cancellation-dispute', 'Cancellation / Dispute', '(UI) dispute',
    'İptal ve uyuşmazlık.', 'Uyuşmazlık ekranı.', 'blocked', { blocker: 'Aktif uyuşmazlık kaydı veya dispute rotası sandbox’ta erişilemedi.' }),
];

const BADGED_PROVIDER_SLIDES = [
  badged(1, 'badge-dashboard', 'Badge on Dashboard', '/#/provider-home',
    'Rozetli usta ana sayfa rozeti.', 'Rozet/güven sinyali görünür.', 'goto'),
  badged(2, 'badge-profile', 'Badge on Profile', '/#/provider-home',
    'Profilde rozet göstergesi.', 'Rozet profilde.', 'tab', { label: /Profil/i }),
  badged(3, 'badge-offer', 'Badge on Offer', '/#/provider-home',
    'Teklif kartında rozet.', 'Rozet teklif bağlamında.', 'tab', { label: /Teklifler/i }),
  badged(4, 'badge-comparison', 'Badge on Customer Comparison', '(customer) comparison',
    'Müşteri karşılaştırmasında rozet.', 'Müşteri tarafı rozet.', 'blocked', { blocker: 'Müşteri karşılaştırma ekranı bu oturumda usta rolünden açılamıyor.' }),
  badged(5, 'badge-criteria', 'Badge Criteria', '(UI) academy/trust',
    'Rozet kriterleri.', 'Kriter listesi.', 'icon', { label: /Akademi/i }),
  badged(6, 'performance-indicators', 'Performance Indicators', '/#/provider-home',
    'Performans göstergeleri.', 'Puan/metrik.', 'tab', { label: /Profil/i }),
  badged(7, 'badge-benefits', 'Badge Benefits', '(UI) trust benefits',
    'Rozet avantajları.', 'Avantaj açıklaması.', 'blocked', { blocker: 'Ayrı rozet avantajları ekranı yok.' }),
  badged(8, 'higher-trust-visibility', 'Higher-Trust Job Visibility', '/#/provider-home',
    'Yüksek güven iş görünürlüğü.', 'Öncelikli ilanlar.', 'goto'),
  badged(9, 'badge-suspension', 'Badge Suspension', '(admin) suspension',
    'Rozet askıya alma.', 'Askı durumu.', 'blocked', { blocker: 'Askıya alınmış rozetli persona sandbox’ta yok.' }),
  badged(10, 'badge-removal', 'Badge Removal', '(admin) removal',
    'Rozet kaldırma.', 'Kaldırılmış rozet.', 'blocked', { blocker: 'Rozet kaldırma senaryosu sandbox’ta yok.' }),
  badged(11, 'requalification', 'Requalification Path', '(UI) academy',
    'Yeniden yeterlilik yolu.', 'Akademi tamamlama.', 'icon', { label: /Akademi/i }),
];

const DISCOVERY_OPERATOR_SLIDES = [
  disc(1, 'discovery-dashboard', 'Discovery Dashboard', '/#/discovery-home',
    'Keşif operatörü ana panel.', 'Keşif talepleri sekmesi.', 'goto'),
  disc(2, 'assigned-inspections', 'Assigned Inspections', '/#/discovery-home',
    'Atanan keşifler.', 'Atama listesi.', 'goto'),
  disc(3, 'inspection-detail', 'Inspection Detail', '(UI) keşif detay',
    'Keşif detayı.', 'Detay kartı.', 'click', { text: /Detayı Gör|Keşife Başla/i }),
  disc(4, 'customer-scope', 'Customer Scope', '(UI) scope',
    'Müşteri kapsamı.', 'Kapsam özeti.', 'blocked', { blocker: 'Keşif detayı açılamadı.' }),
  disc(5, 'location-access', 'Location Access', '(UI) location',
    'Konum erişimi.', 'Yaklaşık konum.', 'blocked', { blocker: 'Aktif keşif ataması yok.' }),
  disc(6, 'appointment', 'Appointment', '(UI) schedule',
    'Randevu.', 'Randevu bilgisi.', 'blocked', { blocker: 'Randevulu keşif sandbox’ta yok.' }),
  disc(7, 'on-the-way', 'On the Way', '(workflow) discovery travel',
    'Yola çıkış.', 'Yola çıktım.', 'blocked', { blocker: 'Keşif yola çıkış durumu erişilemedi.' }),
  disc(8, 'arrived', 'Arrived', '(workflow) discovery arrive',
    'Varış.', 'Ulaştım.', 'blocked', { blocker: 'Keşif varış durumu erişilemedi.' }),
  disc(9, 'start-inspection', 'Start Inspection', '(workflow) start',
    'Keşfe başla.', 'Başlat.', 'blocked', { blocker: 'Keşif başlatma ekranı erişilemedi.' }),
  disc(10, 'measurements', 'Measurements', '(UI) measurements',
    'Ölçümler.', 'Ölçü formu.', 'blocked', { blocker: 'Ölçü ekranı erişilemedi.' }),
  disc(11, 'photos-videos', 'Photos / Videos', '(UI) media',
    'Foto/video.', 'Medya yükleme.', 'blocked', { blocker: 'Medya ekranı erişilemedi.' }),
  disc(12, 'scope-notes', 'Scope Notes', '(UI) notes',
    'Kapsam notları.', 'Not alanı.', 'blocked', { blocker: 'Rapor taslağı erişilemedi.' }),
  disc(13, 'risk-notes', 'Risk Notes', '(UI) risk',
    'Risk notları.', 'Risk alanı.', 'blocked', { blocker: 'Risk notu ekranı erişilemedi.' }),
  disc(14, 'required-trades', 'Required Trades', '(UI) trades',
    'Gerekli ustalar.', 'Usta listesi.', 'blocked', { blocker: 'İş planı ekranı erişilemedi.' }),
  disc(15, 'estimated-team', 'Estimated Team', '(UI) team estimate',
    'Tahmini ekip.', 'Ekip boyutu.', 'blocked', { blocker: 'Ekip tahmini ekranı erişilemedi.' }),
  disc(16, 'estimated-duration', 'Estimated Duration', '(UI) duration',
    'Tahmini süre.', 'Süre alanı.', 'blocked', { blocker: 'Süre tahmini erişilemedi.' }),
  disc(17, 'cost-estimate', 'Cost Estimate', '(UI) cost',
    'Maliyet tahmini.', 'Tahmini tutar.', 'blocked', { blocker: 'Maliyet ekranı erişilemedi.' }),
  disc(18, 'material-notes', 'Material Notes', '(UI) materials',
    'Malzeme notları.', 'Malzeme alanı.', 'blocked', { blocker: 'Malzeme notu erişilemedi.' }),
  disc(19, 'submit-report', 'Submit Report', '(workflow) submit report',
    'Rapor gönder.', 'Gönder aksiyonu.', 'blocked', { blocker: 'Tamamlanmış keşif raporu gönderilemedi.' }),
  disc(20, 'clarification', 'Clarification Request', '(workflow) clarification',
    'Açıklama talebi.', 'Talep formu.', 'blocked', { blocker: 'Açıklama talebi ekranı yok.' }),
  disc(21, 'project-desk-handoff', 'Project Desk Handoff', '(workflow) handoff',
    'Proje masası devir.', 'Devir durumu.', 'blocked', { blocker: 'Project Desk devir ekranı erişilemedi.' }),
  disc(22, 'audit-trail', 'Audit Trail', '(UI) audit',
    'Denetim izi.', 'Olay geçmişi.', 'blocked', { blocker: 'Denetim izi UI erişilemedi.' }),
  disc(23, 'recommendation-only', 'Recommendation-Only Authority', '/#/discovery-home',
    'Yalnızca öneri yetkisi.', 'Yayınlama yok uyarısı.', 'goto'),
  disc(24, 'cannot-publish', 'Cannot Publish / Finalize', '/#/discovery-home',
    'Yayınlama yasağı.', 'Finalize butonu yok.', 'goto'),
];

const TEAM_LEADER_SLIDES = [
  leader(1, 'team-dashboard', 'Team Dashboard', '/#/team-workspace', 'Ekip lideri paneli.', 'Projeler sekmesi.', 'goto'),
  leader(2, 'team-profile', 'Team Profile', '/#/team-workspace', 'Ekip profili.', 'Ekip bilgisi.', 'tab', { label: /Ekip/i }),
  leader(3, 'member-list', 'Member List', '/#/team-workspace', 'Üye listesi.', 'Üyeler.', 'tab', { label: /Ekip/i }),
  leader(4, 'invite-member', 'Invite Member', '(UI) invite', 'Üye davet.', 'Davet formu.', 'blocked', { blocker: 'Davet UI bu sandbox oturumunda açılamadı.' }),
  leader(5, 'accept-reject-member', 'Accept / Reject Member', '(UI) pending', 'Üye onayı.', 'Kabul/ret.', 'blocked', { blocker: 'Bekleyen üye talebi yok.' }),
  leader(6, 'assign-role', 'Assign Role', '(UI) role', 'Rol atama.', 'Rol seçimi.', 'blocked', { blocker: 'Rol atama ekranı erişilemedi.' }),
  leader(7, 'remove-member', 'Remove Member', '(UI) remove', 'Üye çıkarma.', 'Çıkar aksiyonu.', 'blocked', { blocker: 'Üye çıkarma senaryosu yok.' }),
  leader(8, 'team-jobs', 'Available Team Jobs', '/#/team-workspace', 'Ekip işleri.', 'Proje listesi.', 'tab', { label: /Projeler/i }),
  leader(9, 'team-job-detail', 'Team Job Detail', '(UI) project detail', 'Proje detayı.', 'Detay kartı.', 'click', { text: /Detay|Projeyi Aç/i }),
  leader(10, 'multi-trade-planning', 'Multi-Trade Planning', '(UI) planning', 'Çoklu usta planı.', 'Planlama.', 'tab', { label: /Planlama/i }),
  leader(11, 'team-offer', 'Team Offer', '/#/team-workspace', 'Ekip teklifi.', 'Teklif sekmesi.', 'tab', { label: /Teklifler/i }),
  leader(12, 'price-breakdown', 'Price Breakdown', '(UI) offer compose', 'Fiyat dökümü.', 'Kalem dökümü.', 'blocked', { blocker: 'Teklif oluşturma ekranı açılamadı.' }),
  leader(13, 'task-assignment', 'Member Task Assignment', '(UI) tasks', 'Görev atama.', 'Atama formu.', 'blocked', { blocker: 'Görev atama UI erişilemedi.' }),
  leader(14, 'team-schedule', 'Team Schedule', '/#/team-workspace', 'Ekip takvimi.', 'Planlama.', 'tab', { label: /Planlama/i }),
  leader(15, 'capacity', 'Capacity', '(UI) capacity', 'Kapasite.', 'Kapasite göstergesi.', 'blocked', { blocker: 'Kapasite ekranı ayrı rota değil.' }),
  leader(16, 'evidence-review', 'Evidence Review', '(UI) evidence', 'Kanıt inceleme.', 'Kanıt listesi.', 'blocked', { blocker: 'Kanıt inceleme erişilemedi.' }),
  leader(17, 'task-status', 'Task Status', '(UI) status', 'Görev durumu.', 'Durum kartları.', 'blocked', { blocker: 'Görev durumu ekranı erişilemedi.' }),
  leader(18, 'project-progress', 'Project Progress', '/#/team-workspace', 'Proje ilerlemesi.', 'İlerleme.', 'tab', { label: /Projeler/i }),
  leader(19, 'team-completion', 'Team Completion', '(workflow) complete', 'Ekip tamamlama.', 'Tamamla.', 'blocked', { blocker: 'Tamamlanmaya hazır ekip işi yok.' }),
  leader(20, 'dispute-responsibility', 'Dispute Responsibility', '(UI) dispute', 'Uyuşmazlık sorumluluğu.', 'Sorumluluk.', 'blocked', { blocker: 'Uyuşmazlık ekranı erişilemedi.' }),
  leader(21, 'performance', 'Performance', '/#/team-workspace', 'Performans.', 'Metrikler.', 'tab', { label: /Ekip/i }),
  leader(22, 'payout-split', 'Payout Split', '(UI) payout', 'Ödeme paylaşımı.', 'Paylaşım tablosu.', 'blocked', { blocker: 'Payout split uygulanmadı veya erişilemedi.' }),
];

const TEAM_MEMBER_SLIDES = [
  member(1, 'invitation', 'Team Invitation', '/#/team-workspace', 'Ekip daveti.', 'Davet kartı.', 'goto'),
  member(2, 'accept-reject', 'Accept / Reject Invitation', '(UI) invitation', 'Davet yanıtı.', 'Kabul/ret.', 'blocked', { blocker: 'Bekleyen davet sandbox’ta yok.' }),
  member(3, 'assigned-team', 'Assigned Team', '/#/team-workspace', 'Atanan ekip.', 'Ekip bilgisi.', 'goto'),
  member(4, 'task-list', 'Assigned Task List', '/#/team-workspace', 'Görev listesi.', 'Görevlerim.', 'tab', { label: /Görevlerim/i }),
  member(5, 'task-detail', 'Task Detail', '(UI) task detail', 'Görev detayı.', 'Detay.', 'click', { text: /Detay|Görev/i }),
  member(6, 'limited-customer-data', 'Limited Customer Data', '(UI) task scope', 'Sınırlı müşteri verisi.', 'Kapsam only.', 'blocked', { blocker: 'Aktif görev detayı açılamadı.' }),
  member(7, 'schedule', 'Schedule', '/#/team-workspace', 'Takvim.', 'Program.', 'tab', { label: /Görevlerim/i }),
  member(8, 'on-the-way', 'On the Way', '(workflow) travel', 'Yola çıkış.', 'Yola çıktım.', 'blocked', { blocker: 'Görev yola çıkış durumu yok.' }),
  member(9, 'start-task', 'Start Assigned Task', '(workflow) start', 'Görev başlat.', 'Başla.', 'blocked', { blocker: 'Başlatılabilir görev yok.' }),
  member(10, 'evidence-upload', 'Evidence Upload', '/#/team-workspace', 'Kanıt yükleme.', 'Kanıtlar sekmesi.', 'tab', { label: /Kanıtlar/i }),
  member(11, 'complete-task', 'Complete Task', '(workflow) complete', 'Görev tamamla.', 'Tamamla.', 'blocked', { blocker: 'Tamamlanacak görev yok.' }),
  member(12, 'team-communication', 'Team Communication', '/#/messages', 'Ekip iletişimi.', 'Mesajlar.', 'goto', { route: '/#/messages' }),
  member(13, 'escalate-leader', 'Escalate to Team Leader', '(UI) escalate', 'Lidere eskale.', 'Eskale aksiyonu.', 'blocked', { blocker: 'Eskale UI erişilemedi.' }),
  member(14, 'earnings-visibility', 'Earnings Visibility', '(UI) earnings', 'Kazanç görünürlüğü.', 'Kazanç özeti.', 'blocked', { blocker: 'Ekip üyesi kazanç ekranı yok.' }),
  member(15, 'leave-team', 'Leave Team', '(UI) leave', 'Ekipten ayrıl.', 'Ayrıl.', 'blocked', { blocker: 'Ayrılma akışı sandbox’ta test edilmedi.' }),
  member(16, 'removed-inactive', 'Removed / Inactive State', '(UI) inactive', 'Pasif üye.', 'Pasif durum.', 'blocked', { blocker: 'Pasif üye persona yok.' }),
];

const CORPORATE_CUSTOMER_SLIDES = [
  corp(1, 'corporate-entry', 'Corporate Entry', '/#/corporate-home', 'Kurumsal giriş.', 'Kurumsal panel.', 'goto'),
  corp(2, 'registration', 'Corporate Registration', '/#/corporate-home', 'Kurumsal kayıt.', 'Onboarding veya panel.', 'goto'),
  corp(3, 'company-profile', 'Company Profile', '/#/corporate-home', 'Şirket profili.', 'Organizasyon bilgisi.', 'goto'),
  corp(4, 'authorized-contact', 'Authorized Contact', '/#/corporate-home', 'Yetkili kişi.', 'İletişim.', 'tab', { label: /Hesap/i }),
  corp(5, 'company-user-roles', 'Company User Roles', '(UI) roles', 'Kullanıcı rolleri.', 'Rol yönetimi.', 'blocked', { blocker: 'Kurumsal rol yönetimi UI erişilemedi.' }),
  corp(6, 'branch-locations', 'Branch / Location Management', '/#/corporate-home', 'Şube/lokasyon.', 'Lokasyon listesi.', 'tab', { label: /Talepler/i }),
  corp(7, 'corporate-dashboard', 'Corporate Dashboard', '/#/corporate-home', 'Kurumsal dashboard.', 'Özet kartlar.', 'goto'),
  corp(8, 'create-request', 'Create Request', '/#/corporate-home', 'Talep oluştur.', 'Yeni talep.', 'tab', { label: /Talepler/i }),
  corp(9, 'multi-location-request', 'Multi-Location Request', '(UI) multi location', 'Çoklu lokasyon.', 'Lokasyon seçimi.', 'blocked', { blocker: 'Çoklu lokasyon talep sihirbazı açılamadı.' }),
  corp(10, 'recurring-request', 'Recurring Request', '/#/corporate-home', 'Periyodik talep.', 'Bakım planları.', 'tab', { label: /Bakım Planları/i }),
  corp(11, 'internal-approval', 'Internal Approval Workflow', '(UI) approval', 'İç onay.', 'Onay akışı.', 'blocked', { blocker: 'İç onay workflow UI erişilemedi.' }),
  corp(12, 'budget-limit', 'Budget Limit', '(UI) budget', 'Bütçe limiti.', 'Limit göstergesi.', 'blocked', { blocker: 'Bütçe limiti ekranı yok.' }),
  corp(13, 'request-approver', 'Request Approver', '(UI) approver', 'Onaylayıcı.', 'Onaylayıcı listesi.', 'blocked', { blocker: 'Onaylayıcı UI erişilemedi.' }),
  corp(14, 'offer-review', 'Offer Review', '/#/corporate-home', 'Teklif inceleme.', 'Teklifler.', 'tab', { label: /Talepler/i }),
  corp(15, 'provider-selection', 'Provider / Team Selection', '(UI) selection', 'Usta/ekip seçimi.', 'Seçim.', 'blocked', { blocker: 'Seçim ekranı erişilemedi.' }),
  corp(16, 'contract-documents', 'Contract / Documents', '(UI) contracts', 'Sözleşme.', 'Belgeler.', 'blocked', { blocker: 'Sözleşme ekranı erişilemedi.' }),
  corp(17, 'invoice-payment', 'Invoice / Payment Status', '(UI) payment', 'Fatura/ödeme.', 'Durum.', 'blocked', { blocker: 'Fatura ekranı erişilemedi.' }),
  corp(18, 'project-desk', 'Project Desk Routing', '(UI) project desk', 'Proje masası.', 'Yönlendirme.', 'blocked', { blocker: 'Project Desk kurumsal rotası erişilemedi.' }),
  corp(19, 'active-jobs', 'Active Jobs', '/#/corporate-home', 'Aktif işler.', 'Aktif liste.', 'goto'),
  corp(20, 'reports', 'Reports', '/#/corporate-home', 'Raporlar.', 'Rapor sekmesi.', 'tab', { label: /Raporlar/i }),
  corp(21, 'support', 'Support', '/#/messages', 'Destek.', 'Mesajlar.', 'goto'),
  corp(22, 'audit-history', 'Audit / History', '(UI) audit', 'Denetim geçmişi.', 'Geçmiş.', 'blocked', { blocker: 'Denetim geçmişi UI erişilemedi.' }),
  corp(23, 'access-denied', 'Access Denied', '/#/access-denied', 'Erişim reddi.', 'Red mesajı.', 'goto'),
  corp(24, 'inactive-user', 'Inactive User', '/#/account-inactive', 'Pasif kullanıcı.', 'Pasif mesajı.', 'goto'),
];

const ALL_SLIDES = [
  ...STANDARD_PROVIDER_SLIDES,
  ...BADGED_PROVIDER_SLIDES,
  ...DISCOVERY_OPERATOR_SLIDES,
  ...TEAM_LEADER_SLIDES,
  ...TEAM_MEMBER_SLIDES,
  ...CORPORATE_CUSTOMER_SLIDES,
];

module.exports = {
  ROLES,
  ALL_SLIDES,
  STANDARD_PROVIDER_SLIDES,
  BADGED_PROVIDER_SLIDES,
  DISCOVERY_OPERATOR_SLIDES,
  TEAM_LEADER_SLIDES,
  TEAM_MEMBER_SLIDES,
  CORPORATE_CUSTOMER_SLIDES,
};
