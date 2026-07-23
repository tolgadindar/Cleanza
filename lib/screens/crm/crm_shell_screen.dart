import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/auth_session_service.dart';
import '../../core/routing/app_routes_browser.dart' as browser;
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import 'crm_access_gate.dart';
import 'crm_accounting_screen.dart';
import 'crm_command_center_screen.dart';
import 'crm_customers_screen.dart';
import 'crm_jobs_screen.dart';
import 'crm_placeholder_section.dart';
import 'crm_provider_map_screen.dart';
import 'crm_providers_section.dart';
import 'crm_section.dart';
import 'crm_section_url_sync_stub.dart'
    if (dart.library.html) 'crm_section_url_sync_web.dart';
import 'crm_debug_nav_stub.dart'
    if (dart.library.html) 'crm_debug_nav_web.dart';
import 'widgets/crm_dashboard_widgets.dart';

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

  @override
  void initState() {
    super.initState();
    _applySectionFromBrowser();
    listenCrmSectionUrlChanges(_applySectionFromBrowser);
    if (kDebugMode) {
      exposeCrmSectionNavigator(_navigateFromDebugHook);
    }
  }

  void _navigateFromDebugHook(String section) {
    final mapped = switch (section.trim().toLowerCase()) {
      'customers' || 'musteriler' => CrmSection.customers,
      'providers' || 'ustalar' => CrmSection.providers,
      'provider-map' || 'provider_map' || 'providermap' => CrmSection.providerMap,
      'jobs' || 'isler' => CrmSection.jobs,
      'dashboard' => CrmSection.dashboard,
      _ => null,
    };
    if (mapped != null) _go(mapped);
  }

  CrmSection? _sectionFromBrowserQuery() {
    if (!kIsWeb) return null;
    final value = browser
        .readBrowserQueryParam('section')
        ?.trim()
        .toLowerCase();
    return switch (value) {
      'customers' || 'musteriler' => CrmSection.customers,
      'providers' || 'ustalar' => CrmSection.providers,
      'provider-map' ||
      'provider_map' ||
      'providermap' => CrmSection.providerMap,
      'jobs' || 'isler' => CrmSection.jobs,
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

  void _go(CrmSection section, {CrmJobsTabPreset? jobsTab}) {
    setState(() {
      _section = section;
      if (jobsTab != null) _jobsTab = jobsTab;
    });
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final useRail = constraints.maxWidth >= 1000;
        return Scaffold(
          backgroundColor: AppTheme.backgroundOlive,
          drawer: useRail ? null : _drawer(),
          body: SafeArea(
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
                icon: const Icon(Icons.menu, color: AppTheme.textCream),
              ),
            ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _section.title,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w800,
                    fontSize: 18,
                  ),
                ),
                Text(
                  email,
                  style: const TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Global arama',
            onPressed: () => _go(CrmSection.customers),
            icon: const Icon(Icons.search, color: AppTheme.textCream),
          ),
          crmRoleBadge(widget.staff.role),
          IconButton(
            tooltip: 'Çıkış',
            onPressed: () =>
                AuthSessionService.confirmSignOut(context: context, ref: ref),
            icon: const Icon(Icons.logout, color: AppTheme.textCream),
          ),
        ],
      ),
    );
  }

  Widget _rail() => NavigationRail(
    backgroundColor: AppTheme.surfaceOlive,
    selectedIndex: _section.index,
    onDestinationSelected: (index) => _go(CrmSection.values[index]),
    labelType: NavigationRailLabelType.all,
    selectedIconTheme: const IconThemeData(color: AppTheme.accentMustard),
    selectedLabelTextStyle: const TextStyle(
      color: AppTheme.accentMustard,
      fontSize: 10,
    ),
    unselectedIconTheme: const IconThemeData(color: AppTheme.secondaryGrey),
    unselectedLabelTextStyle: const TextStyle(
      color: AppTheme.secondaryGrey,
      fontSize: 10,
    ),
    destinations: [
      for (final section in CrmSection.values)
        NavigationRailDestination(
          icon: Icon(section.icon),
          label: Text(section.title),
        ),
    ],
  );

  Widget _drawer() => Drawer(
    backgroundColor: AppTheme.surfaceOlive,
    child: SafeArea(
      child: ListView(
        children: [
          const ListTile(
            title: Text(
              'Cleanza Admin',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          for (final section in CrmSection.values)
            ListTile(
              selected: section == _section,
              leading: Icon(
                section.icon,
                color: section == _section
                    ? AppTheme.accentMustard
                    : AppTheme.secondaryGrey,
              ),
              title: Text(
                section.title,
                style: const TextStyle(color: AppTheme.textCream),
              ),
              onTap: () {
                Navigator.pop(context);
                _go(section);
              },
            ),
        ],
      ),
    ),
  );

  Widget _body() => switch (_section) {
    CrmSection.dashboard => const CrmCommandCenterScreen(),
    CrmSection.customers => const CrmCustomersScreen(),
    CrmSection.providers => CrmProvidersSection(staff: widget.staff),
    CrmSection.providerMap => const CrmProviderMapScreen(),
    CrmSection.jobs => CrmJobsScreen(initialTab: _jobsTab),
    CrmSection.payments => const CrmPlaceholderSection(
      title: 'Ödemeler',
      subtitle:
          'RED / ödeme eksik • YELLOW / emanette • GREEN / hakediş onaylı',
    ),
    CrmSection.accounting => CrmAccountingScreen(staff: widget.staff),
    CrmSection.expenseVouchers => const CrmPlaceholderSection(
      title: 'Gider Pusulaları',
      subtitle: 'Muhasebe inceleme, imza, kanıt ve ödeme yetkilendirme',
    ),
    CrmSection.disputes => const CrmPlaceholderSection(
      title: 'Uyuşmazlıklar',
      subtitle: 'Açık uyuşmazlıklar ve kalite düzeltme süreçleri',
    ),
    CrmSection.securityAudit => const CrmPlaceholderSection(
      title: 'Güvenlik ve Denetim',
      subtitle: 'Değiştirilemez işlem ve konum erişim kayıtları',
    ),
    CrmSection.systemHealth => const CrmPlaceholderSection(
      title: 'Sistem Sağlığı',
      subtitle: 'Functions, callback, kuyruk ve hata göstergeleri',
    ),
  };
}
