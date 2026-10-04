import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmAgentTasksScreen extends StatefulWidget {
  const CrmAgentTasksScreen({super.key, required this.staff, this.view = 'mine'});

  final StaffModel staff;
  final String view;

  @override
  State<CrmAgentTasksScreen> createState() => _CrmAgentTasksScreenState();
}

class _CrmAgentTasksScreenState extends State<CrmAgentTasksScreen> {
  final _service = CrmWorkspaceService();
  String _view = 'mine';
  Future<List<Map<String, dynamic>>>? _future;

  @override
  void initState() {
    super.initState();
    _view = widget.view;
    _reload();
  }

  void _reload() {
    setState(() {
      _future = _service.listTasks(
        environment: widget.staff.environment,
        view: _view,
        testRunId: widget.staff.testRunId,
      );
    });
  }

  Future<void> _createTask() async {
    final title = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Görev oluştur'),
        content: TextField(controller: title, decoration: const InputDecoration(labelText: 'Başlık')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Oluştur')),
        ],
      ),
    );
    if (ok != true) return;
    await _service.createTask({
      'title': title.text.trim(),
      'environment': 'sandbox',
      'testRunId': widget.staff.testRunId,
      'assignedAgentId': widget.staff.uid,
    });
    _reload();
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewTasks(widget.staff)) {
      return const Center(child: CrmEmptyState(message: 'Bu bölüm için yetkiniz yok.', icon: Icons.lock_outline));
    }
    final views = [
      ('mine', 'Benim Görevlerim'),
      ('today', 'Bugün'),
      ('overdue', 'Gecikenler'),
      ('completed', 'Tamamlananlar'),
    ];
    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.all(8),
          child: Row(
            children: [
              for (final entry in views)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(entry.$2),
                    selected: _view == entry.$1,
                    onSelected: (_) {
                      _view = entry.$1;
                      _reload();
                    },
                  ),
                ),
              if (CrmPermissionGuard.canAssignTasks(widget.staff))
                IconButton(onPressed: _createTask, icon: const Icon(Icons.add)),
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
              final items = snapshot.data ?? [];
              if (items.isEmpty) {
                return const CrmEmptyState(message: 'Görev bulunamadı.', icon: Icons.task_outlined);
              }
              return ListView.separated(
                itemCount: items.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (context, index) {
                  final row = items[index];
                  return ListTile(
                    title: Text(row['title']?.toString() ?? 'Görev', style: TextStyle(color: AppTheme.textCream)),
                    subtitle: Text(row['status']?.toString() ?? '', style: TextStyle(color: AppTheme.secondaryGrey)),
                    trailing: row['status'] == 'completed'
                        ? null
                        : IconButton(
                            icon: Icon(Icons.check_circle_outline, color: AppTheme.accentMustard),
                            onPressed: () async {
                              await _service.completeTask(
                                taskId: row['taskId']?.toString() ?? '',
                                completionNote: 'Tamamlandı',
                                testRunId: widget.staff.testRunId,
                              );
                              _reload();
                            },
                          ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }
}
