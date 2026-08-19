import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmCaseDetailScreen extends StatefulWidget {
  const CrmCaseDetailScreen({
    super.key,
    required this.staff,
    required this.caseId,
  });

  final StaffModel staff;
  final String caseId;

  @override
  State<CrmCaseDetailScreen> createState() => _CrmCaseDetailScreenState();
}

class _CrmCaseDetailScreenState extends State<CrmCaseDetailScreen> {
  final _service = CrmWorkspaceService();
  Future<Map<String, dynamic>>? _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = _service.getCaseDetail(
        caseId: widget.caseId,
        testRunId: widget.staff.testRunId,
      );
    });
  }

  Future<void> _addNote() async {
    final controller = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('İç not ekle'),
        content: TextField(controller: controller, minLines: 3, maxLines: 6),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Kaydet'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    await _service.addCaseNote(
      caseId: widget.caseId,
      note: controller.text.trim(),
      testRunId: widget.staff.testRunId,
    );
    _reload();
  }

  Future<void> _resolve() async {
    await _service.resolveCase(
      caseId: widget.caseId,
      testRunId: widget.staff.testRunId,
    );
    _reload();
  }

  Future<void> _reopen() async {
    await _service.reopenCase(
      caseId: widget.caseId,
      testRunId: widget.staff.testRunId,
    );
    _reload();
  }

  Future<void> _waitCustomer() async {
    await _service.updateCase({
      'caseId': widget.caseId,
      'status': 'waiting_for_customer',
      'testRunId': widget.staff.testRunId,
    });
    _reload();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Destek kaydı',
        actions: [
          if (CrmPermissionGuard.canManageCases(widget.staff))
            IconButton(
              onPressed: _addNote,
              icon: const Icon(Icons.note_add_outlined),
            ),
        ],
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            );
          }
          if (snapshot.hasError) {
            return CrmQueryErrorCard(
              queryName: 'Kayıt detayı',
              error: snapshot.error!,
              onRetry: _reload,
            );
          }
          final data = snapshot.data ?? {};
          final caseRow = Map<String, dynamic>.from(data['case'] as Map? ?? {});
          final timeline = (data['timeline'] as List? ?? [])
              .map((e) => Map<String, dynamic>.from(e as Map))
              .toList();
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                caseRow['subject']?.toString() ?? '',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                '${caseRow['caseNumber'] ?? ''} • ${caseRow['status'] ?? ''} • ${caseRow['priority'] ?? ''}',
                style: const TextStyle(color: AppTheme.secondaryGrey),
              ),
              const SizedBox(height: 8),
              Text(
                caseRow['description']?.toString() ?? '',
                style: const TextStyle(color: AppTheme.textCream),
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                children: [
                  if (CrmPermissionGuard.canManageCases(widget.staff))
                    OutlinedButton(
                      onPressed: _waitCustomer,
                      child: const Text('Müşteri bekleniyor'),
                    ),
                  if (CrmPermissionGuard.canManageCases(widget.staff))
                    OutlinedButton(
                      onPressed: _resolve,
                      child: const Text('Çöz'),
                    ),
                  if (widget.staff.hasPermission('cases.reopen'))
                    OutlinedButton(
                      onPressed: _reopen,
                      child: const Text('Yeniden aç'),
                    ),
                ],
              ),
              const SizedBox(height: 24),
              const Text(
                'Zaman çizelgesi',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              for (final entry in timeline)
                ListTile(
                  dense: true,
                  title: Text(
                    entry['action']?.toString() ?? '',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 13,
                    ),
                  ),
                  subtitle: Text(
                    '${entry['actorRole'] ?? ''} • ${entry['actorStaffId']?.toString().substring(0, 6) ?? ''}…',
                    style: const TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 11,
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
