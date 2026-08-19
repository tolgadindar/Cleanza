import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/dashboard_access.dart';
import '../../core/super_test/super_test_persona.dart';
import '../../core/theme/app_theme.dart';
import '../../models/team_model.dart';
import '../../services/team_service.dart';
import 'team_create_wizard_screen.dart';
import 'team_invitations_screen.dart';
import 'team_public_profile_screen.dart';
import 'team_workspace_screen.dart';

/// Provider Ekipler hub — same-province discovery + my teams / requests / invites.
class ProviderEkiplerHubScreen extends ConsumerStatefulWidget {
  const ProviderEkiplerHubScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  ConsumerState<ProviderEkiplerHubScreen> createState() =>
      _ProviderEkiplerHubScreenState();
}

class _ProviderEkiplerHubScreenState
    extends ConsumerState<ProviderEkiplerHubScreen> {
  List<Map<String, dynamic>> _discoverable = const [];
  bool _loadingDiscover = true;
  String? _discoverError;
  int? _membershipCount;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _refreshDiscover());
  }

  Future<void> _refreshDiscover() async {
    setState(() {
      _loadingDiscover = true;
      _discoverError = null;
    });
    try {
      final service = ref.read(teamServiceProvider);
      final res = await service.listDiscoverableTeams();
      final countRes = await service.countMyTeamMemberships();
      final teams = (res['teams'] as List?) ?? const [];
      if (!mounted) return;
      setState(() {
        _discoverable = teams
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _membershipCount = (countRes['count'] as num?)?.toInt();
        _loadingDiscover = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _discoverError = e.toString();
        _loadingDiscover = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final access = ref.watch(providerDashboardAccessProvider);
    final uid = access.profile?.uid ?? '';
    final body = RefreshIndicator(
      onRefresh: _refreshDiscover,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_membershipCount != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                'Aktif / yedek üyelik: $_membershipCount / 5',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                ),
              ),
            ),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton.tonal(
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const TeamCreateWizardScreen(),
                    ),
                  );
                },
                child: const Text('Ekip Oluştur'),
              ),
              OutlinedButton(
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const TeamInvitationsScreen(),
                    ),
                  );
                },
                child: const Text('Gelen Davetler'),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Text(
            'Aynı İldeki Ekipler',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          if (_loadingDiscover)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_discoverError != null)
            Text(
              _discoverError!,
              style: const TextStyle(color: Colors.orangeAccent),
            )
          else if (_discoverable.isEmpty)
            Text(
              'Bu ilde keşfedilebilir ekip yok.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
              ),
            )
          else
            ..._discoverable.map((t) {
              final name = t['teamName']?.toString() ?? 'Ekip';
              final summary = t['teamSummary']?.toString() ?? '';
              final rating = t['teamRating'] ?? t['averageRating'] ?? 0;
              final teamId = t['teamId']?.toString() ?? '';
              return Card(
                color: AppTheme.surfaceOlive,
                child: ListTile(
                  title: Text(
                    name,
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                  subtitle: Text(
                    '$summary\nPuan: $rating · ${t['recruitmentStatus'] ?? ''}',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                    ),
                  ),
                  isThreeLine: true,
                  onTap: teamId.isEmpty
                      ? null
                      : () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  TeamPublicProfileScreen(teamId: teamId),
                            ),
                          );
                        },
                ),
              );
            }),
          const SizedBox(height: 20),
          Text(
            'Lideri Olduğum / Üyesi Olduğum',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          if (uid.isEmpty)
            const Text('Giriş gerekli')
          else
            StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
              stream: FirebaseFirestore.instance
                  .collection('teams')
                  .where('memberIds', arrayContains: uid)
                  .snapshots(),
              builder: (context, snap) {
                if (snap.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }
                final docs = snap.data?.docs ?? const [];
                if (docs.isEmpty) {
                  return Text(
                    'Henüz bir ekibe üye değilsiniz.',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                    ),
                  );
                }
                return Column(
                  children: docs.map((d) {
                    final team = TeamModel.fromMap(d.data(), id: d.id);
                    final isLeader =
                        team.teamLeaderId == uid ||
                        team.leaderProviderId == uid ||
                        team.ownerId == uid;
                    return Card(
                      color: AppTheme.surfaceOlive,
                      child: ListTile(
                        title: Text(
                          team.teamName,
                          style: const TextStyle(color: AppTheme.textCream),
                        ),
                        subtitle: Text(
                          isLeader ? 'Ekip Lideri' : 'Üye',
                          style: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.7),
                          ),
                        ),
                        onTap: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => TeamWorkspaceScreen(
                                teamId: team.teamId,
                                persona: isLeader
                                    ? SuperTestPersona.teamOwner
                                    : SuperTestPersona.teamMember,
                              ),
                            ),
                          );
                        },
                      ),
                    );
                  }).toList(),
                );
              },
            ),
        ],
      ),
    );

    if (widget.embedded) return body;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Ekipler',
      ),
      body: body,
    );
  }
}
