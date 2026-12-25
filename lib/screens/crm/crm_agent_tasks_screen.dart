import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/firestore/firestore_timestamp.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

/// Loads one tab of the Görevler screen; a test seam over `listCrmTasks`.
typedef CrmTaskLoader = Future<List<Map<String, dynamic>>> Function(String view);

/// Sends a new task to `createCrmTask`; a test seam.
typedef CrmTaskCreator = Future<void> Function(Map<String, dynamic> payload);

/// Tabs of the Görevler screen, in display order. "Tümü" comes first and is
/// the default: the menu badge counts every overdue task, whoever it is
/// assigned to, so the screen it opens must show those same tasks (red team
/// 2026-12-13: badge 22, "Benim Görevlerim" empty because none was assigned).
const crmTaskViews = <(String, String)>[
  ('all', 'Tümü'),
  ('mine', 'Benim Görevlerim'),
  ('unassigned', 'Atanmamış'),
  ('today', 'Bugün'),
  ('overdue', 'Gecikenler'),
  ('completed', 'Tamamlananlar'),
];

const _taskStatusLabels = {
  'open': 'Açık',
  'in_progress': 'İşlemde',
  'completed': 'Tamamlandı',
};

String crmTaskStatusLabel(String? status) => _taskStatusLabels[status] ?? (status ?? '');

/// `createCrmTask` payload for a task the staff member opens by hand. The
/// environment is the staff member's own: a hard-coded 'sandbox' here used to
/// send every task opened in the live CRM to the sandbox, where the live list
/// never showed it. `testRunId` only exists in the sandbox.
Map<String, dynamic> crmNewTaskPayload({required StaffModel staff, required String title}) {
  final sandbox = staff.environment != 'live';
  final testRunId = staff.testRunId;
  return {
    'title': title.trim(),
    'environment': sandbox ? 'sandbox' : 'live',
    if (sandbox && testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
    'assignedAgentId': staff.uid,
  };
}

DateTime? crmTaskDueAt(Map<String, dynamic> row) => firestoreTimestampToDate(row['dueAt'])?.toLocal();

bool crmTaskIsOverdue(Map<String, dynamic> row, DateTime now) {
  final due = crmTaskDueAt(row);
  return due != null && due.isBefore(now) && row['status'] != 'completed';
}

/// "12.12.2026 14:30"
String crmTaskDueLabel(DateTime due) {
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(due.day)}.${two(due.month)}.${due.year} ${two(due.hour)}:${two(due.minute)}';
}

String crmTaskAssigneeLabel(Map<String, dynamic> row, String staffUid) {
  final assignee = row['assignedAgentId']?.toString().trim() ?? '';
  if (assignee.isEmpty) return 'Atanmamış';
  return assignee == staffUid ? 'Size atandı' : 'Başka çalışana atandı';
}

/// The first non-empty line of the description.
String crmTaskSummary(Map<String, dynamic> row) {
  final description = row['description']?.toString() ?? '';
  for (final line in description.split('\n')) {
    final trimmed = line.trim();
    if (trimmed.isNotEmpty) return trimmed;
  }
  return '';
}

class CrmAgentTasksScreen extends StatefulWidget {
  const CrmAgentTasksScreen({
    super.key,
    required this.staff,
    this.view = 'all',
    this.loadTasks,
    this.createTask,
    this.now,
  });

  final StaffModel staff;
  final String view;
  final CrmTaskLoader? loadTasks;
  final CrmTaskCreator? createTask;

  /// Test clock; the device clock when null.
  final DateTime Function()? now;

  @override
  State<CrmAgentTasksScreen> createState() => _CrmAgentTasksScreenState();
}

class _CrmAgentTasksScreenState extends State<CrmAgentTasksScreen> {
  CrmWorkspaceService? _serviceInstance;
  CrmWorkspaceService get _service => _serviceInstance ??= CrmWorkspaceService();
  String _view = 'all';
  Future<List<Map<String, dynamic>>>? _future;

  @override
  void initState() {
    super.initState();
    _view = widget.view;
    _reload();
  }

  Future<List<Map<String, dynamic>>> _load(String view) {
    final loader = widget.loadTasks;
    if (loader != null) return loader(view);
    return _service.listTasks(
      environment: widget.staff.environment,
      view: view,
      testRunId: widget.staff.testRunId,
      limit: 200,
    );
  }

  void _reload() {
    setState(() {
      _future = _load(_view);
    });
  }

  void _showError(Object error) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('İşlem tamamlanamadı. Lütfen tekrar deneyin.')),
    );
    debugPrint('[CrmAgentTasks] $error');
  }

  Future<void> _createTask() async {
    final title = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Görev oluştur'),
        content: TextField(
          key: const Key('crm_task_title'),
          controller: title,
          decoration: const InputDecoration(labelText: 'Başlık'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(
            key: const Key('crm_task_create'),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Oluştur'),
          ),
        ],
      ),
    );
    if (ok != true || title.text.trim().isEmpty) return;
    final payload = crmNewTaskPayload(staff: widget.staff, title: title.text);
    try {
      final creator = widget.createTask;
      if (creator != null) {
        await creator(payload);
      } else {
        await _service.createTask(payload);
      }
    } catch (error) {
      _showError(error);
      return;
    }
    if (mounted) _reload();
  }

  Future<void> _complete(Map<String, dynamic> row) async {
    try {
      await _service.completeTask(
        taskId: row['taskId']?.toString() ?? '',
        completionNote: 'Tamamlandı',
        testRunId: widget.staff.testRunId,
      );
    } catch (error) {
      _showError(error);
      return;
    }
    if (mounted) _reload();
  }

  Widget _row(Map<String, dynamic> row, DateTime now) {
    final completed = row['status'] == 'completed';
    final summary = crmTaskSummary(row);
    final due = crmTaskDueAt(row);
    final overdue = crmTaskIsOverdue(row, now);
    final muted = TextStyle(color: AppTheme.secondaryGrey, fontSize: 12);
    final taskId = row['taskId']?.toString() ?? '';
    return ListTile(
      key: Key('crm_task_$taskId'),
      title: Text(
        row['title']?.toString() ?? 'Görev',
        style: TextStyle(color: completed ? AppTheme.secondaryGrey : AppTheme.textCream),
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (summary.isNotEmpty)
            Text(summary, maxLines: 2, overflow: TextOverflow.ellipsis, style: muted),
          const SizedBox(height: 2),
          Wrap(
            spacing: 10,
            runSpacing: 2,
            children: [
              if (due != null)
                Text(
                  overdue ? 'Gecikti · ${crmTaskDueLabel(due)}' : 'Son tarih: ${crmTaskDueLabel(due)}',
                  key: Key('crm_task_due_$taskId'),
                  style: overdue
                      ? TextStyle(color: Colors.red.shade400, fontSize: 12, fontWeight: FontWeight.w700)
                      : muted,
                ),
              Text(crmTaskAssigneeLabel(row, widget.staff.uid), style: muted),
              Text(crmTaskStatusLabel(row['status']?.toString()), style: muted),
            ],
          ),
        ],
      ),
      trailing: completed
          ? null
          : IconButton(
              tooltip: 'Tamamlandı olarak işaretle',
              icon: Icon(Icons.check_circle_outline, color: AppTheme.accentMustard),
              onPressed: () => _complete(row),
            ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewTasks(widget.staff)) {
      return const Center(child: CrmEmptyState(message: 'Bu bölüm için yetkiniz yok.', icon: Icons.lock_outline));
    }
    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.all(8),
          child: Row(
            children: [
              for (final entry in crmTaskViews)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    key: Key('crm_task_view_${entry.$1}'),
                    label: Text(entry.$2),
                    selected: _view == entry.$1,
                    onSelected: (_) {
                      _view = entry.$1;
                      _reload();
                    },
                  ),
                ),
              if (CrmPermissionGuard.canAssignTasks(widget.staff))
                IconButton(
                  key: const Key('crm_task_add'),
                  tooltip: 'Görev oluştur',
                  onPressed: _createTask,
                  icon: const Icon(Icons.add),
                ),
            ],
          ),
        ),
        Expanded(
          child: FutureBuilder<List<Map<String, dynamic>>>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return Center(child: CircularProgressIndicator(color: AppTheme.accentMustard));
              }
              // An error must not look like "no tasks".
              if (snapshot.hasError) {
                return CrmQueryErrorCard(queryName: 'Görevler', error: snapshot.error!, onRetry: _reload);
              }
              final items = snapshot.data ?? [];
              if (items.isEmpty) {
                return const CrmEmptyState(message: 'Görev bulunamadı.', icon: Icons.task_outlined);
              }
              final now = widget.now?.call() ?? DateTime.now();
              return ListView.separated(
                itemCount: items.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (context, index) => _row(items[index], now),
              );
            },
          ),
        ),
      ],
    );
  }
}
