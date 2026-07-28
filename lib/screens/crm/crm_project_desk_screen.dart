import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/crm/project_desk_models.dart';
import '../../models/staff_model.dart';
import '../../services/project_desk_service.dart';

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
  bool get _isAdvisor => widget.staff.roleTemplate == 'strategic_field_advisor';

  /// Matches CRM screens such as [CrmScheduleScreen]: `StaffModel.environment`
  /// is authoritative (`isTestData` on the staff doc); `testRunId` is optional
  /// sandbox isolation only.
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
        _items = items;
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
            child: Text(_error!, style: const TextStyle(color: Colors.red)),
          ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _items.isEmpty
              ? const Center(child: Text('Bu kuyrukta proje yok.'))
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: _items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (context, index) {
                    final item = _items[index];
                    final desk = item['projectDesk'] is Map
                        ? Map<String, dynamic>.from(item['projectDesk'] as Map)
                        : <String, dynamic>{};
                    final risk = desk['riskReasons'];
                    return Card(
                      child: ListTile(
                        title: Text(
                          '${item['title'] ?? item['id'] ?? 'Proje'}',
                        ),
                        subtitle: Text(
                          [
                            item['city'],
                            item['district'],
                            if (risk is List && risk.isNotEmpty)
                              'Risk: ${risk.join(', ')}',
                          ].whereType<String>().join(' · '),
                        ),
                        trailing: _canDecide
                            ? const Icon(Icons.gavel_outlined)
                            : const Icon(Icons.chevron_right),
                        onTap: () => _showCard(item),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  Future<void> _showCard(Map<String, dynamic> item) async {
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
                if (card['projectDesk'] is Map) ...[
                  Text(
                    'Sınıf: ${(card['projectDesk'] as Map)['classification'] ?? card['projectClassification'] ?? '-'}',
                  ),
                  Text(
                    'Kuyruk: ${ProjectDeskQueues.labelFor('${(card['projectDesk'] as Map)['queue'] ?? _queue}')}',
                  ),
                ],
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
