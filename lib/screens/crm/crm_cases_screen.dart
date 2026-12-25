import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/firestore/firestore_timestamp.dart';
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

final List<_CaseCategory> _typedCategories = [
  _CaseCategory(
    'Usta Başvuruları',
    (row) =>
        row['caseType'] == 'provider_request' &&
        !_hasTag(row, 'discovery_operator'),
  ),
  _CaseCategory(
    'Keşif Operatörü',
    (row) =>
        row['caseType'] == 'provider_request' &&
        _hasTag(row, 'discovery_operator'),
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
  _CaseCategory(
    'Özel AI Araması',
    (row) => row['caseType'] == 'custom_ai_call',
  ),
];

bool _matchesAnyTypedCategory(Map<String, dynamic> row) =>
    _typedCategories.any((c) => c.matches(row));

/// Red team 2026-12-13: Elif's inbound phone records (`source: voice_ai`) carry
/// no tag or case type of their own, so all of them (31 of 43 open live cases)
/// sat unseen under "Diğer". They get their own tab; a phone record that also
/// belongs to a typed tab stays there.
bool _isPhoneAiCase(Map<String, dynamic> row) =>
    row['source'] == 'voice_ai' && !_matchesAnyTypedCategory(row);

final List<_CaseCategory> _categories = [
  const _CaseCategory('Telefon (YZ)', _isPhoneAiCase),
  ..._typedCategories,
];

bool _matchesAnyNamedCategory(Map<String, dynamic> row) =>
    _categories.any((c) => c.matches(row));

enum CrmCaseQueueFilter { allOpen, urgent, waiting }

bool _open(Map<String, dynamic> row) =>
    !crmCaseIsClosed(row['status']?.toString());

int _priority(Map<String, dynamic> row) => switch (row['priority']) {
  'critical' => 4,
  'urgent' => 3,
  'high' => 2,
  'low' => 0,
  _ => 1,
};

bool _waiting(Map<String, dynamic> row) => const {
  'waiting_for_customer',
  'waiting_for_provider',
  'waiting_for_internal_team',
}.contains(row['status']);

List<Map<String, dynamic>> crmCaseQueue(
  List<Map<String, dynamic>> rows,
  CrmCaseQueueFilter filter,
) {
  final pending = rows
      .where(
        (row) =>
            _open(row) &&
            switch (filter) {
              CrmCaseQueueFilter.allOpen => true,
              CrmCaseQueueFilter.urgent => _priority(row) >= 3,
              CrmCaseQueueFilter.waiting => _waiting(row),
            },
      )
      .indexed
      .toList();
  pending.sort((a, b) {
    final byPriority = _priority(b.$2).compareTo(_priority(a.$2));
    if (byPriority != 0) return byPriority;
    final byWaiting = (_waiting(a.$2) ? 1 : 0) - (_waiting(b.$2) ? 1 : 0);
    if (byWaiting != 0) return byWaiting;
    final timeA = firestoreTimestampToDate(a.$2['createdAt']);
    final timeB = firestoreTimestampToDate(b.$2['createdAt']);
    if (timeA != null && timeB != null && timeA != timeB) {
      return timeA.compareTo(timeB);
    }
    if (timeA == null && timeB != null) return 1;
    if (timeB == null && timeA != null) return -1;
    return a.$1.compareTo(b.$1);
  });
  return [for (final (_, row) in pending) row];
}

String _kind(Map<String, dynamic> row) {
  for (final category in _categories) {
    if (category.matches(row)) return category.label;
  }
  return 'Diğer destek kaydı';
}

/// Tabs of the Destek Kayıtları screen in display order: (label, rows).
/// "Diğer" (everything no named tab claims) stays first. Inside a tab open
/// cases come first, then the newest.
List<(String, List<Map<String, dynamic>>)> crmCaseTabs(
  List<Map<String, dynamic>> cases,
) {
  List<Map<String, dynamic>> ordered(Iterable<Map<String, dynamic>> rows) {
    final list = rows.toList();
    int created(Map<String, dynamic> row) =>
        firestoreTimestampToDate(row['createdAt'])?.millisecondsSinceEpoch ?? 0;
    // A stable order for equal keys: the server already sends open-first/newest.
    final indexed = [for (var i = 0; i < list.length; i++) (i, list[i])];
    indexed.sort((a, b) {
      final closedA = crmCaseIsClosed(a.$2['status']?.toString()) ? 1 : 0;
      final closedB = crmCaseIsClosed(b.$2['status']?.toString()) ? 1 : 0;
      if (closedA != closedB) return closedA - closedB;
      final byDate = created(b.$2).compareTo(created(a.$2));
      return byDate != 0 ? byDate : a.$1.compareTo(b.$1);
    });
    return [for (final entry in indexed) entry.$2];
  }

  return [
    ('Diğer', ordered(cases.where((row) => !_matchesAnyNamedCategory(row)))),
    for (final category in _categories)
      (category.label, ordered(cases.where(category.matches))),
  ];
}

int crmOpenCaseCount(List<Map<String, dynamic>> rows) =>
    rows.where((row) => !crmCaseIsClosed(row['status']?.toString())).length;

/// "Telefon (YZ) (31)": the number is the tab's OPEN cases, the work still to do.
String crmCaseTabTitle(String label, List<Map<String, dynamic>> rows) {
  final open = crmOpenCaseCount(rows);
  return open > 0 ? '$label ($open)' : label;
}

/// The tab to show first: the first one with an open case, else the first tab.
int crmFirstOpenCaseTab(List<(String, List<Map<String, dynamic>>)> tabs) {
  final index = tabs.indexWhere((tab) => crmOpenCaseCount(tab.$2) > 0);
  return index < 0 ? 0 : index;
}

/// Loads the case list; a test seam over `listCrmCases`.
typedef CrmCaseLoader = Future<List<Map<String, dynamic>>> Function();

class CrmCasesScreen extends StatefulWidget {
  const CrmCasesScreen({
    super.key,
    required this.staff,
    this.title = 'Destek Kayıtları',
    this.loadCases,
  });

  final StaffModel staff;
  final String title;
  final CrmCaseLoader? loadCases;

  @override
  State<CrmCasesScreen> createState() => _CrmCasesScreenState();
}

class _CrmCasesScreenState extends State<CrmCasesScreen>
    with SingleTickerProviderStateMixin {
  CrmWorkspaceService? _serviceInstance;
  CrmWorkspaceService get _service =>
      _serviceInstance ??= CrmWorkspaceService();
  late final TabController _tabs = TabController(
    length: _categories.length + 2,
    vsync: this,
  );
  Future<List<Map<String, dynamic>>>? _future;
  var _queueFilter = CrmCaseQueueFilter.allOpen;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<List<Map<String, dynamic>>> _load() async {
    final loader = widget.loadCases;
    final cases = loader != null
        ? await loader()
        : await _service.listCases(
            environment: widget.staff.environment,
            testRunId: widget.staff.testRunId,
            limit: 200,
          );
    return cases;
  }

  void _reload() {
    setState(() {
      _future = _load();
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
            TextField(
              controller: subjectController,
              decoration: const InputDecoration(labelText: 'Konu'),
            ),
            TextField(
              controller: descriptionController,
              decoration: const InputDecoration(labelText: 'Açıklama'),
              minLines: 2,
              maxLines: 4,
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Oluştur'),
          ),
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
    final isProviderRow =
        caseType == 'provider_request' ||
        caseType == 'provider_onboarding_call';
    if (applicantName.isNotEmpty && isProviderRow) {
      final profession = row['applicantProfession']?.toString() ?? '';
      return profession.isNotEmpty
          ? '$applicantName — $profession'
          : applicantName;
    }
    return row['subject']?.toString() ?? 'Kayıt';
  }

  Widget _buildQueue(List<Map<String, dynamic>> rows) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Padding(
        padding: const EdgeInsets.all(12),
        child: Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            for (final (filter, label) in const [
              (CrmCaseQueueFilter.allOpen, 'Tüm açıklar'),
              (CrmCaseQueueFilter.urgent, 'Acil ve kritik'),
              (CrmCaseQueueFilter.waiting, 'Yanıt / ekip bekleyen'),
            ])
              ChoiceChip(
                label: Text('$label (${crmCaseQueue(rows, filter).length})'),
                selected: _queueFilter == filter,
                onSelected: (_) => setState(() => _queueFilter = filter),
              ),
          ],
        ),
      ),
      Expanded(
        child: _buildList(
          crmCaseQueue(rows, _queueFilter),
          emptyMessage:
              'Bu filtrede açık kayıt bulunamadı. Kapalı kayıtlar tür sekmelerinde.',
        ),
      ),
    ],
  );

  Widget _buildList(List<Map<String, dynamic>> items, {String? emptyMessage}) {
    if (items.isEmpty) {
      return CrmEmptyState(
        message: emptyMessage ?? 'Bu türde kayıt yok.',
        icon: Icons.support_agent_outlined,
      );
    }
    return ListView.separated(
      itemCount: items.length,
      separatorBuilder: (_, __) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final row = items[index];
        final status = row['status']?.toString();
        final closed = crmCaseIsClosed(status);
        final source = row['source']?.toString() ?? '';
        final wasCalled =
            source == 'voice_ai' ||
            source == 'voice_ai_outbound' ||
            row['outboundCallTriggered'] == true ||
            row['lastManualContactKind'] == 'call';
        final wasMessaged =
            row['lastManualContactKind'] == 'sms' ||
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
          subtitle: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _kind(row),
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
              ),
              Row(
                children: [
                  Flexible(
                    child: Text(
                      '${row['caseNumber'] ?? ''} • ${crmCaseStatusLabel(status)}',
                      style: TextStyle(
                        color: crmCaseStatusColor(status),
                        fontSize: 12,
                      ),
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
            ],
          ),
          trailing: Text(
            crmCasePriorityLabel(row['priority']?.toString()),
            style: TextStyle(
              color: crmCasePriorityColor(row['priority']?.toString()),
            ),
          ),
          onTap: () async {
            final caseId = row['caseId']?.toString();
            if (caseId == null) return;
            await Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) =>
                    CrmCaseDetailScreen(staff: widget.staff, caseId: caseId),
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
      return const Center(
        child: CrmEmptyState(
          message: 'Bu bölüm için yetkiniz yok.',
          icon: Icons.lock_outline,
        ),
      );
    }
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snapshot) {
        final loading = snapshot.connectionState == ConnectionState.waiting;
        // While loading, the tab titles keep the counts of the previous load.
        final rows = snapshot.data ?? const <Map<String, dynamic>>[];
        final tabs = crmCaseTabs(rows);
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
            TabBar(
              controller: _tabs,
              isScrollable: true,
              labelColor: AppTheme.accentMustard,
              unselectedLabelColor: AppTheme.textCream.withValues(alpha: 0.6),
              indicatorColor: AppTheme.accentMustard,
              tabs: [
                Tab(text: crmCaseTabTitle('İşlem kuyruğu', rows)),
                for (final tab in tabs)
                  Tab(text: crmCaseTabTitle(tab.$1, tab.$2)),
              ],
            ),
            Expanded(
              child: loading
                  ? Center(
                      child: CircularProgressIndicator(
                        color: AppTheme.accentMustard,
                      ),
                    )
                  : snapshot.hasError
                  ? CrmQueryErrorCard(
                      queryName: widget.title,
                      error: snapshot.error!,
                      onRetry: _reload,
                    )
                  : TabBarView(
                      controller: _tabs,
                      children: [
                        _buildQueue(rows),
                        for (final tab in tabs) _buildList(tab.$2),
                      ],
                    ),
            ),
          ],
        );
      },
    );
  }
}
