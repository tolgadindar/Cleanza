import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/auth_session_service.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import 'crm_access_gate.dart';
import 'crm_accounting_screen.dart';
import 'crm_dashboard_section.dart';
import 'crm_jobs_screen.dart';
import 'crm_location_screen.dart';
import 'crm_offers_section.dart';
import 'crm_placeholder_section.dart';
import 'crm_providers_section.dart';
import 'crm_section.dart';
import 'crm_settings_screen.dart';
import 'crm_task_queue_screen.dart';
import 'crm_test_tools_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

/// Structured CRM shell — navigation rail / drawer + section body.
class CrmShellScreen extends ConsumerWidget {
  const CrmShellScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return CrmAccessGate(
      builder: (context, staff) => _CrmShellBody(staff: staff),
    );
  }
}

class _CrmShellBody extends ConsumerStatefulWidget {
  const _CrmShellBody({required this.staff});

  final StaffModel staff;

  @override
  ConsumerState<_CrmShellBody> createState() => _CrmShellBodyState();
}

class _CrmShellBodyState extends ConsumerState<_CrmShellBody> {
  CrmSection _section = CrmSection.dashboard;
  CrmJobsTabPreset? _jobsTabPreset;

  void _goToSection(CrmSection section, {CrmJobsTabPreset? jobsTab}) {
    setState(() {
      _section = section;
      _jobsTabPreset = jobsTab;
    });
    if (Scaffold.of(context).isDrawerOpen) {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final useRail = constraints.maxWidth >= 900;
        return Scaffold(
          backgroundColor: AppTheme.backgroundOlive,
          drawer: useRail ? null : _buildDrawer(),
          body: SafeArea(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (useRail) _buildNavigationRail(),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _buildHeader(useRail: useRail),
                      Expanded(child: _buildSectionBody()),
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

  Widget _buildHeader({required bool useRail}) {
    final user = FirebaseAuth.instance.currentUser;
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        border: Border(
          bottom: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.25)),
        ),
      ),
      child: Row(
        children: [
          if (!useRail)
            IconButton(
              icon: const Icon(Icons.menu, color: AppTheme.textCream),
              onPressed: () => Scaffold.of(context).openDrawer(),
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
                  user?.email ?? widget.staff.email,
                  style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                ),
              ],
            ),
          ),
          crmRoleBadge(widget.staff.role),
          const SizedBox(width: 8),
          IconButton(
            tooltip: 'Çıkış',
            onPressed: () => AuthSessionService.confirmSignOut(context: context, ref: ref),
            icon: const Icon(Icons.logout, color: AppTheme.textCream, size: 20),
          ),
        ],
      ),
    );
  }

  Widget _buildNavigationRail() {
    return NavigationRail(
      backgroundColor: AppTheme.surfaceOlive,
      selectedIndex: _section.index,
      onDestinationSelected: (index) => _goToSection(CrmSection.values[index]),
      labelType: NavigationRailLabelType.all,
      selectedIconTheme: const IconThemeData(color: AppTheme.accentMustard),
      unselectedIconTheme: IconThemeData(color: AppTheme.textCream.withValues(alpha: 0.65)),
      selectedLabelTextStyle: const TextStyle(
        color: AppTheme.accentMustard,
        fontSize: 11,
        fontWeight: FontWeight.w600,
      ),
      unselectedLabelTextStyle: TextStyle(
        color: AppTheme.textCream.withValues(alpha: 0.65),
        fontSize: 11,
      ),
      destinations: [
        for (final section in CrmSection.values)
          NavigationRailDestination(
            icon: Icon(section.icon),
            label: Text(section.title, textAlign: TextAlign.center),
          ),
      ],
    );
  }

  Widget _buildDrawer() {
    return Drawer(
      backgroundColor: AppTheme.surfaceOlive,
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.symmetric(vertical: 8),
          children: [
            const Padding(
              padding: EdgeInsets.all(16),
              child: Text(
                'Cleanza CRM',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w800,
                  fontSize: 18,
                ),
              ),
            ),
            for (final section in CrmSection.values)
              ListTile(
                leading: Icon(
                  section.icon,
                  color: _section == section
                      ? AppTheme.accentMustard
                      : AppTheme.textCream.withValues(alpha: 0.7),
                ),
                title: Text(
                  section.title,
                  style: TextStyle(
                    color: _section == section
                        ? AppTheme.accentMustard
                        : AppTheme.textCream,
                    fontWeight:
                        _section == section ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
                selected: _section == section,
                onTap: () => _goToSection(section),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildSectionBody() {
    switch (_section) {
      case CrmSection.dashboard:
        return CrmDashboardSection(
          staff: widget.staff,
          onNavigateToJobs: (tab) => _goToSection(CrmSection.jobs, jobsTab: tab),
          onNavigateToProviders: () => _goToSection(CrmSection.providers),
        );
      case CrmSection.jobs:
        return CrmJobsScreen(initialTab: _jobsTabPreset ?? CrmJobsTabPreset.all);
      case CrmSection.offers:
        return const CrmOffersSection();
      case CrmSection.providers:
        return CrmProvidersSection(staff: widget.staff);
      case CrmSection.testTools:
        return _TestToolsLauncher(staff: widget.staff);
      case CrmSection.customers:
        return const CrmPlaceholderSection(title: 'Müşteriler');
      case CrmSection.accounting:
        return CrmAccountingScreen(staff: widget.staff);
      case CrmSection.taskQueue:
        return CrmTaskQueueScreen(staff: widget.staff);
      case CrmSection.locations:
        return CrmLocationScreen(staff: widget.staff);
      case CrmSection.notifications:
        return const CrmPlaceholderSection(title: 'Bildirimler');
      case CrmSection.settings:
        return CrmSettingsScreen(staff: widget.staff);
    }
  }
}

class _TestToolsLauncher extends StatelessWidget {
  const _TestToolsLauncher({required this.staff});

  final StaffModel staff;

  @override
  Widget build(BuildContext context) {
    if (!canManageCrmTestAccounts(staff)) {
      return const CrmPlaceholderSection(
        title: 'Test Araçları',
        subtitle: 'Bu alanı görüntüleme yetkiniz yok.',
      );
    }
    return Center(
      child: ElevatedButton.icon(
        onPressed: () {
          Navigator.of(context).push(
            MaterialPageRoute<void>(builder: (_) => const CrmTestToolsScreen()),
          );
        },
        icon: const Icon(Icons.science_outlined),
        label: const Text('Test Araçlarını Aç'),
        style: ElevatedButton.styleFrom(
          backgroundColor: AppTheme.accentMustard,
          foregroundColor: AppTheme.backgroundOlive,
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
        ),
      ),
    );
  }
}
