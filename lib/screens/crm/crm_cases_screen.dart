import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'crm_case_detail_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmCasesScreen extends StatefulWidget {
  const CrmCasesScreen({
    super.key,
    required this.staff,
    this.queue,
    this.caseTypeFilter,
    this.title = 'Destek Kayıtları',
  });

  final StaffModel staff;
  final String? queue;
  final String? caseTypeFilter;
  final String title;

  @override
  State<CrmCasesScreen> createState() => _CrmCasesScreenState();
}

class _CrmCasesScreenState extends State<CrmCasesScreen> {
  final _service = CrmWorkspaceService();
  Future<List<Map<String, dynamic>>>? _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = _service.listCases(
        environment: widget.staff.environment,
        queue: widget.queue,
        testRunId: widget.staff.testRunId,
        limit: 50,
      );
    });
  }

  Future<void> _createCase() async {
    final subjectController = TextEditingController();
    final descriptionController = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Yeni destek kaydı'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: subjectController, decoration: const InputDecoration(labelText: 'Konu')),
            TextField(
              controller: descriptionController,
              decoration: const InputDecoration(labelText: 'Açıklama'),
              minLines: 2,
              maxLines: 4,
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Oluştur')),
        ],
      ),
    );
    if (confirmed != true) return;
    await _service.createCase({
      'subject': subjectController.text.trim(),
      'description': descriptionController.text.trim(),
      'caseType': widget.caseTypeFilter ?? 'customer_request',
      'priority': 'normal',
      'environment': 'sandbox',
      'testRunId': widget.staff.testRunId,
    });
    _reload();
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canReadCases(widget.staff)) {
      return const Center(child: CrmEmptyState(message: 'Bu bölüm için yetkiniz yok.', icon: Icons.lock_outline));
    }
    return Column(
      children: [
        if (CrmPermissionGuard.canManageCases(widget.staff))
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.all(8),
              child: FilledButton.icon(
                onPressed: _createCase,
                icon: const Icon(Icons.add),
                label: const Text('Yeni kayıt'),
              ),
            ),
          ),
        Expanded(
          child: FutureBuilder<List<Map<String, dynamic>>>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return Center(child: CircularProgressIndicator(color: AppTheme.accentMustard));
              }
              if (snapshot.hasError) {
                return CrmQueryErrorCard(queryName: widget.title, error: snapshot.error!, onRetry: _reload);
              }
              var items = snapshot.data ?? [];
              if (widget.caseTypeFilter != null) {
                items = items.where((c) => c['caseType'] == widget.caseTypeFilter).toList();
              }
              if (items.isEmpty) {
                return CrmEmptyState(message: '${widget.title} boş.', icon: Icons.support_agent_outlined);
              }
              return ListView.separated(
                itemCount: items.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (context, index) {
                  final row = items[index];
                  return ListTile(
                    title: Text(row['subject']?.toString() ?? 'Kayıt', style: TextStyle(color: AppTheme.textCream)),
                    subtitle: Text(
                      '${row['caseNumber'] ?? ''} • ${row['status'] ?? ''}',
                      style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                    ),
                    trailing: Text(row['priority']?.toString() ?? '', style: TextStyle(color: AppTheme.accentMustard)),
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
          ),
        ),
      ],
    );
  }
}
