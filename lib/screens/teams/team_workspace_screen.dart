import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/legal/legal_acceptance_matrix.dart';
import '../../core/legal/workspace_legal_activation_gate.dart';
import '../../core/services/service_catalog_id_resolver.dart';
import '../../core/shell/adaptive_workspace_shell.dart';
import '../../core/shell/shell_navigation.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/super_test/super_test_persona.dart';
import '../../core/super_test/super_test_persona_registry.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/teams/team_constants.dart';
import '../../core/teams/team_eligibility_service.dart';
import '../../core/teams/team_project_status_labels.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/team_member_model.dart';
import '../../models/team_model.dart';
import '../../models/team_project_package_model.dart';
import '../../screens/account/workspace_account_screen.dart';
import '../../services/team_service.dart';
import 'team_create_wizard_screen.dart';
import 'team_invitations_screen.dart';
import 'team_offer_compose_screen.dart';
import 'team_project_execution_screen.dart';

export 'team_offer_compose_screen.dart' show TeamOfferComposeScreen;

@visibleForTesting
bool teamWorkspaceCanPrepareOffers(SuperTestPersona persona) =>
    SuperTestPersonaRegistry.exposesOwnerControls(persona);

/// Ayrı ekip kabuğu — provider/discovery ile karıştırılmaz.
/// Super Test: [persona] scopes tabs and owner controls.
class TeamWorkspaceScreen extends ConsumerStatefulWidget {
  const TeamWorkspaceScreen({
    super.key,
    this.teamId,
    this.persona,
    this.openPackageId,
  });

  final String? teamId;
  final SuperTestPersona? persona;
  final String? openPackageId;

  @override
  ConsumerState<TeamWorkspaceScreen> createState() =>
      _TeamWorkspaceScreenState();
}

class _TeamWorkspaceScreenState extends ConsumerState<TeamWorkspaceScreen>
    with WorkspaceLegalGateMixin {
  int _tab = 0;
  String? _selectedTeamId;
  bool _openedPackage = false;
  Widget? _nestedPage;
  String? _nestedTitle;
  bool _nestedDirty = false;
  bool _legalGateTeamIdScheduled = false;
  SuperTestPersona? _resolvedRealPersona;

  /// Falls back to the signed-in user's real membership role — resolved by
  /// [_scheduleTeamLegalGate] from `TeamMemberModel.isTeamLeaderRole`, not
  /// guessed — instead of always defaulting to [SuperTestPersona.teamOwner].
  /// A real (non-Super-Test) team_member reaching this screen directly after
  /// login previously had no persona/teamId set anywhere, so every unresolved
  /// fallback silently showed them as "Ekip Lideri".
  SuperTestPersona get _persona {
    return widget.persona ??
        ref.watch(activeSuperTestPersonaProvider) ??
        SuperTestSession.activePersona ??
        _resolvedRealPersona ??
        SuperTestPersona.teamOwner;
  }

  @override
  void initState() {
    super.initState();
    _selectedTeamId = widget.teamId ?? SuperTestSession.activeSuperTestTeamId;
  }

  /// Resolves the signed-in user's real membership role for [teamId] —
  /// deliberately NOT via [_persona]/Super Test, which only reflects the
  /// active QA persona and is not a reliable source of a real user's team
  /// role — before deciding which role sözleşme (Ekip Lideri vs Ekip Üyesi)
  /// gates workspace entry.
  Future<void> _scheduleTeamLegalGate(String uid, String teamId) async {
    try {
      final members = await ref
          .read(teamServiceProvider)
          .watchMembers(teamId)
          .first;
      TeamMemberModel? mine;
      for (final m in members) {
        if (m.userId == uid) {
          mine = m;
          break;
        }
      }
      final isLeader = mine?.isTeamLeaderRole ?? true;
      if (!mounted) return;
      if (widget.persona == null) {
        setState(() {
          _resolvedRealPersona = isLeader
              ? SuperTestPersona.teamOwner
              : SuperTestPersona.teamMember;
        });
      }
      await checkWorkspaceLegalGate(
        ref: ref,
        actionKey: isLeader
            ? LegalProtectedAction.teamLeaderActivate
            : LegalProtectedAction.teamMemberActivate,
        workspace: isLeader ? 'team_owner' : 'team_member',
        personaRole: isLeader ? 'team_owner' : 'team_member',
      );
    } catch (e, st) {
      debugPrint(
        '[TeamWorkspaceScreen] legal gate role resolution failed: $e\n$st',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final uid = ref.watch(currentUserProvider).valueOrNull?.uid;
    if (uid == null) {
      return const Scaffold(body: Center(child: Text('Giriş gerekli')));
    }

    final persona = _persona;
    final workspace = WorkspaceKindX.fromPersona(persona);
    final destinations = WorkspaceDestinationCatalog.forKind(workspace);
    if (_tab >= destinations.length) _tab = 0;

    return StreamBuilder<List<TeamModel>>(
      stream: ref.read(teamServiceProvider).watchOwnedTeams(uid),
      builder: (context, snap) {
        final teams = snap.data ?? const <TeamModel>[];
        final teamId =
            _selectedTeamId ?? (teams.isNotEmpty ? teams.first.teamId : null);

        if (!_legalGateTeamIdScheduled && teamId != null) {
          _legalGateTeamIdScheduled = true;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            unawaited(_scheduleTeamLegalGate(uid, teamId));
          });
        }

        if (!_openedPackage &&
            widget.openPackageId != null &&
            widget.openPackageId!.isNotEmpty &&
            teamId != null) {
          _openedPackage = true;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            _openPackageOffer(teamId, widget.openPackageId!);
          });
        }

        final actions = <Widget>[
          if (SuperTestPersonaRegistry.exposesOwnerControls(persona) ||
              !persona.isTeamWorkspace)
            IconButton(
              tooltip: 'Ekip Davetlerim',
              onPressed: () {
                _openNested(
                  title: 'Ekip Davetlerim',
                  page: const TeamInvitationsScreen(embedded: true),
                );
              },
              icon: const Icon(Icons.mail_outline),
            ),
          if (SuperTestPersonaRegistry.exposesOwnerControls(persona))
            IconButton(
              tooltip: 'Ekip Oluştur',
              onPressed: () {
                _openNested(
                  title: 'Ekip Oluştur',
                  page: const TeamCreateWizardScreen(embedded: true),
                );
              },
              icon: const Icon(Icons.group_add_outlined),
            ),
        ];

        return WorkspaceShellScope(
          workspace: workspace,
          hasNested: _nestedPage != null,
          openNested: (open) {
            _openNested(title: open.title, page: open.page);
            if (open.selectDestinationId != null) {
              final idx = destinations.indexWhere(
                (d) => d.id == open.selectDestinationId,
              );
              if (idx >= 0) setState(() => _tab = idx);
            }
          },
          clearNested: _clearNested,
          child: AdaptiveWorkspaceShell(
            workspace: workspace,
            destinations: destinations,
            selectedIndex: _tab,
            onDestinationSelected: (i) async {
              if (_nestedPage != null) {
                if (_nestedDirty) {
                  final leave = await _confirmLeaveNested();
                  if (!leave || !mounted) return;
                }
                _clearNested();
              }
              setState(() => _tab = i);
            },
            title: _nestedTitle ?? 'Ekip — ${persona.labelTr}',
            showBack: _nestedPage != null,
            canPopNested: _nestedPage != null,
            onBack: () async {
              if (_nestedDirty) {
                final leave = await _confirmLeaveNested();
                if (!leave || !mounted) return;
              }
              _clearNested();
            },
            onOpenAccount: () async {
              final accountIdx = destinations.indexWhere(
                (d) => d.id == 'account',
              );
              if (accountIdx < 0) return;
              if (_nestedPage != null) {
                if (_nestedDirty) {
                  final leave = await _confirmLeaveNested();
                  if (!leave || !mounted) return;
                }
                _clearNested();
              }
              setState(() => _tab = accountIdx);
            },
            actions: actions,
            body:
                _nestedPage ??
                (teamId == null
                    ? _empty()
                    : Column(
                        children: [
                          if (teams.length > 1)
                            Padding(
                              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                              child: DropdownButtonFormField<String>(
                                initialValue: teamId,
                                dropdownColor: AppTheme.surfaceOlive,
                                style: const TextStyle(
                                  color: AppTheme.textCream,
                                ),
                                items: teams
                                    .map(
                                      (t) => DropdownMenuItem(
                                        value: t.teamId,
                                        child: Text(t.teamName),
                                      ),
                                    )
                                    .toList(),
                                onChanged: (v) =>
                                    setState(() => _selectedTeamId = v),
                              ),
                            ),
                          Expanded(child: _body(teamId, workspace)),
                        ],
                      )),
          ),
        );
      },
    );
  }

  Future<bool> _confirmLeaveNested() async {
    final result = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Kaydedilmemiş değişiklikleriniz var.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Çık'),
          ),
        ],
      ),
    );
    return result == true;
  }

  void _clearNested() {
    setState(() {
      _nestedPage = null;
      _nestedTitle = null;
      _nestedDirty = false;
    });
  }

  void _openNested({required String title, required Widget page}) {
    setState(() {
      _nestedTitle = title;
      _nestedPage = page;
      _nestedDirty = false;
    });
  }

  Future<void> _openPackageOffer(String teamId, String packageId) async {
    try {
      final pkg = await ref.read(teamServiceProvider).getPackage(packageId);
      if (!mounted || pkg == null) return;
      _openNested(
        title: pkg.projectTitle ?? 'Teklif Hazırla',
        page: TeamOfferComposeScreen(
          teamId: teamId,
          package: pkg,
          embedded: true,
          onDirtyChanged: (dirty) {
            if (mounted) setState(() => _nestedDirty = dirty);
          },
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Paket açılamadı: $e')));
    }
  }

  Widget _empty() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Henüz bir ekibiniz yok.',
              style: TextStyle(color: AppTheme.textCream, fontSize: 16),
            ),
            const SizedBox(height: 8),
            Text(
              'Ekip oluşturduğunuzda projeler burada görünecek.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
                fontSize: 14,
              ),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () {
                _openNested(
                  title: 'Ekip Oluştur',
                  page: const TeamCreateWizardScreen(embedded: true),
                );
              },
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: Colors.black,
              ),
              child: const Text('Ekip Oluştur'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _body(String teamId, WorkspaceKind workspace) {
    final destinations = WorkspaceDestinationCatalog.forKind(workspace);
    final dest = destinations[_tab.clamp(0, destinations.length - 1)];
    switch (dest.id) {
      case 'offers':
        return _OffersTab(teamId: teamId);
      case 'projects':
      case 'planning':
      case 'phases':
      case 'active_project':
      case 'tasks':
      case 'my_tasks':
      case 'active_task':
      case 'evidence':
        return _ProjectsTab(
          teamId: teamId,
          canPrepareOffers: teamWorkspaceCanPrepareOffers(_persona),
          onOpenPackage: (pkg) {
            _openNested(
              title: pkg.projectTitle ?? 'Teklif Hazırla',
              page: TeamOfferComposeScreen(
                teamId: teamId,
                package: pkg,
                embedded: true,
                onDirtyChanged: (dirty) {
                  if (mounted) setState(() => _nestedDirty = dirty);
                },
              ),
            );
          },
          onOpenProject: (teamProjectId, title) {
            _openNested(
              title: title ?? 'Aktif Ekip Projesi',
              page: TeamProjectExecutionScreen(
                teamId: teamId,
                teamProjectId: teamProjectId,
                embedded: true,
                persona: _persona,
              ),
            );
          },
        );
      case 'team':
        return _TeamTab(teamId: teamId);
      case 'account':
      default:
        return WorkspaceAccountScreen(workspace: workspace);
    }
  }
}

class _ProjectsTab extends ConsumerWidget {
  const _ProjectsTab({
    required this.teamId,
    required this.canPrepareOffers,
    this.onOpenPackage,
    this.onOpenProject,
  });

  final String teamId;
  final bool canPrepareOffers;
  final ValueChanged<TeamProjectPackageModel>? onOpenPackage;
  final void Function(String teamProjectId, String? title)? onOpenProject;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final service = ref.read(teamServiceProvider);
    return StreamBuilder(
      stream: service.watchTeam(teamId),
      builder: (context, teamSnap) {
        final team = teamSnap.data;
        if (team == null) {
          return const Center(child: CircularProgressIndicator());
        }
        return StreamBuilder(
          stream: service.watchMembers(teamId),
          builder: (context, memSnap) {
            final members = memSnap.data ?? const [];
            return StreamBuilder(
              stream: service.watchOpenPackages(),
              builder: (context, pkgSnap) {
                final packages = pkgSnap.data ?? const [];
                return StreamBuilder(
                  stream: service.watchTeamOffers(teamId),
                  builder: (context, offerSnap) {
                    final offers = offerSnap.data ?? const [];
                    final activeOfferPackageIds = offers
                        .where(
                          (o) =>
                              o.status == TeamOfferStatus.submitted ||
                              o.status == TeamOfferStatus.accepted,
                        )
                        .map((o) => o.packageId)
                        .toSet();

                    final eligible = <TeamProjectPackageModel>[];
                    final blocked =
                        <(TeamProjectPackageModel, TeamEligibilityResult)>[];
                    for (final pkg in packages) {
                      final result = TeamEligibilityService.evaluate(
                        team: team,
                        members: members,
                        package: pkg,
                        hasActiveOfferFromTeam: activeOfferPackageIds.contains(
                          pkg.packageId,
                        ),
                        activeSuperTestRunId:
                            SuperTestSession.activeSuperTestRunId,
                      );
                      if (result.eligible) {
                        eligible.add(pkg);
                      } else {
                        blocked.add((pkg, result));
                      }
                    }

                    return ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        StreamBuilder(
                          stream: service.watchTeamProjectsForTeam(teamId),
                          builder: (context, tpSnap) {
                            final projects = tpSnap.data ?? const [];
                            final active = projects
                                .where(
                                  (p) =>
                                      p.status != TeamProjectStatus.completed &&
                                      p.status != TeamProjectStatus.cancelled,
                                )
                                .toList();
                            if (active.isEmpty) {
                              return const SizedBox.shrink();
                            }
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text(
                                  'Aktif ekip projeleri',
                                  style: TextStyle(
                                    color: AppTheme.textCream,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                ...active.map(
                                  (p) => ListTile(
                                    contentPadding: EdgeInsets.zero,
                                    title: Text(
                                      p.projectTitle ?? p.teamProjectId,
                                      style: const TextStyle(
                                        color: AppTheme.textCream,
                                      ),
                                    ),
                                    subtitle: Text(
                                      TeamProjectStatusLabels.turkish(p.status),
                                      style: TextStyle(
                                        color: AppTheme.textCream.withValues(
                                          alpha: 0.65,
                                        ),
                                      ),
                                    ),
                                    trailing: FilledButton(
                                      onPressed: () {
                                        if (onOpenProject != null) {
                                          onOpenProject!(
                                            p.teamProjectId,
                                            p.projectTitle,
                                          );
                                          return;
                                        }
                                        Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (_) =>
                                                TeamProjectExecutionScreen(
                                                  teamId: teamId,
                                                  teamProjectId:
                                                      p.teamProjectId,
                                                ),
                                          ),
                                        );
                                      },
                                      child: const Text('Aç'),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 16),
                              ],
                            );
                          },
                        ),
                        if (canPrepareOffers) ...[
                          Text(
                            'Uygun ekip proje paketleri',
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.9),
                              fontWeight: FontWeight.w700,
                              fontSize: 16,
                            ),
                          ),
                          const SizedBox(height: 12),
                          if (eligible.isEmpty)
                            Text(
                              'Şu an teklif verebileceğiniz açık paket yok.',
                              style: TextStyle(
                                color: AppTheme.textCream.withValues(
                                  alpha: 0.7,
                                ),
                              ),
                            ),
                          ...eligible.map(
                            (pkg) => _PackageCard(
                              package: pkg,
                              teamId: teamId,
                              onPrepare: () {
                                if (onOpenPackage != null) {
                                  onOpenPackage!(pkg);
                                  return;
                                }
                                Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => TeamOfferComposeScreen(
                                      teamId: teamId,
                                      package: pkg,
                                    ),
                                  ),
                                );
                              },
                            ),
                          ),
                        ],
                        if (canPrepareOffers && blocked.isNotEmpty) ...[
                          const SizedBox(height: 24),
                          Text(
                            'Uygun olmayan paketler',
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.7),
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          ...blocked
                              .take(5)
                              .map(
                                (pair) => ExpansionTile(
                                  title: Text(
                                    pair.$1.projectTitle ?? 'Proje',
                                    style: const TextStyle(
                                      color: AppTheme.textCream,
                                    ),
                                  ),
                                  subtitle: Text(
                                    pair.$2.primaryReason,
                                    style: TextStyle(
                                      color: AppTheme.textCream.withValues(
                                        alpha: 0.65,
                                      ),
                                    ),
                                  ),
                                  iconColor: AppTheme.textCream,
                                  collapsedIconColor: AppTheme.textCream,
                                  children: [
                                    Padding(
                                      padding: const EdgeInsets.only(
                                        left: 16,
                                        right: 16,
                                        bottom: 12,
                                      ),
                                      child: SelectableText(
                                        pair.$2.diagnostics.entries
                                            .map((e) => '${e.key}: ${e.value}')
                                            .join('\n'),
                                        style: TextStyle(
                                          color: AppTheme.textCream.withValues(
                                            alpha: 0.55,
                                          ),
                                          fontSize: 11,
                                          height: 1.35,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                        ],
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

class _PackageCard extends StatelessWidget {
  const _PackageCard({
    required this.package,
    required this.teamId,
    required this.onPrepare,
  });

  final TeamProjectPackageModel package;
  final String teamId;
  final VoidCallback onPrepare;

  @override
  Widget build(BuildContext context) {
    final df = DateFormat('dd.MM.yyyy HH:mm');
    return Card(
      color: AppTheme.surfaceOlive,
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              package.projectTitle ?? 'Proje',
              style: const TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
                fontSize: 16,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              '${package.district ?? '-'} · ${package.phaseCount} aşama',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: () {
                final labels = <String>{};
                final tokens = ServiceCatalogIdResolver.expandRequirementTokens(
                  [...package.requiredTrades, ...package.requiredServiceIds],
                );
                for (final t in tokens) {
                  labels.add(ServiceCatalogIdResolver.displayNameTr(t));
                }
                return labels
                    .map(
                      (t) => Chip(
                        label: Text(t, style: const TextStyle(fontSize: 11)),
                        visualDensity: VisualDensity.compact,
                        backgroundColor: Colors.white10,
                        labelStyle: const TextStyle(color: AppTheme.textCream),
                      ),
                    )
                    .toList();
              }(),
            ),
            if (package.publishedAt != null) ...[
              const SizedBox(height: 8),
              Text(
                'Yayın: ${df.format(package.publishedAt!)}',
                style: const TextStyle(color: Colors.white38, fontSize: 12),
              ),
            ],
            const SizedBox(height: 12),
            Align(
              alignment: Alignment.centerRight,
              child: FilledButton(
                onPressed: onPrepare,
                style: FilledButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: Colors.black,
                ),
                child: const Text('Teklif Hazırla'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _OffersTab extends ConsumerWidget {
  const _OffersTab({required this.teamId});
  final String teamId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return StreamBuilder(
      stream: ref.read(teamServiceProvider).watchTeamOffers(teamId),
      builder: (context, snap) {
        final offers = snap.data ?? const [];
        if (offers.isEmpty) {
          return const Center(
            child: Text(
              'Henüz ekip teklifi yok.',
              style: TextStyle(color: AppTheme.textCream),
            ),
          );
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: offers.length,
          separatorBuilder: (_, __) => const SizedBox(height: 8),
          itemBuilder: (context, i) {
            final o = offers[i];
            return ListTile(
              tileColor: AppTheme.surfaceOlive,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              title: Text(
                o.teamNameSnapshot ?? 'Teklif',
                style: const TextStyle(color: AppTheme.textCream),
              ),
              subtitle: Text(
                '${o.status} · ${o.providerProjectPrice.toStringAsFixed(0)} TL (usta) / '
                '${o.customerTotal.toStringAsFixed(0)} TL (müşteri)',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                ),
              ),
            );
          },
        );
      },
    );
  }
}

class _TeamTab extends ConsumerWidget {
  const _TeamTab({required this.teamId});
  final String teamId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return StreamBuilder(
      stream: ref.read(teamServiceProvider).watchTeam(teamId),
      builder: (context, teamSnap) {
        final team = teamSnap.data;
        return StreamBuilder(
          stream: ref.read(teamServiceProvider).watchMembers(teamId),
          builder: (context, memSnap) {
            final members = memSnap.data ?? const [];
            if (team == null) {
              return const Center(child: CircularProgressIndicator());
            }
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  team.teamName,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Durum: ${team.status} · ${team.isActive ? 'Aktif' : 'Pasif'}',
                  style: const TextStyle(color: AppTheme.accentMustard),
                ),
                const SizedBox(height: 8),
                Text(
                  team.teamSummary ?? '',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                  ),
                ),
                const SizedBox(height: 16),
                const Text(
                  'Üyeler',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                ...members.map(
                  (m) => ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      m.displayName ?? m.userId,
                      style: const TextStyle(color: AppTheme.textCream),
                    ),
                    subtitle: Text(
                      '${m.teamRole} · ${m.membershipStatus}',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.65),
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'Yetenekler',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Wrap(
                  spacing: 6,
                  children: {...team.categoryNames, ...team.serviceNames}
                      .map(
                        (n) => Chip(
                          label: Text(n),
                          labelStyle: const TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 11,
                          ),
                          backgroundColor: Colors.white10,
                        ),
                      )
                      .toList(),
                ),
                if (team.status == TeamStatus.draft ||
                    team.status == TeamStatus.rejected) ...[
                  const SizedBox(height: 16),
                  OutlinedButton(
                    onPressed: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              TeamCreateWizardScreen(existingTeamId: teamId),
                        ),
                      );
                    },
                    child: const Text('Kayıt sihirbazına dön'),
                  ),
                ],
              ],
            );
          },
        );
      },
    );
  }
}
