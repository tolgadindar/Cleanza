import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'crm_case_detail_screen.dart';
import 'crm_case_labels.dart';
import 'widgets/crm_dashboard_widgets.dart';

/// One tab in the Destek Kayıtları screen — a label plus a predicate over the
/// raw case row. Owner request 2026-10-16: "her başvuru türü faklı sekmede
/// olsun" — every application/case TYPE used to land in one long mixed list
/// (usta başvurusu, keşif operatörü, müşteri destek, memnuniyet araması, all
/// together), so a real support request was easy to miss among application
/// noise. Cases are fetched once (same listCases call as before) and bucketed
/// client-side — no new backend query, `caseType`/`tags` are already in the
/// existing projection.
class _CaseCategory {
  const _CaseCategory(this.label, this.matches);

  final String label;
  final bool Function(Map<String, dynamic> row) matches;
}

bool _hasTag(Map<String, dynamic> row, String tag) {
  final tags = row['tags'];
  return tags is List && tags.contains(tag);
}

final List<_CaseCategory> _categories = [
  _CaseCategory(
    'Usta Başvuruları',
    (row) => row['caseType'] == 'provider_request' && !_hasTag(row, 'discovery_operator'),
  ),
  _CaseCategory(
    'Keşif Operatörü',
    (row) => row['caseType'] == 'provider_request' && _hasTag(row, 'discovery_operator'),
  ),
  _CaseCategory('Müşteri Destek', (row) => _hasTag(row, 'customer_support')),
  _CaseCategory(
    'Memnuniyet Araması',
    (row) => row['caseType'] == 'customer_satisfaction_call',
  ),
  _CaseCategory(
    'Usta Onboarding Araması',
    (row) => row['caseType'] == 'provider_onboarding_call',
  ),
  _CaseCategory('Kurumsal', (row) => row['caseType'] == 'corporate_onboarding'),
  _CaseCategory('Özel AI Araması', (row) => row['caseType'] == 'custom_ai_call'),
];

bool _matchesAnyNamedCategory(Map<String, dynamic> row) =>
    _categories.any((c) => c.matches(row));

class CrmCasesScreen extends StatefulWidget {
  const CrmCasesScreen({
    super.key,
    required this.staff,
    this.title = 'Destek Kayıtları',
  });

  final StaffModel staff;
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
        testRunId: widget.staff.testRunId,
        limit: 100,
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
      'caseType': 'customer_request',
      'priority': 'normal',
      'environment': 'sandbox',
      'testRunId': widget.staff.testRunId,
    });
    _reload();
  }

  /// Owner request 2026-10-16: "başvuran ismi ve mesleği gözüksün, İsimsiz
  /// başvuru istemiyorum" — for a provider application/onboarding-call row,
  /// prefer the applicant's CURRENT name/profession (joined live off the
  /// user doc server-side) over the frozen `subject` text, which can still
  /// read "İsimsiz başvuru" for cases created before the name existed.
  String _titleFor(Map<String, dynamic> row) {
    final applicantName = row['applicantName']?.toString() ?? '';
    final caseType = row['caseType']?.toString() ?? '';
    final isProviderRow = caseType == 'provider_request' || caseType == 'provider_onboarding_call';
    if (applicantName.isNotEmpty && isProviderRow) {
      final profession = row['applicantProfession']?.toString() ?? '';
      return profession.isNotEmpty ? '$applicantName — $profession' : applicantName;
    }
    return row['subject']?.toString() ?? 'Kayıt';
  }

  Widget _buildList(List<Map<String, dynamic>> items) {
    if (items.isEmpty) {
      return CrmEmptyState(message: '${widget.title} boş.', icon: Icons.support_agent_outlined);
    }
    return ListView.separated(
      itemCount: items.length,
      separatorBuilder: (_, __) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final row = items[index];
        final status = row['status']?.toString();
        final closed = crmCaseIsClosed(status);
        final source = row['source']?.toString() ?? '';
        final wasCalled = source == 'voice_ai' ||
            source == 'voice_ai_outbound' ||
            row['outboundCallTriggered'] == true ||
            row['lastManualContactKind'] == 'call';
        final wasMessaged = row['lastManualContactKind'] == 'sms' ||
            row['lastManualContactKind'] == 'message';
        return ListTile(
          leading: Icon(
            closed ? Icons.check_circle : Icons.radio_button_unchecked,
            color: crmCaseStatusColor(status),
          ),
          title: Text(
            _titleFor(row),
            style: TextStyle(
              color: closed ? AppTheme.secondaryGrey : AppTheme.textCream,
            ),
          ),
          subtitle: Row(
            children: [
              Flexible(
                child: Text(
                  '${row['caseNumber'] ?? ''} • ${crmCaseStatusLabel(status)}',
                  style: TextStyle(color: crmCaseStatusColor(status), fontSize: 12),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              if (wasCalled) ...[
                const SizedBox(width: 6),
                Icon(Icons.call, size: 13, color: Colors.green.shade400),
              ],
              if (wasMessaged) ...[
                const SizedBox(width: 4),
                Icon(Icons.sms, size: 13, color: Colors.green.shade400),
              ],
            ],
          ),
          trailing: Text(
            crmCasePriorityLabel(row['priority']?.toString()),
            style: TextStyle(color: crmCasePriorityColor(row['priority']?.toString())),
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
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canReadCases(widget.staff)) {
      return const Center(child: CrmEmptyState(message: 'Bu bölüm için yetkiniz yok.', icon: Icons.lock_outline));
    }
    return DefaultTabController(
      length: _categories.length + 1,
      child: Column(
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
          TabBar(
            isScrollable: true,
            labelColor: AppTheme.accentMustard,
            unselectedLabelColor: AppTheme.textCream.withValues(alpha: 0.6),
            indicatorColor: AppTheme.accentMustard,
            tabs: [
              const Tab(text: 'Diğer'),
              for (final category in _categories) Tab(text: category.label),
            ],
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
                final allItems = snapshot.data ?? [];
                return TabBarView(
                  children: [
                    _buildList(allItems.where((row) => !_matchesAnyNamedCategory(row)).toList()),
                    for (final category in _categories)
                      _buildList(allItems.where(category.matches).toList()),
                  ],
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
