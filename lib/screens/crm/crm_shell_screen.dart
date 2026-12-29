import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/routing/app_routes_browser.dart' as browser;
import '../../config/build_info.dart';
import '../../services/crm_workspace_service.dart';
import '../../services/staff_management_service.dart';
import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import 'crm_payments_screen.dart';
import 'crm_access_gate.dart';
import 'crm_accounting_screen.dart';
import '../../features/auth/controller/firestore_provider.dart';
import 'crm_agent_dashboard_screen.dart';
import 'crm_agent_tasks_screen.dart';
import 'crm_cases_screen.dart';
import 'crm_custom_ai_call_screen.dart';
import 'crm_all_users_screen.dart';
import 'crm_customers_screen.dart';
import 'crm_jobs_screen.dart';
import 'crm_inbox.dart';
import 'crm_inbox_screen.dart';
import 'crm_my_queue_screen.dart';
import 'crm_placeholder_section.dart';
import 'crm_global_search_screen.dart';
import 'crm_provider_map_screen.dart';
import 'crm_project_desk_screen.dart';
import 'crm_providers_section.dart';
import 'crm_section.dart';
import 'crm_section_url_sync_stub.dart'
    if (dart.library.html) 'crm_section_url_sync_web.dart';
import 'crm_debug_nav_stub.dart'
    if (dart.library.html) 'crm_debug_nav_web.dart';
import 'crm_staff_management_screen.dart';
import 'crm_academy_certifications_screen.dart';
import 'crm_academy_management_screen.dart';
import 'crm_provider_capability_review_screen.dart';
import 'crm_products_screen.dart';
import 'crm_seller_prospects_screen.dart';
import 'crm_seller_applications_screen.dart';
import 'crm_internal_team_screen.dart';
import 'crm_leaderboard_rewards_screen.dart';
import 'crm_test_tools_screen.dart';
import 'crm_legal_management_screen.dart';
import 'crm_market_locations_screen.dart';
import 'crm_disputes_workspace_screen.dart';
import 'crm_expense_voucher_reviews_screen.dart';
import 'crm_invoices_screen.dart';
import 'crm_commission_invoices_screen.dart';
import 'crm_institution_jobs_screen.dart';
import 'crm_customer_invoice_helper_screen.dart';
import 'crm_pricing_growth_screen.dart';
import 'crm_conversion_analysis_screen.dart';
import 'crm_broadcast_messaging_screen.dart';
import 'crm_rehber_chat_screen.dart';
import 'crm_pilot_readiness_screen.dart';
import 'crm_quality_control_screen.dart';
import 'crm_schedule_screen.dart';
import 'crm_supervisor_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';
import 'widgets/crm_grouped_menu.dart';
import '../../widgets/assistant/cleanza_assistant_role.dart';
import '../../widgets/assistant/cleanza_assistant_launcher.dart';
import '../../widgets/branding/cleanza_home_logo.dart';
import '../../widgets/shell/global_account_menu.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/shell_back_scope.dart';
import '../../core/shell/workspace_destinations.dart';

const double _crmRailDestinationExtent = 72;
const double _crmRailVerticalReserve = 24;

bool crmShouldUseNavigationRail({
  required double width,
  required double height,
  required int destinationCount,
}) {
  if (width < 1000 || destinationCount <= 0) return false;
  final requiredHeight =
      destinationCount * _crmRailDestinationExtent + _crmRailVerticalReserve;
  return height >= requiredHeight;
}

class CrmShellScreen extends ConsumerWidget {
  const CrmShellScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) =>
      CrmAccessGate(builder: (context, staff) => _CrmShellBody(staff: staff));
}

class _CrmShellBody extends ConsumerStatefulWidget {
  const _CrmShellBody({required this.staff});
  final StaffModel staff;

  @override
  ConsumerState<_CrmShellBody> createState() => _CrmShellBodyState();
}

class _CrmShellBodyState extends ConsumerState<_CrmShellBody> {
  CrmSection _section = CrmSection.dashboard;
  CrmJobsTabPreset _jobsTab = CrmJobsTabPreset.all;
  static bool _ownerBootstrapScheduled = false;
  static const _badgeRefreshInterval = Duration(seconds: 60);
  Map<String, dynamic> _badgeData = const {};

  /// Dashboard counters plus live quick-lead counts; rebuilt every build.
  Map<String, dynamic> _menuBadgeData = const {};
  Timer? _badgeTimer;
  final _scaffoldKey = GlobalKey<ScaffoldState>();

  /// System back with the phone menu open closes the menu, nothing else.
  bool _closeOpenDrawer() {
    final scaffold = _scaffoldKey.currentState;
    if (scaffold == null || !scaffold.isDrawerOpen) return false;
    scaffold.closeDrawer();
    return true;
  }

  @override
  void initState() {
    super.initState();
    _applySectionFromBrowser();
    listenCrmSectionUrlChanges(_applySectionFromBrowser);
    if (kDebugMode) {
      exposeCrmSectionNavigator(_navigateFromDebugHook);
    }
    _scheduleProtectedOwnerBootstrapOnce();
    _loadBadges();
    _badgeTimer = Timer.periodic(_badgeRefreshInterval, (_) => _loadBadges());
  }

  @override
  void dispose() {
    _badgeTimer?.cancel();
    super.dispose();
  }

  /// Menu badges reuse the dashboard counters; a failed refresh keeps the last
  /// numbers instead of blanking the menu.
  Future<void> _loadBadges() async {
    try {
      final data = await CrmWorkspaceService().getAgentDashboard(
        environment: widget.staff.environment,
        testRunId: widget.staff.testRunId,
      );
      if (!mounted) return;
      setState(() => _badgeData = data);
    } catch (e) {
      debugPrint('[CrmShell] menu badge refresh failed: $e');
    }
  }

  Widget _badge(CrmSection section) {
    final count = CrmSectionX.badgeCount(section, _menuBadgeData);
    if (count == 0) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(
        color: CleanzaColors.accentOrange,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Text(
        count > 99 ? '99+' : '$count',
        style: const TextStyle(
          color: Colors.black,
          fontSize: 11,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }

  void _scheduleProtectedOwnerBootstrapOnce() {
    if (_ownerBootstrapScheduled) return;
    final staff = widget.staff;
    if (!staff.isProtectedSuperAdmin &&
        staff.uid != StaffModel.protectedSuperAdminUid) {
      return;
    }
    _ownerBootstrapScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      try {
        await StaffManagementService().ensureProtectedSuperAdmin();
      } catch (e) {
        debugPrint('[CrmShell] ensureProtectedSuperAdmin bootstrap failed: $e');
        /* server bootstrap is best-effort; nav uses protected owner UID */
      }
    });
  }

  void _navigateFromDebugHook(String section) {
    final mapped = switch (section.trim().toLowerCase()) {
      'customers' || 'musteriler' => CrmSection.customers,
      'providers' || 'ustalar' => CrmSection.providers,
      'allusers' || 'all-users' || 'tumkullanicilar' => CrmSection.allUsers,
      'provider-map' ||
      'provider_map' ||
      'providermap' => CrmSection.providerMap,
      'jobs' || 'isler' => CrmSection.jobs,
      'products' || 'urunler' || 'ürünler' => CrmSection.products,
      'sellerprospects' ||
      'seller-prospects' ||
      'saticiadaylari' ||
      'satici-adaylari' => CrmSection.sellerProspects,
      'satici-basvurulari' => CrmSection.sellerApplications,
      'staff' ||
      'staffmanagement' ||
      'calisanlar' ||
      'çalışanlar' => CrmSection.staffManagement,
      'marketlocations' ||
      'market_locations' ||
      'lokasyon' ||
      'lokasyonlar' => CrmSection.marketLocations,
      'dashboard' => CrmSection.dashboard,
      _ => null,
    };
    if (mapped != null) _go(mapped);
  }

  CrmSection? _sectionFromBrowserQuery() {
    if (!kIsWeb) return null;
    // Açılış adresindeki `?section=` (Navigator adresi yeniden yazınca
    // kaybolur) bir kez kullanılır; sonra canlı hash sorgusu.
    final value =
        (browser.takeStartupQueryParam('section') ??
                browser.readBrowserQueryParam('section'))
            ?.trim()
            .toLowerCase();
    return switch (value) {
      'customers' || 'musteriler' => CrmSection.customers,
      'providers' || 'ustalar' => CrmSection.providers,
      'allusers' || 'all-users' || 'tumkullanicilar' => CrmSection.allUsers,
      'provider-map' ||
      'provider_map' ||
      'providermap' => CrmSection.providerMap,
      'jobs' || 'isler' => CrmSection.jobs,
      'products' || 'urunler' || 'ürünler' => CrmSection.products,
      'sellerprospects' ||
      'seller-prospects' ||
      'saticiadaylari' ||
      'satici-adaylari' => CrmSection.sellerProspects,
      'satici-basvurulari' => CrmSection.sellerApplications,
      'staff' ||
      'staffmanagement' ||
      'staff_management' ||
      'calisanlar' ||
      'çalışanlar' => CrmSection.staffManagement,
      'marketlocations' ||
      'market_locations' ||
      'lokasyon' ||
      'lokasyonlar' => CrmSection.marketLocations,
      'dashboard' => CrmSection.dashboard,
      _ => null,
    };
  }

  void _applySectionFromBrowser() {
    final section = _sectionFromBrowserQuery();
    if (section != null && section != _section) {
      setState(() => _section = section);
    }
  }

  List<CrmSection> get _visibleSections => CrmSectionX.menuOrder(
    [
      ...CrmSectionX.primaryNav,
      if (CrmPermissionGuard.canGrowthAnalytics(widget.staff))
        CrmSection.conversionAnalysis,
      if (CrmPermissionGuard.canSupervise(widget.staff)) CrmSection.supervisor,
      if (CrmPermissionGuard.canViewProviderMap(widget.staff))
        CrmSection.providerMap,
      if (CrmPermissionGuard.canMessagingRead(widget.staff))
        CrmSection.broadcastMessaging,
      if (CrmPermissionGuard.canViewPayments(widget.staff)) CrmSection.payments,
      if (CrmPermissionGuard.canViewAccounting(widget.staff))
        CrmSection.accounting,
      if (CrmPermissionGuard.canManagePayouts(widget.staff))
        CrmSection.expenseVouchers,
      if (CrmPermissionGuard.canViewPayments(widget.staff)) CrmSection.invoices,
      if (CrmPermissionGuard.canViewAccounting(widget.staff))
        CrmSection.customerInvoiceHelper,
      if (CrmPermissionGuard.canViewAccounting(widget.staff))
        CrmSection.commissionInvoices,
      if (CrmPermissionGuard.canViewAccounting(widget.staff))
        CrmSection.institutionJobs,
      if (CrmPermissionGuard.canViewAuditLogs(widget.staff))
        CrmSection.securityAudit,
      if (widget.staff.isProtectedSuperAdmin || widget.staff.isAdminRole)
        CrmSection.legalManagement,
      if (CrmPermissionGuard.canAcademyContentManage(widget.staff))
        CrmSection.academyManagement,
      if (CrmPermissionGuard.canAcademyCertificationsManage(widget.staff))
        CrmSection.academyCertifications,
      if (CrmPermissionGuard.canReviewProviderCapabilities(widget.staff))
        CrmSection.providerCapabilityReview,
      if (CrmPermissionGuard.canViewProducts(widget.staff)) CrmSection.products,
      if (CrmPermissionGuard.canManageInternalTeam(widget.staff))
        CrmSection.internalTeam,
      if (CrmPermissionGuard.canGrowthAnalytics(widget.staff))
        CrmSection.leaderboardRewards,
      if (widget.staff.isProtectedSuperAdmin || widget.staff.isAdminRole)
        CrmSection.systemHealth,
      if (widget.staff.isProtectedSuperAdmin || widget.staff.isAdminRole)
        CrmSection.testTools,
      if (CrmPermissionGuard.canManageCases(widget.staff))
        CrmSection.customAiCall,
      if (CrmPermissionGuard.canWorkSellerProspects(widget.staff))
        CrmSection.sellerProspects,
      if (CrmPermissionGuard.canWorkSellerProspects(widget.staff))
        CrmSection.sellerApplications,
    ].where(
      (section) =>
          CrmPermissionGuard.sectionAllowed(widget.staff, section.name),
    ),
  );

  void _go(CrmSection section, {CrmJobsTabPreset? jobsTab}) {
    if (!CrmPermissionGuard.sectionAllowed(widget.staff, section.name)) return;
    setState(() {
      _section = section;
      if (jobsTab != null) _jobsTab = jobsTab;
    });
    _loadBadges();
  }

  @override
  Widget build(BuildContext context) {
    _menuBadgeData = {
      ..._badgeData,
      CrmSectionX.halletsinNewLeadsKey: CrmSectionX.newQuickLeadCount(
        ref.watch(customerQuickLeadsProvider).valueOrNull,
      ),
      CrmSectionX.providerQuickLeadsNewKey: CrmSectionX.newQuickLeadCount(
        ref.watch(providerQuickLeadsProvider).valueOrNull,
      ),
      CrmSectionX.providerDocumentsPendingKey: crmInboxProviderDocuments(
        ref.watch(pendingProviderDocumentsProvider).valueOrNull ?? const [],
      ).length,
    };
    final visibleSections = _visibleSections;
    if (visibleSections.isNotEmpty && !visibleSections.contains(_section)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        if (!visibleSections.contains(_section)) {
          setState(() => _section = visibleSections.first);
        }
      });
    }
    return LayoutBuilder(
      builder: (context, constraints) {
        final useRail = crmShouldUseNavigationRail(
          width: constraints.maxWidth,
          height: constraints.maxHeight,
          destinationCount: visibleSections.length,
        );
        final shell = Scaffold(
          key: _scaffoldKey,
          backgroundColor: AppTheme.backgroundOlive,
          drawer: useRail ? null : _drawer(),
          body: SafeArea(
            child: CleanzaAssistantOverlay(
              role: widget.staff.isAdminRole
                  ? CleanzaAssistantRole.admin
                  : CleanzaAssistantRole.crm,
              staff: widget.staff,
              enabled: _section != CrmSection.aiCopilot,
              bottomOffset: 16,
              child: Row(
                children: [
                  if (useRail) _rail(),
                  Expanded(
                    child: Column(
                      children: [
                        _header(useRail),
                        Expanded(child: _body()),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
        // Sections are shell state, not routes: system back returns to the
        // section opened before this one, then to the first section.
        return ShellBackScope<CrmSection>(
          current: _section,
          home:
              visibleSections.isEmpty ||
                  visibleSections.contains(CrmSection.dashboard)
              ? CrmSection.dashboard
              : visibleSections.first,
          onSelect: _go,
          interceptBack: _closeOpenDrawer,
          child: shell,
        );
      },
    );
  }

  Widget _header(bool useRail) {
    final email =
        FirebaseAuth.instance.currentUser?.email ?? widget.staff.email;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      color: AppTheme.surfaceOlive,
      child: Row(
        children: [
          if (!useRail)
            Builder(
              builder: (context) => IconButton(
                onPressed: () => Scaffold.of(context).openDrawer(),
                icon: Icon(Icons.menu, color: AppTheme.textCream),
              ),
            ),
          CleanzaHomeLogo(onTap: () => _go(CrmSection.dashboard)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _section.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w800,
                    fontSize: 18,
                  ),
                ),
                Text(
                  email,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Global arama',
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute<void>(
                  fullscreenDialog: true,
                  builder: (_) => Scaffold(
                    backgroundColor: AppTheme.backgroundOlive,
                    appBar: const CleanzaWorkspaceAppBar(
                      workspace: WorkspaceKind.admin,
                      title: 'Global Arama',
                    ),
                    body: CrmGlobalSearchScreen(staff: widget.staff),
                  ),
                ),
              );
            },
            icon: Icon(Icons.search, color: AppTheme.textCream),
          ),
          crmRoleBadge(widget.staff.role),
          const GlobalAccountMenu(workspace: WorkspaceKind.admin),
          const SizedBox(width: 4),
        ],
      ),
    );
  }

  Widget _rail() {
    final sections = _visibleSections;
    final selectedIndex = sections
        .indexOf(_section)
        .clamp(0, sections.length - 1);
    return NavigationRail(
      backgroundColor: AppTheme.surfaceOlive,
      selectedIndex: selectedIndex,
      onDestinationSelected: (index) => _go(sections[index]),
      labelType: NavigationRailLabelType.all,
      selectedIconTheme: IconThemeData(color: AppTheme.accentMustard),
      selectedLabelTextStyle: TextStyle(
        color: AppTheme.accentMustard,
        fontSize: 10,
      ),
      unselectedIconTheme: IconThemeData(color: AppTheme.secondaryGrey),
      unselectedLabelTextStyle: TextStyle(
        color: AppTheme.secondaryGrey,
        fontSize: 10,
      ),
      destinations: [
        for (final section in sections)
          NavigationRailDestination(
            icon: Badge(
              isLabelVisible:
                  CrmSectionX.badgeCount(section, _menuBadgeData) > 0,
              backgroundColor: CleanzaColors.accentOrange,
              textColor: Colors.black,
              label: Text('${CrmSectionX.badgeCount(section, _menuBadgeData)}'),
              child: Icon(section.icon),
            ),
            label: Text(section.title),
          ),
      ],
    );
  }

  Widget _drawer() => Drawer(
    backgroundColor: AppTheme.surfaceOlive,
    child: SafeArea(
      child: ListView(
        children: [
          ListTile(
            title: Text(
              'Cleanza Company Admin',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          CrmGroupedMenu(
            sections: _visibleSections,
            selected: _section,
            badgeBuilder: _badge,
            onSelected: (section) {
              Navigator.pop(context);
              _go(section);
            },
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
            child: Text(
              'Sürüm: $kBuildId',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _body() => switch (_section) {
    CrmSection.dashboard => CrmAgentDashboardScreen(
      staff: widget.staff,
      onOpenSection: (section) => _go(section),
    ),
    CrmSection.inbox => CrmInboxScreen(
      staff: widget.staff,
      onOpenSection: (section) => _go(section),
    ),
    CrmSection.myQueue => CrmMyQueueScreen(staff: widget.staff),
    CrmSection.customers => CrmCustomersScreen(staff: widget.staff),
    CrmSection.providers => CrmProvidersSection(staff: widget.staff),
    CrmSection.allUsers => CrmAllUsersScreen(staff: widget.staff),
    CrmSection.providerMap => CrmProviderMapScreen(
      staff: widget.staff,
      mode: CrmProviderMapMode.map,
    ),
    CrmSection.jobs => CrmJobsScreen(initialTab: _jobsTab),
    CrmSection.projectDesk => CrmProjectDeskScreen(staff: widget.staff),
    CrmSection.emergencyDispatch => CrmProviderMapScreen(
      staff: widget.staff,
      mode: CrmProviderMapMode.emergency,
    ),
    CrmSection.supportCases => CrmCasesScreen(staff: widget.staff),
    CrmSection.tasks => CrmAgentTasksScreen(staff: widget.staff),
    CrmSection.followUps => CrmAgentTasksScreen(
      staff: widget.staff,
      view: 'today',
    ),
    CrmSection.disputes => CrmDisputesWorkspaceScreen(staff: widget.staff),
    CrmSection.pricingGrowth => CrmPricingGrowthScreen(staff: widget.staff),
    CrmSection.conversionAnalysis => CrmConversionAnalysisScreen(
      staff: widget.staff,
    ),
    CrmSection.broadcastMessaging => CrmBroadcastMessagingScreen(
      staff: widget.staff,
    ),
    CrmSection.qualityControl => CrmQualityControlScreen(staff: widget.staff),
    CrmSection.scheduling => CrmScheduleScreen(staff: widget.staff),
    CrmSection.staffManagement => CrmStaffManagementScreen(staff: widget.staff),
    CrmSection.marketLocations => CrmMarketLocationsScreen(staff: widget.staff),
    CrmSection.aiCopilot => CrmRehberChatScreen(staff: widget.staff),
    CrmSection.pilotReadiness => CrmPilotReadinessScreen(staff: widget.staff),
    CrmSection.supervisor => CrmSupervisorScreen(staff: widget.staff),
    CrmSection.payments => CrmPaymentsScreen(staff: widget.staff),
    CrmSection.accounting => CrmAccountingScreen(staff: widget.staff),
    CrmSection.expenseVouchers => CrmExpenseVoucherReviewsScreen(
      staff: widget.staff,
    ),
    CrmSection.invoices => CrmInvoicesScreen(staff: widget.staff),
    CrmSection.customerInvoiceHelper => CrmCustomerInvoiceHelperScreen(
      staff: widget.staff,
    ),
    CrmSection.commissionInvoices => CrmCommissionInvoicesScreen(
      staff: widget.staff,
    ),
    CrmSection.institutionJobs => CrmInstitutionJobsScreen(
      staff: widget.staff,
    ),
    CrmSection.securityAudit => const CrmPlaceholderSection(
      title: 'Güvenlik ve Denetim',
      subtitle: 'Değiştirilemez işlem ve konum erişim kayıtları',
    ),
    CrmSection.legalManagement => CrmLegalManagementScreen(staff: widget.staff),
    CrmSection.academyManagement => CrmAcademyManagementScreen(
      staff: widget.staff,
    ),
    CrmSection.academyCertifications => CrmAcademyCertificationsScreen(
      staff: widget.staff,
    ),
    CrmSection.providerCapabilityReview => CrmProviderCapabilityReviewScreen(
      staff: widget.staff,
    ),
    CrmSection.products => CrmProductsScreen(staff: widget.staff),
    CrmSection.internalTeam => CrmInternalTeamScreen(staff: widget.staff),
    CrmSection.leaderboardRewards => CrmLeaderboardRewardsScreen(
      staff: widget.staff,
    ),
    CrmSection.systemHealth => const CrmPlaceholderSection(
      title: 'Sistem Sağlığı',
      subtitle: 'Functions, callback, kuyruk ve hata göstergeleri',
    ),
    CrmSection.testTools => const CrmTestToolsScreen(),
    CrmSection.customAiCall => CrmCustomAiCallScreen(staff: widget.staff),
    CrmSection.sellerProspects => CrmSellerProspectsScreen(staff: widget.staff),
    CrmSection.sellerApplications => const CrmSellerApplicationsScreen(),
  };
}
