import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/crm_task_model.dart';
import '../../models/staff_model.dart';
import 'crm_job_detail_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmTaskQueueScreen extends ConsumerStatefulWidget {
  const CrmTaskQueueScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  ConsumerState<CrmTaskQueueScreen> createState() => _CrmTaskQueueScreenState();
}

class _CrmTaskQueueScreenState extends ConsumerState<CrmTaskQueueScreen> {
  String _statusFilter = '';

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canAssignTasks(widget.staff) &&
        !CrmPermissionGuard.canViewJobs(widget.staff)) {
      return const Center(
        child: CrmEmptyState(
          message: 'Bu işlem için yetkiniz yok.',
          icon: Icons.lock_outline,
        ),
      );
    }

    final tasksAsync = ref.watch(crmTasksProvider);
    final staffAsync = ref.watch(crmStaffDirectoryProvider);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _filterChip('Tümü', ''),
                      for (final s in CrmTaskStatuses.all)
                        _filterChip(CrmTaskStatuses.label(s), s),
                    ],
                  ),
                ),
              ),
              if (CrmPermissionGuard.canAssignTasks(widget.staff))
                IconButton(
                  tooltip: 'Görev oluştur',
                  onPressed: () => _showCreateTaskDialog(staffAsync.valueOrNull ?? []),
                  icon: const Icon(Icons.add, color: AppTheme.accentMustard),
                ),
            ],
          ),
        ),
        Expanded(
          child: tasksAsync.when(
            loading: () => const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
            error: (e, _) => Center(
              child: CrmQueryErrorCard(
                queryName: 'Görevler',
                error: e,
                onRetry: () => ref.invalidate(crmTasksProvider),
              ),
            ),
            data: (tasks) {
              final filtered = _statusFilter.isEmpty
                  ? tasks
                  : tasks.where((t) => t.status == _statusFilter).toList();
              if (filtered.isEmpty) {
                return const CrmEmptyState(message: 'Henüz kayıt yok.');
              }
              return ListView.separated(
                padding: const EdgeInsets.all(12),
                itemCount: filtered.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (context, i) => _taskCard(
                  filtered[i],
                  staffAsync.valueOrNull ?? [],
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _filterChip(String label, String value) {
    final selected = _statusFilter == value;
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: FilterChip(
        label: Text(label, style: const TextStyle(fontSize: 11)),
        selected: selected,
        onSelected: (_) => setState(() => _statusFilter = value),
        selectedColor: AppTheme.accentMustard.withValues(alpha: 0.35),
      ),
    );
  }

  Widget _taskCard(CrmTaskModel task, List<StaffModel> staff) {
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
                  task.title,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              CrmStatusChip(label: CrmTaskStatuses.label(task.status)),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            CrmTaskTypes.label(task.type),
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          if (task.description.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              task.description,
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85), fontSize: 12),
            ),
          ],
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              if (task.relatedJobId != null)
                TextButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => CrmJobDetailScreen(jobId: task.relatedJobId!),
                    ),
                  ),
                  child: Text('İş: ${task.relatedJobId!.substring(0, 8)}…'),
                ),
              if (CrmPermissionGuard.canAssignTasks(widget.staff))
                PopupMenuButton<String>(
                  icon: const Icon(Icons.more_vert, color: AppTheme.textCream, size: 18),
                  onSelected: (action) => _handleTaskAction(action, task, staff),
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'assign', child: Text('Agent ata')),
                    PopupMenuItem(value: 'priority', child: Text('Öncelik değiştir')),
                    PopupMenuItem(value: 'resolve', child: Text('Çözüldü yap')),
                    PopupMenuItem(value: 'cancel', child: Text('İptal et')),
                  ],
                ),
            ],
          ),
        ],
      ),
    );
  }

  Future<void> _handleTaskAction(
    String action,
    CrmTaskModel task,
    List<StaffModel> staff,
  ) async {
    final service = ref.read(crmAdminServiceProvider);
    switch (action) {
      case 'assign':
        final agent = await _pickAgent(staff);
        if (agent == null) return;
        await service.updateTask(
          actor: widget.staff,
          taskId: task.id,
          patch: {'assignedAgentId': agent.uid},
          reason: 'Agent atandı: ${agent.email}',
        );
      case 'priority':
        await service.updateTask(
          actor: widget.staff,
          taskId: task.id,
          patch: {'priority': task.priority == 'urgent' ? 'normal' : 'urgent'},
          reason: 'Öncelik güncellendi',
        );
      case 'resolve':
        await service.updateTask(
          actor: widget.staff,
          taskId: task.id,
          patch: {'status': CrmTaskStatuses.resolved},
          reason: 'Görev çözüldü',
        );
      case 'cancel':
        await service.updateTask(
          actor: widget.staff,
          taskId: task.id,
          patch: {'status': CrmTaskStatuses.cancelled},
          reason: 'Görev iptal edildi',
        );
    }
  }

  Future<StaffModel?> _pickAgent(List<StaffModel> staff) async {
    final agents = staff.where((s) => s.isAgentRole || s.isAdminRole).toList();
    if (agents.isEmpty) return null;
    return showDialog<StaffModel>(
      context: context,
      builder: (ctx) => SimpleDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text('Agent seç', style: TextStyle(color: AppTheme.textCream)),
        children: agents
            .map(
              (a) => SimpleDialogOption(
                onPressed: () => Navigator.pop(ctx, a),
                child: Text(a.email, style: const TextStyle(color: AppTheme.textCream)),
              ),
            )
            .toList(),
      ),
    );
  }

  Future<void> _showCreateTaskDialog(List<StaffModel> staff) async {
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    var type = CrmTaskTypes.newJobCheck;
    var priority = 'normal';

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text('Görev oluştur', style: TextStyle(color: AppTheme.textCream)),
        content: SizedBox(
          width: 360,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: titleCtrl,
                style: const TextStyle(color: AppTheme.textCream),
                decoration: const InputDecoration(labelText: 'Başlık'),
              ),
              TextField(
                controller: descCtrl,
                style: const TextStyle(color: AppTheme.textCream),
                decoration: const InputDecoration(labelText: 'Açıklama'),
              ),
              DropdownButtonFormField<String>(
                initialValue: type,
                dropdownColor: AppTheme.surfaceOlive,
                items: [
                  for (final t in CrmTaskTypes.all)
                    DropdownMenuItem(value: t, child: Text(CrmTaskTypes.label(t))),
                ],
                onChanged: (v) => type = v ?? type,
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Oluştur')),
        ],
      ),
    );

    if (ok != true || titleCtrl.text.trim().isEmpty) return;

    await ref.read(crmAdminServiceProvider).createTask(
          actor: widget.staff,
          task: CrmTaskModel(
            id: '',
            title: titleCtrl.text.trim(),
            description: descCtrl.text.trim(),
            type: type,
            priority: priority,
            status: CrmTaskStatuses.open,
          ),
        );
  }
}
