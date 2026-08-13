import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/crm/project_desk_labels.dart';
import '../../core/crm/project_desk_models.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/project_desk_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmProjectDeskScreen extends StatefulWidget {
  const CrmProjectDeskScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmProjectDeskScreen> createState() => _CrmProjectDeskScreenState();
}

class _CrmProjectDeskScreenState extends State<CrmProjectDeskScreen> {
  final _service = ProjectDeskService();
  String _queue = ProjectDeskQueues.yeniInceleme;
  bool _loading = false;
  String? _error;
  List<Map<String, dynamic>> _items = const [];

  bool get _canDecide => CrmPermissionGuard.canDecideProjectDesk(widget.staff);
  bool get _canAssign =>
      CrmPermissionGuard.canAssignProjectAdvisor(widget.staff);
  bool get _isAdvisor => widget.staff.roleTemplate == 'strategic_field_advisor';

  ({String environment, String? testRunId}) _staffCallContext() {
    final trimmedRunId = widget.staff.testRunId?.trim();
    final testRunId = trimmedRunId != null && trimmedRunId.isNotEmpty
        ? trimmedRunId
        : null;
    final environment = widget.staff.environment == 'sandbox'
        ? 'sandbox'
        : 'live';
    return (environment: environment, testRunId: testRunId);
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final ctx = _staffCallContext();
      final response = await _service.listQueue(
        queue: _queue,
        environment: ctx.environment,
        testRunId: ctx.testRunId,
      );
      final raw = response['items'];
      final items = raw is List
          ? raw
                .map((e) => Map<String, dynamic>.from(e as Map))
                .toList(growable: false)
          : <Map<String, dynamic>>[];
      if (!mounted) return;
      setState(() {
        _items = _dedupeItems(items);
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = 'Proje masası yüklenemedi.';
        _loading = false;
      });
    }
  }

  static List<Map<String, dynamic>> _dedupeItems(
    List<Map<String, dynamic>> items,
  ) {
    final seen = <String>{};
    final out = <Map<String, dynamic>>[];
    for (final item in items) {
      final id = '${item['id'] ?? ''}'.trim();
      if (id.isEmpty || seen.contains(id)) continue;
      seen.add(id);
      out.add(item);
    }
    return out;
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Row(
            children: [
              const Icon(Icons.architecture_outlined),
              const SizedBox(width: 8),
              Text(
                'Proje Masası',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const Spacer(),
              if (_isAdvisor)
                Chip(
                  label: Text(
                    'Danışman: ${widget.staff.displayName ?? widget.staff.email}',
                    style: const TextStyle(fontSize: 12),
                  ),
                ),
            ],
          ),
        ),
        SizedBox(
          height: 44,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            children: [
              for (final queue in ProjectDeskQueues.all)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(ProjectDeskQueues.labelFor(queue)),
                    selected: _queue == queue,
                    onSelected: (_) {
                      setState(() => _queue = queue);
                      _load();
                    },
                  ),
                ),
            ],
          ),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.all(16),
            child: CrmQueryErrorCard(
              queryName: 'Proje Masası',
              error: Exception(_error),
              onRetry: _load,
            ),
          ),
        Expanded(
          child: _loading
              ? const Center(
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                )
              : _items.isEmpty
              ? const Center(child: Text('Bu kuyrukta proje yok.'))
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: _items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (context, index) => _projectCard(_items[index]),
                ),
        ),
      ],
    );
  }

  Widget _projectCard(Map<String, dynamic> item) {
    final desk = item['projectDesk'] is Map
        ? Map<String, dynamic>.from(item['projectDesk'] as Map)
        : <String, dynamic>{};
    final riskCodes = desk['riskReasons'] is List
        ? List<String>.from((desk['riskReasons'] as List).map((e) => '$e'))
        : const <String>[];
    final riskLabels = ProjectDeskRiskLabels.labelsFor(riskCodes);
    final classification = ProjectDeskClassificationLabels.labelFor(
      '${desk['classification'] ?? item['projectClassification'] ?? ''}',
    );
    final queueLabel = ProjectDeskQueues.labelFor('${desk['queue'] ?? _queue}');
    final isSandbox = item['isTestData'] == true || desk['isTestData'] == true;
    final budget = _budgetLabel(item, desk);
    final customer = _customerLabel(item, desk);
    final advisor =
        desk['assignedAdvisorName']?.toString() ??
        item['assignedAdvisorId']?.toString() ??
        'Atanmadı';
    final updatedAt = _formatUpdated(item['updatedAt'] ?? desk['updatedAt']);
    final trades = _tradesLabel(item, desk);

    return Card(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    '${item['title'] ?? item['id'] ?? 'Proje'}',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                      fontSize: 16,
                    ),
                  ),
                ),
                if (isSandbox)
                  const CrmStatusChip(label: 'Sandbox', color: Colors.orange),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '$customer • ${item['city'] ?? '—'} / ${item['district'] ?? '—'}',
              style: const TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                CrmStatusChip(label: classification, color: Colors.blueGrey),
                CrmStatusChip(label: queueLabel, color: AppTheme.accentMustard),
                if (riskLabels.isNotEmpty)
                  CrmStatusChip(
                    label: riskLabels.length > 2
                        ? '${riskLabels.take(2).join(', ')} +${riskLabels.length - 2}'
                        : riskLabels.join(', '),
                    color: Colors.redAccent,
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              'Bütçe: $budget • Ustalar: $trades',
              style: const TextStyle(color: AppTheme.textCream, fontSize: 12),
            ),
            Text(
              'Danışman: $advisor • Güncelleme: $updatedAt',
              style: const TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 11,
              ),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              children: [
                FilledButton(
                  onPressed: () => _showCard(item),
                  child: const Text('Detayı Aç'),
                ),
                if (_canAssign)
                  OutlinedButton(
                    onPressed: () => _showCard(item, focus: 'assign'),
                    child: const Text('Danışman Ata'),
                  ),
                if (_canDecide)
                  OutlinedButton(
                    onPressed: () => _showCard(item, focus: 'decide'),
                    child: const Text('Karar Ver'),
                  ),
              ],
            ),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: const Text(
                'Teknik bilgiler',
                style: TextStyle(fontSize: 12, color: AppTheme.secondaryGrey),
              ),
              children: [
                Text(
                  'Risk kodları: ${riskCodes.isEmpty ? '—' : riskCodes.join(', ')}',
                  style: const TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 11,
                  ),
                ),
                Text(
                  'İş kimliği: ${item['id'] ?? '—'}',
                  style: const TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  String _customerLabel(Map<String, dynamic> item, Map<String, dynamic> desk) {
    final masked = desk['maskedCustomerName'] ?? item['maskedCustomerName'];
    if (masked != null && '$masked'.trim().isNotEmpty) return '$masked';
    final name = item['customerDisplayName'] ?? desk['customerDisplayName'];
    if (name != null && '$name'.trim().isNotEmpty) return '$name';
    return 'Müşteri (maskeli)';
  }

  String _budgetLabel(Map<String, dynamic> item, Map<String, dynamic> desk) {
    final min = desk['estimatedBudgetMin'] ?? item['estimatedBudgetMin'];
    final max = desk['estimatedBudgetMax'] ?? item['estimatedBudgetMax'];
    if (min != null && max != null) return '$min – $max TL';
    if (max != null) return '≤ $max TL';
    if (min != null) return '≥ $min TL';
    return 'Belirtilmedi';
  }

  String _tradesLabel(Map<String, dynamic> item, Map<String, dynamic> desk) {
    final trades = desk['requiredTrades'] ?? item['requiredTrades'];
    if (trades is List && trades.isNotEmpty) {
      return trades.map((e) => '$e').join(', ');
    }
    final category = item['category'] ?? desk['category'];
    return category?.toString() ?? '—';
  }

  String _formatUpdated(Object? value) {
    if (value == null) return '—';
    final text = value.toString();
    if (text.length >= 16) return text.substring(0, 16);
    return text;
  }

  Future<void> _showCard(
    Map<String, dynamic> item, {
    String focus = 'detail',
  }) async {
    final jobId = '${item['id'] ?? ''}'.trim();
    if (jobId.isEmpty) return;
    try {
      final ctx = _staffCallContext();
      final response = await _service.getCard(
        jobId: jobId,
        testRunId: ctx.testRunId,
      );
      if (!mounted) return;
      final card = Map<String, dynamic>.from(response['card'] as Map);
      final desk = card['projectDesk'] is Map
          ? Map<String, dynamic>.from(card['projectDesk'] as Map)
          : <String, dynamic>{};
      final riskCodes = desk['riskReasons'] is List
          ? List<String>.from((desk['riskReasons'] as List).map((e) => '$e'))
          : const <String>[];
      await showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text('${card['title'] ?? jobId}'),
          content: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(card['description']?.toString() ?? ''),
                const SizedBox(height: 12),
                Text(
                  'Sınıf: ${ProjectDeskClassificationLabels.labelFor('${desk['classification'] ?? card['projectClassification'] ?? ''}')}',
                ),
                Text(
                  'Kuyruk: ${ProjectDeskQueues.labelFor('${desk['queue'] ?? _queue}')}',
                ),
                if (riskCodes.isNotEmpty)
                  Text(
                    'Riskler: ${ProjectDeskRiskLabels.labelsFor(riskCodes).join(', ')}',
                  ),
                if (focus == 'assign')
                  const Padding(
                    padding: EdgeInsets.only(top: 12),
                    child: Text(
                      'Danışman atama işlemi denetimli akış üzerinden yapılır.',
                    ),
                  ),
                if (focus == 'decide')
                  const Padding(
                    padding: EdgeInsets.only(top: 12),
                    child: Text(
                      'Nihai karar Cleanza yönetim onay akışına tabidir.',
                    ),
                  ),
                if (_isAdvisor)
                  const Padding(
                    padding: EdgeInsets.only(top: 12),
                    child: Text(
                      'Yalnızca öneri gönderebilirsiniz; nihai karar Cleanza yönetimindedir.',
                    ),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Kapat'),
            ),
          ],
        ),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Proje kartı yüklenemedi.')));
    }
  }
}
