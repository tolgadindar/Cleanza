import 'package:flutter/material.dart';

enum CrmSection {
  dashboard,
  inbox,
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
  commissionInvoices,
  institutionJobs,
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
  sellerProspects,
  sellerApplications,
}

/// Headings the CRM menu is grouped under (2026-12-20). The menu was one flat
/// alphabetical list of 41 screens, so the handful opened every day were lost
/// among the ones opened once a month.
enum CrmNavGroup { today, customer, providerSeller, money, growth, management }

extension CrmNavGroupX on CrmNavGroup {
  String get title => switch (this) {
    CrmNavGroup.today => 'Bugün',
    CrmNavGroup.customer => 'Müşteri',
    CrmNavGroup.providerSeller => 'Usta ve Satıcı',
    CrmNavGroup.money => 'Para',
    CrmNavGroup.growth => 'Büyüme',
    CrmNavGroup.management => 'Yönetim',
  };

  /// Rarely opened screens start folded. A section with a menu badge must
  /// never live in a group that starts folded, or its badge would be hidden.
  bool get collapsedByDefault => this == CrmNavGroup.management;
}

extension CrmSectionX on CrmSection {
  String get title => switch (this) {
    CrmSection.dashboard => 'Kontrol Paneli',
    CrmSection.inbox => 'Gelen Kutusu',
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
    CrmSection.commissionInvoices => 'Komisyon Faturaları',
    CrmSection.institutionJobs => 'Kurum İşleri',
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
    CrmSection.sellerProspects => 'Satıcı Adayları',
    CrmSection.sellerApplications => 'Satıcı Başvuruları',
  };

  IconData get icon => switch (this) {
    CrmSection.dashboard => Icons.dashboard_outlined,
    CrmSection.inbox => Icons.all_inbox_outlined,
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
    CrmSection.commissionInvoices => Icons.percent_outlined,
    CrmSection.institutionJobs => Icons.account_balance_outlined,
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
    CrmSection.sellerProspects => Icons.storefront_outlined,
    CrmSection.sellerApplications => Icons.assignment_ind_outlined,
  };

  /// Menu order: groups top to bottom, and inside a group the screens opened
  /// most often first. Every [CrmSection] appears exactly once (unit-tested).
  static const navGroups = <CrmNavGroup, List<CrmSection>>{
    CrmNavGroup.today: [
      CrmSection.dashboard,
      CrmSection.inbox,
      CrmSection.tasks,
      CrmSection.myQueue,
      CrmSection.followUps,
    ],
    CrmNavGroup.customer: [
      CrmSection.customers,
      CrmSection.jobs,
      CrmSection.supportCases,
      CrmSection.disputes,
      CrmSection.emergencyDispatch,
      CrmSection.projectDesk,
    ],
    CrmNavGroup.providerSeller: [
      CrmSection.sellerApplications,
      CrmSection.providers,
      CrmSection.providerCapabilityReview,
      CrmSection.products,
      CrmSection.sellerProspects,
      CrmSection.providerMap,
      CrmSection.academyCertifications,
      CrmSection.internalTeam,
    ],
    CrmNavGroup.money: [
      CrmSection.payments,
      CrmSection.institutionJobs,
      CrmSection.accounting,
      CrmSection.invoices,
      CrmSection.commissionInvoices,
      CrmSection.expenseVouchers,
      CrmSection.customerInvoiceHelper,
    ],
    CrmNavGroup.growth: [
      CrmSection.conversionAnalysis,
      CrmSection.pricingGrowth,
      CrmSection.broadcastMessaging,
      CrmSection.customAiCall,
      CrmSection.leaderboardRewards,
      CrmSection.academyManagement,
    ],
    CrmNavGroup.management: [
      CrmSection.staffManagement,
      CrmSection.supervisor,
      CrmSection.allUsers,
      CrmSection.marketLocations,
      CrmSection.scheduling,
      CrmSection.qualityControl,
      CrmSection.securityAudit,
      CrmSection.legalManagement,
      CrmSection.systemHealth,
      CrmSection.testTools,
      CrmSection.pilotReadiness,
      CrmSection.aiCopilot,
    ],
  };

  /// The menu for the sections this staff member may open: groups in order,
  /// each with its visible sections in menu order; empty groups are left out.
  /// A section missing from [navGroups] is not dropped: it lands under
  /// Yönetim, so a newly added screen can never vanish from the menu.
  static List<(CrmNavGroup, List<CrmSection>)> groupedMenu(
    Iterable<CrmSection> visible,
  ) {
    final remaining = visible.toSet();
    final result = <(CrmNavGroup, List<CrmSection>)>[];
    for (final group in CrmNavGroup.values) {
      final sections = [
        for (final section in navGroups[group] ?? const <CrmSection>[])
          if (remaining.remove(section)) section,
      ];
      if (group == CrmNavGroup.management && remaining.isNotEmpty) {
        sections.addAll(remaining.toList()..sort(compareTitles));
        remaining.clear();
      }
      if (sections.isNotEmpty) result.add((group, sections));
    }
    return result;
  }

  /// [groupedMenu] flattened: the single order the drawer, the rail and the
  /// "first screen this person may open" fallback all share.
  static List<CrmSection> menuOrder(Iterable<CrmSection> visible) => [
    for (final (_, sections) in groupedMenu(visible)) ...sections,
  ];

  /// Turkish alphabetical order (a b c ç d ... ı i ... o ö p r s ş t u ü v y
  /// z). It ordered the whole menu from 2026-10-03 until the menu was grouped
  /// (2026-12-20); now it only orders sections [navGroups] does not list.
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

  /// From `pendingProviderDocumentsProvider`, also filled client-side.
  static const providerDocumentsPendingKey = 'providerDocumentsPending';

  /// From `getAgentCrmDashboard`: IBAN/tax details waiting for review.
  static const providerFinancePendingKey = 'providerFinancePending';

  /// Quick leads (Halletsin or usta) not yet called: status 'new' or missing.
  static int newQuickLeadCount(List<Map<String, dynamic>>? leads) {
    if (leads == null) return 0;
    return leads
        .where((l) => ((l['status'] as String?) ?? 'new') == 'new')
        .length;
  }

  /// Pending-work count shown as an orange badge next to the menu entry, read
  /// from the `getAgentCrmDashboard` payload. Returns 0 (no badge) for sections
  /// without a pending-work counter or when the payload lacks the field.
  static int badgeCount(CrmSection section, Map<String, dynamic> dashboard) {
    final key = switch (section) {
      CrmSection.customers => halletsinNewLeadsKey,
      CrmSection.providers => providerQuickLeadsNewKey,
      CrmSection.providerCapabilityReview => providerDocumentsPendingKey,
      CrmSection.expenseVouchers => providerFinancePendingKey,
      CrmSection.myQueue => 'assignedCases',
      CrmSection.emergencyDispatch => 'emergencyCases',
      CrmSection.supportCases => 'openCases',
      CrmSection.tasks => 'overdueTasks',
      // No badge on Takipler: it opens the "Bugün" tab, so repeating the
      // overdue count there promised tasks that screen does not list.
      _ => null,
    };
    if (key == null) return 0;
    final value = dashboard[key];
    return value is num && value > 0 ? value.toInt() : 0;
  }

  /// Primary agent navigation (Phase 13 workspace).
  static const primaryNav = [
    CrmSection.dashboard,
    CrmSection.inbox,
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
