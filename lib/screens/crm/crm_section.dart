import 'package:flutter/material.dart';

enum CrmSection {
  dashboard,
  customers,
  providers,
  providerMap,
  jobs,
  payments,
  accounting,
  expenseVouchers,
  disputes,
  staffManagement,
  marketLocations,
  securityAudit,
  systemHealth,
}

extension CrmSectionX on CrmSection {
  String get title => switch (this) {
    CrmSection.dashboard => 'Dashboard',
    CrmSection.customers => 'Müşteriler',
    CrmSection.providers => 'Ustalar',
    CrmSection.providerMap => 'Usta Haritası',
    CrmSection.jobs => 'İşler',
    CrmSection.payments => 'Ödemeler',
    CrmSection.accounting => 'Muhasebe',
    CrmSection.expenseVouchers => 'Gider Pusulaları',
    CrmSection.disputes => 'Uyuşmazlıklar',
    CrmSection.staffManagement => 'Çalışanlar',
    CrmSection.marketLocations => 'Lokasyon Yönetimi',
    CrmSection.securityAudit => 'Güvenlik ve Denetim',
    CrmSection.systemHealth => 'Sistem Sağlığı',
  };

  IconData get icon => switch (this) {
    CrmSection.dashboard => Icons.dashboard_outlined,
    CrmSection.customers => Icons.people_outline,
    CrmSection.providers => Icons.engineering_outlined,
    CrmSection.providerMap => Icons.map_outlined,
    CrmSection.jobs => Icons.work_outline,
    CrmSection.payments => Icons.payments_outlined,
    CrmSection.accounting => Icons.account_balance_wallet_outlined,
    CrmSection.expenseVouchers => Icons.receipt_long_outlined,
    CrmSection.disputes => Icons.gavel_outlined,
    CrmSection.staffManagement => Icons.badge_outlined,
    CrmSection.marketLocations => Icons.location_city_outlined,
    CrmSection.securityAudit => Icons.security_outlined,
    CrmSection.systemHealth => Icons.monitor_heart_outlined,
  };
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
