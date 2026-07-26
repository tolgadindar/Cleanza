import 'package:flutter/material.dart';

enum CrmSection {
  dashboard,
  myQueue,
  customers,
  providers,
  jobs,
  emergencyDispatch,
  supportCases,
  tasks,
  followUps,
  disputes,
  qualityControl,
  scheduling,
  marketLocations,
  staffManagement,
  supervisor,
  providerMap,
  payments,
  accounting,
  expenseVouchers,
  securityAudit,
  systemHealth,
}

extension CrmSectionX on CrmSection {
  String get title => switch (this) {
    CrmSection.dashboard => 'Kontrol Paneli',
    CrmSection.myQueue => 'Benim Kuyruğum',
    CrmSection.customers => 'Müşteriler',
    CrmSection.providers => 'Ustalar',
    CrmSection.jobs => 'İşler',
    CrmSection.emergencyDispatch => 'Acil Sevk',
    CrmSection.supportCases => 'Destek Kayıtları',
    CrmSection.tasks => 'Görevler',
    CrmSection.followUps => 'Takipler',
    CrmSection.disputes => 'Uyuşmazlıklar',
    CrmSection.qualityControl => 'Kalite Kontrol',
    CrmSection.scheduling => 'Takvim ve Kapasite',
    CrmSection.marketLocations => 'Lokasyon Yönetimi',
    CrmSection.staffManagement => 'Çalışanlar',
    CrmSection.supervisor => 'Süpervizör',
    CrmSection.providerMap => 'Usta Haritası',
    CrmSection.payments => 'Ödemeler',
    CrmSection.accounting => 'Muhasebe',
    CrmSection.expenseVouchers => 'Gider Pusulaları',
    CrmSection.securityAudit => 'Güvenlik ve Denetim',
    CrmSection.systemHealth => 'Sistem Sağlığı',
  };

  IconData get icon => switch (this) {
    CrmSection.dashboard => Icons.dashboard_outlined,
    CrmSection.myQueue => Icons.inbox_outlined,
    CrmSection.customers => Icons.people_outline,
    CrmSection.providers => Icons.engineering_outlined,
    CrmSection.jobs => Icons.work_outline,
    CrmSection.emergencyDispatch => Icons.emergency_outlined,
    CrmSection.supportCases => Icons.support_agent_outlined,
    CrmSection.tasks => Icons.task_alt_outlined,
    CrmSection.followUps => Icons.schedule_outlined,
    CrmSection.disputes => Icons.gavel_outlined,
    CrmSection.qualityControl => Icons.verified_outlined,
    CrmSection.scheduling => Icons.calendar_month_outlined,
    CrmSection.marketLocations => Icons.location_city_outlined,
    CrmSection.staffManagement => Icons.badge_outlined,
    CrmSection.supervisor => Icons.supervisor_account_outlined,
    CrmSection.providerMap => Icons.map_outlined,
    CrmSection.payments => Icons.payments_outlined,
    CrmSection.accounting => Icons.account_balance_wallet_outlined,
    CrmSection.expenseVouchers => Icons.receipt_long_outlined,
    CrmSection.securityAudit => Icons.security_outlined,
    CrmSection.systemHealth => Icons.monitor_heart_outlined,
  };

  /// Primary agent navigation (Phase 13 workspace).
  static const primaryNav = [
    CrmSection.dashboard,
    CrmSection.myQueue,
    CrmSection.customers,
    CrmSection.providers,
    CrmSection.jobs,
    CrmSection.emergencyDispatch,
    CrmSection.supportCases,
    CrmSection.tasks,
    CrmSection.followUps,
    CrmSection.disputes,
    CrmSection.qualityControl,
    CrmSection.scheduling,
    CrmSection.marketLocations,
    CrmSection.staffManagement,
  ];
}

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
