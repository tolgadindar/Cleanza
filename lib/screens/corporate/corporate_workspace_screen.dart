import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/legal/legal_acceptance_matrix.dart';
import '../../core/legal/workspace_legal_activation_gate.dart';
import '../../core/shell/adaptive_workspace_shell.dart';
import '../../core/shell/shell_navigation.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../core/workspace/corporate_membership_service.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/organization_model.dart';
import '../../screens/account/workspace_account_screen.dart';
import '../../services/organization_service.dart';
import 'corporate_dashboard_body.dart';
import 'corporate_maintenance_plans_body.dart';
import 'corporate_onboarding_screen.dart';
import 'corporate_team_body.dart';
import 'corporate_invoices_body.dart';
import '../../core/corporate/corporate_dashboard_snapshot.dart';
import '../../models/corporate_maintenance_plan.dart';
import '../../services/corporate_recurring_service.dart';
import '../../services/regulated_report_service.dart';

/// Canonical corporate workspace host with responsive navigation.
class CorporateWorkspaceScreen extends ConsumerStatefulWidget {
  const CorporateWorkspaceScreen({super.key, this.organizationId});

  final String? organizationId;

  @override
  ConsumerState<CorporateWorkspaceScreen> createState() =>
      _CorporateWorkspaceScreenState();
}

class _CorporateWorkspaceScreenState
    extends ConsumerState<CorporateWorkspaceScreen>
    with WorkspaceLegalGateMixin {
  static const _selectedOrgPrefKey = 'cleanza_selected_organization_id';

  int _tab = 0;
  Widget? _nestedPage;
  String? _nestedTitle;
  String? _selectedOrgId;
  late Future<_CorporateBootstrap> _bootstrapFuture;

  @override
  void initState() {
    super.initState();
    _selectedOrgId = widget.organizationId;
    _bootstrapFuture = _loadBootstrap();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      unawaited(
        checkWorkspaceLegalGate(
          ref: ref,
          actionKey: LegalProtectedAction.corporateOnboard,
          workspace: 'corporate',
          personaRole: 'corporate_requester',
        ),
      );
    });
  }

  Future<_CorporateBootstrap> _loadBootstrap() async {
    final uid = ref.read(currentUserProvider).valueOrNull?.uid;
    if (uid == null || uid.isEmpty) {
      return const _CorporateBootstrap(memberships: []);
    }
    final memberships = await OrganizationService().listMemberships(uid);
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_selectedOrgPrefKey);
    final selected =
        widget.organizationId ??
        saved ??
        (memberships.isNotEmpty ? memberships.first.organizationId : null);
    if (selected != null &&
        OrganizationService.canAccessOrganization(
          memberships: memberships,
          organizationId: selected,
        )) {
      _selectedOrgId = selected;
    } else {
      _selectedOrgId = null;
    }
    OrganizationModel? org;
    String? primaryServiceLocationId;
    if (_selectedOrgId != null) {
      org = await OrganizationService().getOrganization(_selectedOrgId!);
      primaryServiceLocationId = org?.primaryServiceLocationId;
      if (primaryServiceLocationId == null ||
          primaryServiceLocationId.isEmpty) {
        final locs = await OrganizationService().listServiceLocations(
          _selectedOrgId!,
        );
        if (locs.isNotEmpty) {
          primaryServiceLocationId = locs.first.serviceLocationId;
        }
      }
    }
    return _CorporateBootstrap(
      memberships: memberships,
      organization: org,
      primaryServiceLocationId: primaryServiceLocationId,
    );
  }

  Future<void> _selectOrganization(String organizationId) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_selectedOrgPrefKey, organizationId);
    setState(() {
      _selectedOrgId = organizationId;
      _bootstrapFuture = _loadBootstrap();
      _tab = 0;
      _nestedPage = null;
      _nestedTitle = null;
    });
  }

  void _openNested(WorkspaceNestedOpen open) {
    setState(() {
      _nestedPage = open.page;
      _nestedTitle = open.title;
    });
  }

  void _clearNested() {
    setState(() {
      _nestedPage = null;
      _nestedTitle = null;
    });
  }

  Future<void> _openOnboarding() async {
    final result = await Navigator.of(context).push<CreateOrganizationResult>(
      MaterialPageRoute(builder: (_) => const CorporateOnboardingScreen()),
    );
    if (result == null || !mounted) return;
    await _selectOrganization(result.organizationId);
  }

  @override
  Widget build(BuildContext context) {
    final destinations = WorkspaceDestinationCatalog.forKind(
      WorkspaceKind.corporate,
    );
    final safeIndex = _tab.clamp(0, destinations.length - 1);

    return WorkspaceShellScope(
      workspace: WorkspaceKind.corporate,
      hasNested: _nestedPage != null,
      openNested: _openNested,
      clearNested: _clearNested,
      child: AdaptiveWorkspaceShell(
        workspace: WorkspaceKind.corporate,
        destinations: destinations,
        selectedIndex: safeIndex,
        onDestinationSelected: (i) {
          if (_nestedPage != null) _clearNested();
          setState(() => _tab = i);
        },
        title: _nestedTitle ?? destinations[safeIndex].label,
        showBack: _nestedPage != null,
        canPopNested: _nestedPage != null,
        onBack: _clearNested,
        onOpenAccount: () {
          final accountIdx = destinations.indexWhere((d) => d.id == 'account');
          if (accountIdx >= 0) {
            if (_nestedPage != null) _clearNested();
            setState(() => _tab = accountIdx);
          }
        },
        body:
            _nestedPage ??
            FutureBuilder<_CorporateBootstrap>(
              future: _bootstrapFuture,
              builder: (context, snap) {
                if (snap.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }
                final data =
                    snap.data ?? const _CorporateBootstrap(memberships: []);
                return _bodyFor(destinations[safeIndex].id, data);
              },
            ),
      ),
    );
  }

  Widget _bodyFor(String destinationId, _CorporateBootstrap data) {
    final orgId = data.organization?.organizationId ?? _selectedOrgId;
    final locId = data.primaryServiceLocationId;
    switch (destinationId) {
      case 'account':
        return const WorkspaceAccountScreen(workspace: WorkspaceKind.corporate);
      case 'requests':
        if (orgId == null || orgId.isEmpty) {
          return const _CorporatePlaceholderBody(
            title: 'Talepler',
            subtitle: 'Önce bir kurum seçin veya oluşturun.',
          );
        }
        return CorporateRequestsBody(
          organizationId: orgId,
          organizationName: data.organization?.displayName,
          serviceLocationId: locId,
        );
      case 'maintenance':
        return CorporateMaintenancePlansBody(
          organizationName: data.organization?.displayName,
          organizationId: orgId,
          serviceLocationId: locId,
        );
      case 'reports':
        return _CorporateReportsHost(
          organizationId: orgId,
          organizationName: data.organization?.displayName,
        );
      case 'team':
        if (orgId == null || orgId.isEmpty) {
          return const _CorporatePlaceholderBody(
            title: 'Ekip',
            subtitle: 'Önce bir kurum seçin veya oluşturun.',
          );
        }
        return CorporateTeamBody(
          organizationId: orgId,
          membership: OrganizationService.membershipFor(
            memberships: data.memberships,
            organizationId: orgId,
          ),
        );
      case 'invoices':
        if (orgId == null || orgId.isEmpty) {
          return const _CorporatePlaceholderBody(
            title: 'Faturalar',
            subtitle: 'Önce bir kurum seçin veya oluşturun.',
          );
        }
        return CorporateInvoicesBody(
          organizationId: orgId,
          membership: OrganizationService.membershipFor(
            memberships: data.memberships,
            organizationId: orgId,
          ),
        );
      case 'home':
      default:
        if (data.memberships.isEmpty) {
          return CorporateOnboardingBody(onStart: _openOnboarding);
        }
        if (_selectedOrgId == null ||
            !OrganizationService.canAccessOrganization(
              memberships: data.memberships,
              organizationId: _selectedOrgId ?? '',
            )) {
          return CorporateOrganizationPickerBody(
            memberships: data.memberships
                .map(
                  (m) => CorporateOrganizationSummary(
                    organizationId: m.organizationId,
                    displayName:
                        m.organizationName ??
                        data.organization?.displayName ??
                        m.organizationId,
                    membershipRole: m.role,
                  ),
                )
                .toList(),
            onSelected: _selectOrganization,
            onCreateNew: _openOnboarding,
          );
        }
        return _CorporateHomeDashboardHost(
          organization: data.organization,
          membership: OrganizationService.membershipFor(
            memberships: data.memberships,
            organizationId: _selectedOrgId!,
          ),
          onSwitchOrganization: () {
            setState(() {
              _selectedOrgId = null;
            });
          },
          onCreateNew: _openOnboarding,
          onCreateRequest: () => setState(() => _tab = 1),
          onOpenMaintenance: () => setState(() => _tab = 2),
        );
    }
  }
}

class _CorporateBootstrap {
  const _CorporateBootstrap({
    required this.memberships,
    this.organization,
    this.primaryServiceLocationId,
  });

  final List<OrganizationMemberModel> memberships;
  final OrganizationModel? organization;
  final String? primaryServiceLocationId;
}

class CorporateOnboardingBody extends StatelessWidget {
  const CorporateOnboardingBody({super.key, this.onStart});

  final VoidCallback? onStart;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        const Text(
          'Kurumsal çalışma alanı',
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 22,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'Henüz bir kuruma bağlı değilsiniz. Kurum oluşturarak şube, '
          'hizmet konumu ve üyelik kaydını başlatabilirsiniz.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.85),
            height: 1.45,
          ),
        ),
        const SizedBox(height: 24),
        FilledButton.icon(
          onPressed: onStart,
          icon: const Icon(Icons.add_business),
          label: const Text('Kurum oluştur'),
          style: FilledButton.styleFrom(
            backgroundColor: AppTheme.accentMustard,
            foregroundColor: Colors.black,
          ),
        ),
      ],
    );
  }
}

class CorporateOrganizationPickerBody extends StatelessWidget {
  const CorporateOrganizationPickerBody({
    super.key,
    required this.memberships,
    this.selectedOrganizationId,
    this.onSelected,
    this.onCreateNew,
  });

  final List<CorporateOrganizationSummary> memberships;
  final String? selectedOrganizationId;
  final ValueChanged<String>? onSelected;
  final VoidCallback? onCreateNew;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        const Text(
          'Kurum seçin',
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 20,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          'Hesabınıza bağlı gerçek üyelikler listelenir. Kurumlar arası veri izolasyonu uygulanır.',
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.8)),
        ),
        const SizedBox(height: 16),
        ...memberships.map((m) {
          final selected = m.organizationId == selectedOrganizationId;
          return ListTile(
            contentPadding: EdgeInsets.zero,
            leading: Icon(
              selected ? Icons.business : Icons.business_outlined,
              color: AppTheme.accentMustard,
            ),
            title: Text(
              m.displayName,
              style: const TextStyle(color: AppTheme.textCream),
            ),
            subtitle: Text(
              m.membershipRole ?? m.organizationId,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 12,
              ),
            ),
            trailing: selected
                ? const Icon(Icons.check, color: AppTheme.accentMustard)
                : null,
            onTap: () => onSelected?.call(m.organizationId),
          );
        }),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: onCreateNew,
          icon: const Icon(Icons.add),
          label: const Text('Yeni kurum oluştur'),
        ),
      ],
    );
  }
}

class CorporateHomeBody extends StatelessWidget {
  const CorporateHomeBody({
    super.key,
    required this.organization,
    required this.membership,
    this.onSwitchOrganization,
    this.onCreateNew,
  });

  final OrganizationModel? organization;
  final OrganizationMemberModel? membership;
  final VoidCallback? onSwitchOrganization;
  final VoidCallback? onCreateNew;

  @override
  Widget build(BuildContext context) {
    final name = organization?.displayName ?? 'Kurum';
    final role = membership?.role;
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        Text(
          name,
          style: const TextStyle(
            color: AppTheme.textCream,
            fontSize: 22,
            fontWeight: FontWeight.w800,
          ),
        ),
        if (role != null) ...[
          const SizedBox(height: 6),
          Text(
            'Rol: $role',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.75)),
          ),
        ],
        const SizedBox(height: 16),
        Text(
          'Kurumsal talepler Cleanza’nın mevcut proje → faz → iş paketi → '
          'teklif → ödeme → icra → kabul zincirini kullanır.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.85),
            height: 1.45,
          ),
        ),
        const SizedBox(height: 20),
        TextButton(
          onPressed: onSwitchOrganization,
          child: const Text('Kurum değiştir'),
        ),
        TextButton(
          onPressed: onCreateNew,
          child: const Text('Yeni kurum oluştur'),
        ),
      ],
    );
  }
}

class _CorporatePlaceholderBody extends StatelessWidget {
  const _CorporatePlaceholderBody({
    required this.title,
    required this.subtitle,
    this.organizationName,
  });

  final String title;
  final String subtitle;
  final String? organizationName;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        Text(
          title,
          style: const TextStyle(
            color: AppTheme.textCream,
            fontSize: 20,
            fontWeight: FontWeight.w800,
          ),
        ),
        if ((organizationName ?? '').isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(
            organizationName!,
            style: TextStyle(
              color: AppTheme.accentMustard.withValues(alpha: 0.9),
            ),
          ),
        ],
        const SizedBox(height: 12),
        Text(
          subtitle,
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.85),
            height: 1.45,
          ),
        ),
      ],
    );
  }
}

class _CorporateHomeDashboardHost extends StatelessWidget {
  const _CorporateHomeDashboardHost({
    required this.organization,
    required this.membership,
    this.onSwitchOrganization,
    this.onCreateNew,
    this.onCreateRequest,
    this.onOpenMaintenance,
  });

  final OrganizationModel? organization;
  final OrganizationMemberModel? membership;
  final VoidCallback? onSwitchOrganization;
  final VoidCallback? onCreateNew;
  final VoidCallback? onCreateRequest;
  final VoidCallback? onOpenMaintenance;

  @override
  Widget build(BuildContext context) {
    final orgId = organization?.organizationId;
    if (orgId == null || orgId.isEmpty) {
      return CorporateHomeBody(
        organization: organization,
        membership: membership,
        onSwitchOrganization: onSwitchOrganization,
        onCreateNew: onCreateNew,
      );
    }
    final recurring = CorporateRecurringService();
    return StreamBuilder<List<CorporateMaintenancePlan>>(
      stream: recurring.watchPlans(orgId),
      builder: (context, planSnap) {
        return StreamBuilder<List<MaintenanceOccurrence>>(
          stream: recurring.watchOccurrences(orgId),
          builder: (context, occSnap) {
            return FutureBuilder<List<Map<String, dynamic>>>(
              future: recurring.listOrgJobs(orgId),
              builder: (context, jobSnap) {
                return FutureBuilder<List<CorporateReportRecord>>(
                  future: RegulatedReportService().listOrgReports(orgId),
                  builder: (context, reportSnap) {
                    final snapshot = CorporateDashboardSnapshot.build(
                      jobs: jobSnap.data ?? const [],
                      plans: planSnap.data ?? const [],
                      occurrences: occSnap.data ?? const [],
                      reports: reportSnap.data ?? const [],
                      nowUtc: DateTime.now().toUtc(),
                    );
                    return Column(
                      children: [
                        Expanded(
                          child: CorporateDashboardBody(
                            snapshot: snapshot,
                            organizationName: organization?.displayName,
                            onCreateRequest: onCreateRequest,
                            onOpenMaintenance: onOpenMaintenance,
                          ),
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                          child: Row(
                            children: [
                              TextButton(
                                onPressed: onSwitchOrganization,
                                child: const Text('Kurum değiştir'),
                              ),
                              TextButton(
                                onPressed: onCreateNew,
                                child: const Text('Yeni kurum'),
                              ),
                            ],
                          ),
                        ),
                      ],
                    );
                  },
                );
              },
            );
          },
        );
      },
    );
  }
}

class _CorporateReportsHost extends StatelessWidget {
  const _CorporateReportsHost({this.organizationId, this.organizationName});

  final String? organizationId;
  final String? organizationName;

  @override
  Widget build(BuildContext context) {
    if (organizationId == null || organizationId!.isEmpty) {
      return _CorporatePlaceholderBody(
        title: 'Raporlar',
        subtitle: 'Önce bir kurum seçin.',
        organizationName: organizationName,
      );
    }
    return FutureBuilder<List<CorporateReportRecord>>(
      future: RegulatedReportService().listOrgReports(organizationId!),
      builder: (context, snap) {
        final reports = snap.data ?? const [];
        final byLocation = <String, List<CorporateReportRecord>>{};
        for (final r in reports) {
          final key = r.serviceLocationId ?? 'unknown';
          byLocation.putIfAbsent(key, () => []).add(r);
        }
        return CorporateReportsBody(
          reports: reports,
          locationHistory: byLocation.entries
              .map(
                (e) => CorporateLocationHistoryEntry(
                  serviceLocationId: e.key,
                  records: e.value,
                ),
              )
              .toList(),
          organizationName: organizationName,
        );
      },
    );
  }
}
