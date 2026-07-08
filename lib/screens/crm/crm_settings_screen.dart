import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/staff_model.dart';
import 'crm_dashboard_data.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmSettingsScreen extends ConsumerStatefulWidget {
  const CrmSettingsScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  ConsumerState<CrmSettingsScreen> createState() => _CrmSettingsScreenState();
}

class _CrmSettingsScreenState extends ConsumerState<CrmSettingsScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabs;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canManageStaff(widget.staff)) {
      return const Center(
        child: CrmEmptyState(
          message: 'Bu işlem için yetkiniz yok.',
          icon: Icons.lock_outline,
        ),
      );
    }

    return Column(
      children: [
        Material(
          color: AppTheme.surfaceOlive,
          child: TabBar(
            controller: _tabs,
            indicatorColor: AppTheme.accentMustard,
            labelColor: AppTheme.accentMustard,
            unselectedLabelColor: AppTheme.secondaryGrey,
            tabs: const [
              Tab(text: 'Personel / Yetkiler'),
              Tab(text: 'Denetim Logları'),
            ],
          ),
        ),
        Expanded(
          child: TabBarView(
            controller: _tabs,
            children: [
              _staffTab(),
              _auditTab(),
            ],
          ),
        ),
      ],
    );
  }

  Widget _staffTab() {
    final staffAsync = ref.watch(crmStaffDirectoryProvider);
    return staffAsync.when(
      loading: () => const Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (e, _) => Center(
        child: CrmQueryErrorCard(
          queryName: 'Personel',
          error: e,
          onRetry: () => ref.invalidate(crmStaffDirectoryProvider),
        ),
      ),
      data: (list) {
        if (list.isEmpty) {
          return const CrmEmptyState(message: 'Henüz kayıt yok.');
        }
        return ListView.separated(
          padding: const EdgeInsets.all(12),
          itemCount: list.length,
          separatorBuilder: (_, __) => const SizedBox(height: 8),
          itemBuilder: (context, i) => _staffTile(list[i]),
        );
      },
    );
  }

  Widget _staffTile(StaffModel member) {
    final p = member.permissions;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.25)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  member.displayName ?? member.email,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              crmRoleBadge(member.role),
            ],
          ),
          Text(member.email, style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              _permChip('İşleri gör', p.canViewJobs, 'canViewJobs', member),
              _permChip('İş düzenle', p.canManageJobs, 'canManageJobs', member),
              _permChip('Usta gör', p.canViewProviders, 'canViewProviders', member),
              _permChip('Görev ata', p.canAssignTasks, 'canAssignTasks', member),
              _permChip('Usta onay', p.canReviewProviders, 'canReviewProviders', member),
            ],
          ),
        ],
      ),
    );
  }

  Widget _permChip(
    String label,
    bool enabled,
    String key,
    StaffModel member,
  ) {
    return FilterChip(
      label: Text(label, style: const TextStyle(fontSize: 10)),
      selected: enabled,
      onSelected: member.uid == widget.staff.uid
          ? null
          : (_) => _togglePermission(member, key, !enabled),
      selectedColor: AppTheme.accentMustard.withValues(alpha: 0.35),
    );
  }

  Future<void> _togglePermission(StaffModel member, String key, bool value) async {
    final reason = await _promptReason('Yetki değişikliği: $key');
    if (reason == null) return;
    await ref.read(crmAdminServiceProvider).updateStaffPermissions(
          actor: widget.staff,
          staffUid: member.uid,
          permissionsPatch: {key: value},
          reason: reason,
        );
  }

  Widget _auditTab() {
    final logsAsync = ref.watch(crmAuditLogsProvider);
    return logsAsync.when(
      loading: () => const Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (e, _) => Center(
        child: CrmQueryErrorCard(
          queryName: 'Loglar',
          error: e,
          onRetry: () => ref.invalidate(crmAuditLogsProvider),
        ),
      ),
      data: (logs) {
        if (logs.isEmpty) {
          return const CrmEmptyState(message: 'Henüz kayıt yok.');
        }
        return ListView.separated(
          padding: const EdgeInsets.all(12),
          itemCount: logs.length,
          separatorBuilder: (_, __) => const Divider(height: 1, color: AppTheme.secondaryGrey),
          itemBuilder: (context, i) {
            final log = logs[i];
            return ListTile(
              dense: true,
              title: Text(
                '${log.action} • ${log.entityType}/${log.entityId}',
                style: const TextStyle(color: AppTheme.textCream, fontSize: 12),
              ),
              subtitle: Text(
                '${log.actorEmail} • ${formatDateTime(log.createdAt)}\n${log.reason ?? ''}',
                style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 10),
              ),
            );
          },
        );
      },
    );
  }

  Future<String?> _promptReason(String title) async {
    final ctrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(title, style: const TextStyle(color: AppTheme.textCream)),
        content: TextField(
          controller: ctrl,
          maxLines: 2,
          style: const TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(labelText: 'Gerekçe'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Onayla')),
        ],
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return null;
    return ctrl.text.trim();
  }
}
