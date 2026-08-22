import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/teams/team_constants.dart';
import '../../core/theme/app_theme.dart';
import '../../services/team_service.dart';
import '../../core/errors/safe_user_error.dart';

/// Safe public team profile — no phone/address/customer private fields.
class TeamPublicProfileScreen extends ConsumerStatefulWidget {
  const TeamPublicProfileScreen({
    super.key,
    required this.teamId,
    this.embedded = false,
  });

  final String teamId;
  final bool embedded;

  @override
  ConsumerState<TeamPublicProfileScreen> createState() =>
      _TeamPublicProfileScreenState();
}

class _TeamPublicProfileScreenState
    extends ConsumerState<TeamPublicProfileScreen> {
  Map<String, dynamic>? _team;
  bool _loading = true;
  String? _error;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref
          .read(teamServiceProvider)
          .getPublicTeamProfile(teamId: widget.teamId);
      final team = res['team'];
      if (!mounted) return;
      setState(() {
        _team = team is Map ? Map<String, dynamic>.from(team) : null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = SafeUserError.messageFor(e);
        _loading = false;
      });
    }
  }

  Future<void> _requestJoin({required String role}) async {
    setState(() => _submitting = true);
    try {
      await ref
          .read(teamServiceProvider)
          .submitTeamMembershipRequest(
            teamId: widget.teamId,
            requestedRole: role,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Katılım isteği gönderildi')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(SafeUserError.messageFor(e))));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final body = _loading
        ? const Center(child: CircularProgressIndicator())
        : _error != null
        ? Center(child: Text(_error!))
        : _team == null
        ? const Center(child: Text('Ekip bulunamadı'))
        : ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                _team!['teamName']?.toString() ?? 'Ekip',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                _team!['teamSummary']?.toString() ?? '',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'İl: ${_team!['province'] ?? _team!['city'] ?? '-'}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                ),
              ),
              Text(
                'Üye: ${_team!['memberCount'] ?? 0} · Yedek: ${_team!['reserveMemberCount'] ?? 0}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                ),
              ),
              Text(
                'Ekip puanı: ${_team!['teamRating'] ?? _team!['averageRating'] ?? 0}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                ),
              ),
              Text(
                'Başvuru: ${_team!['recruitmentStatus'] ?? ''}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Telefon ve adres bu profilde gösterilmez.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.55),
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 20),
              if (_submitting)
                const Center(child: CircularProgressIndicator())
              else ...[
                FilledButton(
                  onPressed: () =>
                      _requestJoin(role: TeamRosterRole.activeMember),
                  child: const Text('Aktif Üyelik İsteği Gönder'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: () =>
                      _requestJoin(role: TeamRosterRole.reserveMember),
                  child: const Text('Yedek Üyelik İsteği Gönder'),
                ),
              ],
            ],
          );

    if (widget.embedded) return body;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Ekip Profili',
      ),
      body: body,
    );
  }
}
