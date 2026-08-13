import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/dashboard_access.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/workspace_legal_activation_gate.dart';
import '../core/shell/adaptive_workspace_shell.dart';
import '../core/shell/shell_navigation.dart';
import '../core/shell/workspace_destinations.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../screens/account/workspace_account_screen.dart';
import '../screens/provider_discovery_active_screen.dart';
import '../core/time/turkish_relative_time.dart';
import '../widgets/provider/job_listing_card.dart';
import '../widgets/provider/provider_empty_state_card.dart';

/// Dedicated discovery-operator workspace — not the generic provider job board.
class ProviderDiscoveryHomeScreen extends ConsumerStatefulWidget {
  const ProviderDiscoveryHomeScreen({super.key, this.initialTabId});

  final String? initialTabId;

  @override
  ConsumerState<ProviderDiscoveryHomeScreen> createState() =>
      _ProviderDiscoveryHomeScreenState();
}

class _ProviderDiscoveryHomeScreenState
    extends ConsumerState<ProviderDiscoveryHomeScreen>
    with WorkspaceLegalGateMixin {
  int _tab = 0;
  Widget? _nestedPage;
  String? _nestedTitle;

  static const _workspace = WorkspaceKind.discoveryOperator;

  List<WorkspaceDestination> get _destinations =>
      WorkspaceDestinationCatalog.forKind(_workspace);

  @override
  void initState() {
    super.initState();
    final initial = widget.initialTabId?.trim();
    if (initial != null && initial.isNotEmpty) {
      final idx = _destinations.indexWhere((d) => d.id == initial);
      if (idx >= 0) _tab = idx;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      unawaited(
        checkWorkspaceLegalGate(
          ref: ref,
          actionKey: LegalProtectedAction.discoveryActivate,
          workspace: 'discovery_operator',
          personaRole: 'discovery_operator',
        ),
      );
    });
  }

  void _openNested({required String title, required Widget page}) {
    setState(() {
      _nestedTitle = title;
      _nestedPage = page;
    });
  }

  void _clearNested() {
    setState(() {
      _nestedTitle = null;
      _nestedPage = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ProviderDashboardGate(
      child: WorkspaceShellScope(
        workspace: _workspace,
        hasNested: _nestedPage != null,
        openNested: (open) {
          _openNested(title: open.title, page: open.page);
          if (open.selectDestinationId != null) {
            final idx = _destinations.indexWhere(
              (d) => d.id == open.selectDestinationId,
            );
            if (idx >= 0) setState(() => _tab = idx);
          }
        },
        clearNested: _clearNested,
        child: AdaptiveWorkspaceShell(
          workspace: _workspace,
          destinations: _destinations,
          selectedIndex: _tab,
          onDestinationSelected: (i) {
            _clearNested();
            setState(() => _tab = i);
          },
          title: _nestedTitle ?? 'Keşif Operatörü',
          showBack: _nestedPage != null,
          canPopNested: _nestedPage != null,
          onBack: _clearNested,
          actions: const [],
          body: _nestedPage ?? _tabBody(_destinations[_tab].id),
        ),
      ),
    );
  }

  Widget _tabBody(String id) {
    switch (id) {
      case 'discovery_requests':
        return _DiscoveryJobFeed(
          title: 'Keşif Talepleri',
          filter: _DiscoveryFeedFilter.openRequests,
          onOpenJob: (job) => _openNested(
            title: 'Keşif — ${job.title}',
            page: ProviderDiscoveryActiveScreen(jobId: job.id),
          ),
        );
      case 'active_discovery':
        return _DiscoveryJobFeed(
          title: 'Aktif Keşif',
          filter: _DiscoveryFeedFilter.active,
          onOpenJob: (job) => _openNested(
            title: 'Aktif Keşif',
            page: ProviderDiscoveryActiveScreen(jobId: job.id),
          ),
        );
      case 'reports':
        return const ProviderEmptyStateCard(
          message: 'Tamamlanan keşif raporlarınız burada listelenir.',
        );
      case 'account':
        return const WorkspaceAccountScreen(workspace: _workspace);
      default:
        return const SizedBox.shrink();
    }
  }
}

enum _DiscoveryFeedFilter { openRequests, active }

class _DiscoveryJobFeed extends ConsumerWidget {
  const _DiscoveryJobFeed({
    required this.title,
    required this.filter,
    required this.onOpenJob,
  });

  final String title;
  final _DiscoveryFeedFilter filter;
  final void Function(JobCard job) onOpenJob;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jobsAsync = ref.watch(pendingJobsProvider);
    return jobsAsync.when(
      data: (jobs) {
        final filtered = jobs.where((job) {
          if (job.visibleToDiscoveryProviders != true) return false;
          final status = (job.firestoreStatus).toLowerCase();
          switch (filter) {
            case _DiscoveryFeedFilter.openRequests:
              return status.contains('open') ||
                  status.contains('waiting') ||
                  status.contains('ready');
            case _DiscoveryFeedFilter.active:
              return status.contains('discovery') ||
                  status.contains('inspection') ||
                  status.contains('assigned');
          }
        }).toList();

        if (filtered.isEmpty) {
          return ProviderEmptyStateCard(
            message: filter == _DiscoveryFeedFilter.openRequests
                ? 'Şu an atanmayı bekleyen keşif talebi yok.'
                : 'Aktif keşif göreviniz bulunmuyor.',
          );
        }

        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: filtered.length,
          separatorBuilder: (_, __) => const SizedBox(height: 12),
          itemBuilder: (context, index) {
            final job = filtered[index];
            return JobListingCard(
              job: job,
              timeAgo: TurkishRelativeTime.format(job.createdAt),
              onOpenDetail: () => onOpenJob(job),
              onOfferTap: () => onOpenJob(job),
            );
          },
        );
      },
      loading: () => const Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (_, __) => const ProviderEmptyStateCard(
        message: 'Keşif listesi yüklenemedi. Lütfen tekrar deneyin.',
      ),
    );
  }
}
