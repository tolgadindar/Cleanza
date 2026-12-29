import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/corporate/organization_roles.dart';
import '../../models/organization_model.dart';
import '../../services/organization_service.dart';
import 'corporate_category_thumb.dart';

IconData _roleIcon(String role) {
  switch (role) {
    case OrganizationRoles.organizationOwner:
      return Icons.workspace_premium_outlined;
    case OrganizationRoles.organizationAdmin:
      return Icons.admin_panel_settings_outlined;
    case OrganizationRoles.approver:
      return Icons.fact_check_outlined;
    case OrganizationRoles.finance:
      return Icons.account_balance_wallet_outlined;
    case OrganizationRoles.viewer:
      return Icons.visibility_outlined;
    case OrganizationRoles.requester:
    default:
      return Icons.assignment_ind_outlined;
  }
}

/// Real corporate team roster + invite — the first non-Super-Test entry
/// point for adding other org members (owner/admin only).
class CorporateTeamBody extends StatefulWidget {
  const CorporateTeamBody({
    super.key,
    required this.organizationId,
    required this.membership,
  });

  final String organizationId;
  final OrganizationMemberModel? membership;

  @override
  State<CorporateTeamBody> createState() => _CorporateTeamBodyState();
}

class _CorporateTeamBodyState extends State<CorporateTeamBody> {
  final _service = OrganizationService();
  late Future<List<OrganizationMemberModel>> _membersFuture;

  @override
  void initState() {
    super.initState();
    _membersFuture = _service.listOrganizationMembers(widget.organizationId);
  }

  void _reload() {
    setState(() {
      _membersFuture = _service.listOrganizationMembers(widget.organizationId);
    });
  }

  Future<void> _openInviteDialog() async {
    final emailCtrl = TextEditingController();
    String role = OrganizationRoles.requester;
    String? errorText;
    bool busy = false;

    await showDialog<void>(
      context: context,
      builder: (dialogContext) {
        return StatefulBuilder(
          builder: (dialogContext, setDialogState) {
            return AlertDialog(
              title: const Text('Üye Davet Et'),
              content: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextField(
                    controller: emailCtrl,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'E-posta',
                      hintText: 'kisi@sirket.com',
                    ),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: role,
                    decoration: const InputDecoration(labelText: 'Rol'),
                    items: const [
                      OrganizationRoles.organizationAdmin,
                      OrganizationRoles.requester,
                      OrganizationRoles.approver,
                      OrganizationRoles.finance,
                      OrganizationRoles.viewer,
                    ]
                        .map(
                          (r) => DropdownMenuItem(
                            value: r,
                            child: Text(OrganizationRoles.labelTr(r)),
                          ),
                        )
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setDialogState(() => role = v);
                    },
                  ),
                  if (errorText != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      errorText!,
                      style: const TextStyle(color: Colors.redAccent, fontSize: 12),
                    ),
                  ],
                  const SizedBox(height: 4),
                  const Text(
                    'Kişinin daha önce Cleanza\'ya kayıt olmuş olması gerekir.',
                    style: TextStyle(fontSize: 11),
                  ),
                ],
              ),
              actions: [
                TextButton(
                  onPressed: busy ? null : () => Navigator.pop(dialogContext),
                  child: const Text('Vazgeç'),
                ),
                FilledButton(
                  onPressed: busy
                      ? null
                      : () async {
                          final email = emailCtrl.text.trim();
                          if (email.isEmpty || !email.contains('@')) {
                            setDialogState(() => errorText = 'Geçerli bir e-posta girin.');
                            return;
                          }
                          setDialogState(() {
                            busy = true;
                            errorText = null;
                          });
                          try {
                            await _service.inviteMember(
                              organizationId: widget.organizationId,
                              email: email,
                              role: role,
                            );
                            if (dialogContext.mounted) Navigator.pop(dialogContext);
                            _reload();
                          } on FirebaseFunctionsException catch (e) {
                            setDialogState(() {
                              busy = false;
                              errorText = e.message ?? 'Davet gönderilemedi.';
                            });
                          } catch (_) {
                            setDialogState(() {
                              busy = false;
                              errorText = 'Davet gönderilemedi.';
                            });
                          }
                        },
                  child: Text(busy ? 'Gönderiliyor…' : 'Davet Et'),
                ),
              ],
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final canManage = widget.membership?.permissions.canManageMembers ?? false;
    final theme = Theme.of(context);
    return RefreshIndicator(
      onRefresh: () async => _reload(),
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Ekip', style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
              if (canManage)
                FilledButton.icon(
                  onPressed: _openInviteDialog,
                  icon: const Icon(Icons.person_add_alt_1, size: 18),
                  label: const Text('Davet Et'),
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            canManage
                ? 'Kurumunuza yeni üye davet edin ve rollerini yönetin.'
                : 'Kurumunuzun üyeleri. Üye ekleme yetkiniz yok.',
            style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
          ),
          const SizedBox(height: 16),
          FutureBuilder<List<OrganizationMemberModel>>(
            future: _membersFuture,
            builder: (context, snap) {
              if (snap.connectionState == ConnectionState.waiting) {
                return const Padding(
                  padding: EdgeInsets.symmetric(vertical: 32),
                  child: Center(child: CircularProgressIndicator()),
                );
              }
              final members = snap.data ?? const [];
              if (members.isEmpty) {
                return const Padding(
                  padding: EdgeInsets.symmetric(vertical: 32),
                  child: Center(child: Text('Henüz üye bulunamadı.')),
                );
              }
              return Column(
                children: members.map((m) {
                  return Card(
                    child: ListTile(
                      leading: CorporateIconThumb(icon: _roleIcon(m.role), size: 40),
                      title: Text(m.displayName?.trim().isNotEmpty == true ? m.displayName! : 'Adı girilmemiş üye'),
                      subtitle: Text(OrganizationRoles.labelTr(m.role)),
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
      ),
    );
  }
}
