import 'package:flutter/material.dart';

/// CRM shell navigation sections (Phase 1 + placeholders for later phases).
enum CrmSection {
  dashboard,
  jobs,
  offers,
  providers,
  customers,
  accounting,
  taskQueue,
  locations,
  notifications,
  testTools,
  settings,
}

extension CrmSectionX on CrmSection {
  String get title => switch (this) {
        CrmSection.dashboard => 'Dashboard',
        CrmSection.jobs => 'İşler',
        CrmSection.offers => 'Teklifler',
        CrmSection.providers => 'Ustalar',
        CrmSection.customers => 'Müşteriler',
        CrmSection.accounting => 'Muhasebe',
        CrmSection.taskQueue => 'Görev Kuyruğu',
        CrmSection.locations => 'Konum Yönetimi',
        CrmSection.notifications => 'Bildirimler',
        CrmSection.testTools => 'Test Araçları',
        CrmSection.settings => 'Ayarlar / Yetkiler',
      };

  IconData get icon => switch (this) {
        CrmSection.dashboard => Icons.dashboard_outlined,
        CrmSection.jobs => Icons.work_outline,
        CrmSection.offers => Icons.local_offer_outlined,
        CrmSection.providers => Icons.engineering_outlined,
        CrmSection.customers => Icons.people_outline,
        CrmSection.accounting => Icons.account_balance_wallet_outlined,
        CrmSection.taskQueue => Icons.assignment_outlined,
        CrmSection.locations => Icons.map_outlined,
        CrmSection.notifications => Icons.notifications_outlined,
        CrmSection.testTools => Icons.science_outlined,
        CrmSection.settings => Icons.admin_panel_settings_outlined,
      };

  bool get isImplementedInPhase2 => switch (this) {
        CrmSection.dashboard ||
        CrmSection.jobs ||
        CrmSection.offers ||
        CrmSection.providers ||
        CrmSection.accounting ||
        CrmSection.taskQueue ||
        CrmSection.locations ||
        CrmSection.settings ||
        CrmSection.testTools =>
          true,
        _ => false,
      };
}

/// Preset tab when navigating from dashboard KPI cards to İşler screen.
enum CrmJobsTabPreset {
  all,
  newOpen,
  waitingOffer,
  hasOffers,
  paymentPending,
  active,
  otpPending,
  completed,
  cancelledProblem,
  discovery,
}

extension CrmJobsTabPresetX on CrmJobsTabPreset {
  String get label => switch (this) {
        CrmJobsTabPreset.all => 'Tüm İşler',
        CrmJobsTabPreset.newOpen => 'Yeni / Açık',
        CrmJobsTabPreset.waitingOffer => 'Teklif Bekleyen',
        CrmJobsTabPreset.hasOffers => 'Teklif Almış',
        CrmJobsTabPreset.paymentPending => 'Ödeme Bekleyen',
        CrmJobsTabPreset.active => 'Aktif İşler',
        CrmJobsTabPreset.otpPending => 'OTP Bekleyen',
        CrmJobsTabPreset.completed => 'Tamamlanan',
        CrmJobsTabPreset.cancelledProblem => 'İptal / Sorunlu',
        CrmJobsTabPreset.discovery => 'Keşif Gerektiren',
      };
}
