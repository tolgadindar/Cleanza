import 'package:flutter/material.dart';

enum CrmSection {
  dashboard,
  myQueue,
  customers,
  providers,
  allUsers,
  jobs,
  projectDesk,
  emergencyDispatch,
  supportCases,
  tasks,
  followUps,
  disputes,
  pricingGrowth,
  conversionAnalysis,
  broadcastMessaging,
  qualityControl,
  scheduling,
  marketLocations,
  aiCopilot,
  pilotReadiness,
  staffManagement,
  supervisor,
  providerMap,
  payments,
  accounting,
  expenseVouchers,
  invoices,
  customerInvoiceHelper,
  securityAudit,
  legalManagement,
  academyManagement,
  academyCertifications,
  providerCapabilityReview,
  products,
  internalTeam,
  leaderboardRewards,
  systemHealth,
  testTools,
  customAiCall,
}

extension CrmSectionX on CrmSection {
  String get title => switch (this) {
    CrmSection.dashboard => 'Kontrol Paneli',
    CrmSection.myQueue => 'Benim Kuyruğum',
    CrmSection.customers => 'Müşteriler',
    CrmSection.providers => 'Ustalar',
    CrmSection.allUsers => 'Tüm Kullanıcılar',
    CrmSection.jobs => 'İşler',
    CrmSection.projectDesk => 'Proje Masası',
    CrmSection.emergencyDispatch => 'Acil Sevk',
    CrmSection.supportCases => 'Destek Kayıtları',
    CrmSection.tasks => 'Görevler',
    CrmSection.followUps => 'Takipler',
    CrmSection.disputes => 'Uyuşmazlıklar',
    CrmSection.pricingGrowth => 'Fiyatlandırma ve Büyüme',
    CrmSection.conversionAnalysis => 'Dönüşüm Analizi',
    CrmSection.broadcastMessaging => 'Toplu Mesaj',
    CrmSection.qualityControl => 'Kalite Kontrol',
    CrmSection.scheduling => 'Takvim ve Kapasite',
    CrmSection.marketLocations => 'Lokasyon Yönetimi',
    CrmSection.aiCopilot => 'AI Copilot',
    CrmSection.pilotReadiness => 'Pilot Hazırlığı',
    CrmSection.staffManagement => 'Çalışanlar',
    CrmSection.supervisor => 'Süpervizör',
    CrmSection.providerMap => 'Usta Haritası',
    CrmSection.payments => 'Ödemeler',
    CrmSection.accounting => 'Muhasebe',
    CrmSection.expenseVouchers => 'Gider Pusulaları',
    CrmSection.invoices => 'Faturalar',
    CrmSection.customerInvoiceHelper => 'Müşteri E-Fatura Yardımcısı',
    CrmSection.securityAudit => 'Güvenlik ve Denetim',
    CrmSection.legalManagement => 'Hukuki Yayın',
    CrmSection.academyManagement => 'Akademi Yönetimi',
    CrmSection.academyCertifications => 'Usta Sertifikaları',
    CrmSection.providerCapabilityReview => 'Usta Belge Onayı',
    CrmSection.products => 'Ürünler',
    CrmSection.internalTeam => 'Cleanza Ekibi',
    CrmSection.leaderboardRewards => 'Cleanza Ligi Ödülleri',
    CrmSection.systemHealth => 'Sistem Sağlığı',
    CrmSection.testTools => 'Test Araçları',
    CrmSection.customAiCall => 'Özel AI Araması',
  };

  IconData get icon => switch (this) {
    CrmSection.dashboard => Icons.dashboard_outlined,
    CrmSection.myQueue => Icons.inbox_outlined,
    CrmSection.customers => Icons.people_outline,
    CrmSection.providers => Icons.engineering_outlined,
    CrmSection.allUsers => Icons.contacts_outlined,
    CrmSection.jobs => Icons.work_outline,
    CrmSection.projectDesk => Icons.architecture_outlined,
    CrmSection.emergencyDispatch => Icons.emergency_outlined,
    CrmSection.supportCases => Icons.support_agent_outlined,
    CrmSection.tasks => Icons.task_alt_outlined,
    CrmSection.followUps => Icons.schedule_outlined,
    CrmSection.disputes => Icons.gavel_outlined,
    CrmSection.pricingGrowth => Icons.trending_up_outlined,
    CrmSection.conversionAnalysis => Icons.insights_outlined,
    CrmSection.broadcastMessaging => Icons.campaign_outlined,
    CrmSection.qualityControl => Icons.verified_outlined,
    CrmSection.scheduling => Icons.calendar_month_outlined,
    CrmSection.marketLocations => Icons.location_city_outlined,
    CrmSection.aiCopilot => Icons.smart_toy_outlined,
    CrmSection.pilotReadiness => Icons.flight_takeoff_outlined,
    CrmSection.staffManagement => Icons.badge_outlined,
    CrmSection.supervisor => Icons.supervisor_account_outlined,
    CrmSection.providerMap => Icons.map_outlined,
    CrmSection.payments => Icons.payments_outlined,
    CrmSection.accounting => Icons.account_balance_wallet_outlined,
    CrmSection.expenseVouchers => Icons.receipt_long_outlined,
    CrmSection.invoices => Icons.description_outlined,
    CrmSection.customerInvoiceHelper => Icons.request_quote_outlined,
    CrmSection.securityAudit => Icons.security_outlined,
    CrmSection.legalManagement => Icons.gavel_outlined,
    CrmSection.academyManagement => Icons.school_outlined,
    CrmSection.academyCertifications => Icons.workspace_premium_outlined,
    CrmSection.providerCapabilityReview => Icons.verified_user_outlined,
    CrmSection.products => Icons.inventory_2_outlined,
    CrmSection.internalTeam => Icons.shield_outlined,
    CrmSection.leaderboardRewards => Icons.emoji_events_outlined,
    CrmSection.systemHealth => Icons.monitor_heart_outlined,
    CrmSection.testTools => Icons.build_outlined,
    CrmSection.customAiCall => Icons.phone_in_talk_outlined,
  };

  /// Turkish alphabetical order for the CRM menu (a b c ç d ... ı i ... o ö p r
  /// s ş t u ü v y z) - the menu used to follow the order the sections were
  /// added in, which read as random to the owner (2026-10-03).
  static int compareTitles(CrmSection a, CrmSection b) {
    const alphabet = 'abcçdefgğhıijklmnoöprsştuüvyz';
    String fold(String title) =>
        title.replaceAll('İ', 'i').replaceAll('I', 'ı').toLowerCase();
    int rank(String ch) {
      final i = alphabet.indexOf(ch);
      return i >= 0 ? i : alphabet.length + ch.codeUnitAt(0);
    }

    final ta = fold(a.title);
    final tb = fold(b.title);
    final n = ta.length < tb.length ? ta.length : tb.length;
    for (var i = 0; i < n; i++) {
      final diff = rank(ta[i]) - rank(tb[i]);
      if (diff != 0) return diff;
    }
    return ta.length - tb.length;
  }

  /// Badge keys filled client-side (not by `getAgentCrmDashboard`) from the
  /// live `customerQuickLeadsProvider` / `providerQuickLeadsProvider` streams.
  static const halletsinNewLeadsKey = 'halletsinNewLeads';
  static const providerQuickLeadsNewKey = 'providerQuickLeadsNew';

  /// Quick leads (Halletsin or usta) not yet called: status 'new' or missing.
  static int newQuickLeadCount(List<Map<String, dynamic>>? leads) {
    if (leads == null) return 0;
    return leads.where((l) => ((l['status'] as String?) ?? 'new') == 'new').length;
  }

  /// Pending-work count shown as an orange badge next to the menu entry, read
  /// from the `getAgentCrmDashboard` payload. Returns 0 (no badge) for sections
  /// without a pending-work counter or when the payload lacks the field.
  static int badgeCount(CrmSection section, Map<String, dynamic> dashboard) {
    final key = switch (section) {
      CrmSection.customers => halletsinNewLeadsKey,
      CrmSection.providers => providerQuickLeadsNewKey,
      CrmSection.myQueue => 'assignedCases',
      CrmSection.emergencyDispatch => 'emergencyCases',
      CrmSection.supportCases => 'openCases',
      CrmSection.tasks => 'overdueTasks',
      CrmSection.followUps => 'overdueTasks',
      _ => null,
    };
    if (key == null) return 0;
    final value = dashboard[key];
    return value is num && value > 0 ? value.toInt() : 0;
  }

  /// Primary agent navigation (Phase 13 workspace).
  static const primaryNav = [
    CrmSection.dashboard,
    CrmSection.myQueue,
    CrmSection.customers,
    CrmSection.providers,
    CrmSection.allUsers,
    CrmSection.jobs,
    CrmSection.projectDesk,
    CrmSection.emergencyDispatch,
    CrmSection.supportCases,
    CrmSection.tasks,
    CrmSection.followUps,
    CrmSection.disputes,
    CrmSection.pricingGrowth,
    CrmSection.qualityControl,
    CrmSection.scheduling,
    CrmSection.marketLocations,
    CrmSection.aiCopilot,
    CrmSection.pilotReadiness,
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
