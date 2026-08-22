import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../services/team_service.dart';
import '../../core/errors/safe_user_error.dart';

/// Davetli kullanıcının "Ekip Davetlerim" ekranı.
class TeamInvitationsScreen extends ConsumerWidget {
  const TeamInvitationsScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final uid = ref.watch(currentUserProvider).valueOrNull?.uid;
    if (uid == null) {
      return const Center(child: Text('Giriş gerekli'));
    }

    final body = StreamBuilder(
      stream: ref.read(teamServiceProvider).watchMyInvitations(uid),
      builder: (context, snap) {
        if (snap.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        final invites = snap.data ?? const [];
        if (invites.isEmpty) {
          return const Center(
            child: Text(
              'Bekleyen ekip daveti yok.',
              style: TextStyle(color: AppTheme.textCream),
            ),
          );
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: invites.length,
          separatorBuilder: (_, __) => const SizedBox(height: 10),
          itemBuilder: (context, i) {
            final inv = invites[i];
            return Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    inv.teamName ?? 'Ekip',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                      fontSize: 16,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Rol: ${inv.requestedRole}'
                    '${inv.invitedByName != null ? ' · Davet eden: ${inv.invitedByName}' : ''}',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () async {
                            try {
                              await ref
                                  .read(teamServiceProvider)
                                  .respondTeamInvitation(
                                    invitationId: inv.invitationId,
                                    accept: false,
                                  );
                            } catch (e) {
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(SafeUserError.messageFor(e)),
                                  ),
                                );
                              }
                            }
                          },
                          child: const Text('Reddet'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton(
                          onPressed: () async {
                            try {
                              await ref
                                  .read(teamServiceProvider)
                                  .respondTeamInvitation(
                                    invitationId: inv.invitationId,
                                    accept: true,
                                  );
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text('Davet kabul edildi.'),
                                  ),
                                );
                              }
                            } catch (e) {
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(SafeUserError.messageFor(e)),
                                  ),
                                );
                              }
                            }
                          },
                          style: FilledButton.styleFrom(
                            backgroundColor: AppTheme.accentMustard,
                            foregroundColor: Colors.black,
                          ),
                          child: const Text('Kabul Et'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    if (embedded) {
      return ColoredBox(color: AppTheme.backgroundOlive, child: body);
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Ekip Davetlerim',
      ),
      body: body,
    );
  }
}
