import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'crm_case_detail_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmMyQueueScreen extends StatefulWidget {
  const CrmMyQueueScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmMyQueueScreen> createState() => _CrmMyQueueScreenState();
}

class _CrmMyQueueScreenState extends State<CrmMyQueueScreen> {
  final _service = CrmWorkspaceService();
  Future<List<Map<String, dynamic>>>? _cases;
  Future<List<Map<String, dynamic>>>? _tasks;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      // Default environment on the service wrapper is 'sandbox' — without
      // passing the staff member's real environment explicitly, a live
      // (non-test) agent's real assigned cases/tasks silently never show up
      // here, since the backend query filters on environment == 'sandbox'.
      _cases = _service.listCases(
        environment: widget.staff.environment,
        assignedToMe: true,
        testRunId: widget.staff.testRunId,
      );
      _tasks = _service.listTasks(
        environment: widget.staff.environment,
        view: 'mine',
        testRunId: widget.staff.testRunId,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canReadCases(widget.staff) &&
        !CrmPermissionGuard.canViewTasks(widget.staff)) {
      return const Center(child: CrmEmptyState(message: 'Bu bölüm için yetkiniz yok.', icon: Icons.lock_outline));
    }
    return DefaultTabController(
      length: 2,
      child: Column(
        children: [
          TabBar(
            labelColor: AppTheme.accentMustard,
            unselectedLabelColor: AppTheme.secondaryGrey,
            tabs: [
              Tab(text: 'Kayıtlarım'),
              Tab(text: 'Görevlerim'),
            ],
          ),
          Expanded(
            child: TabBarView(
              children: [
                _caseList(_cases),
                _taskList(_tasks),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _caseList(Future<List<Map<String, dynamic>>>? future) {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return Center(child: CircularProgressIndicator(color: AppTheme.accentMustard));
        }
        if (snapshot.hasError) {
          return CrmQueryErrorCard(queryName: 'Kuyruk', error: snapshot.error!, onRetry: _reload);
        }
        final items = snapshot.data ?? [];
        if (items.isEmpty) {
          return const CrmEmptyState(message: 'Atanmış kayıt yok.', icon: Icons.inbox_outlined);
        }
        return ListView.separated(
          itemCount: items.length,
          separatorBuilder: (_, __) => const Divider(height: 1),
          itemBuilder: (context, index) {
            final row = items[index];
            return ListTile(
              title: Text(row['subject']?.toString() ?? 'Kayıt', style: TextStyle(color: AppTheme.textCream)),
              subtitle: Text(
                '${row['caseNumber'] ?? ''} • ${row['status'] ?? ''} • ${row['priority'] ?? ''}',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
              ),
              onTap: () async {
                final caseId = row['caseId']?.toString();
                if (caseId == null) return;
                await Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => CrmCaseDetailScreen(staff: widget.staff, caseId: caseId),
                  ),
                );
                _reload();
              },
            );
          },
        );
      },
    );
  }

  Widget _taskList(Future<List<Map<String, dynamic>>>? future) {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return Center(child: CircularProgressIndicator(color: AppTheme.accentMustard));
        }
        final items = snapshot.data ?? [];
        if (items.isEmpty) {
          return const CrmEmptyState(message: 'Atanmış görev yok.', icon: Icons.task_outlined);
        }
        return ListView.separated(
          itemCount: items.length,
          separatorBuilder: (_, __) => const Divider(height: 1),
          itemBuilder: (context, index) {
            final row = items[index];
            return ListTile(
              title: Text(row['title']?.toString() ?? 'Görev', style: TextStyle(color: AppTheme.textCream)),
              subtitle: Text(row['status']?.toString() ?? '', style: TextStyle(color: AppTheme.secondaryGrey)),
            );
          },
        );
      },
    );
  }
}
