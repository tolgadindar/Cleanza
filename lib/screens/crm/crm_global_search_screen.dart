import 'package:flutter/material.dart';

import '../../core/crm/crm_query_diagnostics.dart';
import '../../core/crm/crm_staff_environment.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/admin_operations_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmGlobalSearchScreen extends StatefulWidget {
  const CrmGlobalSearchScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmGlobalSearchScreen> createState() => _CrmGlobalSearchScreenState();
}

class _CrmGlobalSearchScreenState extends State<CrmGlobalSearchScreen> {
  final _controller = TextEditingController();
  final _service = AdminOperationsService();
  Future<List<Map<String, dynamic>>>? _results;
  String? _emptyQueryMessage;
  String _entityFilter = 'all';

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _search() {
    final query = _controller.text.trim();
    if (query.isEmpty) {
      setState(() {
        _results = null;
        _emptyQueryMessage = 'Arama yapmak için en az iki karakter girin.';
      });
      return;
    }
    if (query.length < 2) {
      setState(() {
        _results = null;
        _emptyQueryMessage = 'Arama yapmak için en az iki karakter girin.';
      });
      return;
    }
    setState(() {
      _emptyQueryMessage = null;
      _results = _service.search(
        query: query,
        environment: CrmStaffEnvironment.environmentFor(widget.staff),
        entityType: _entityFilter,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: _controller,
                autofocus: true,
                onSubmitted: (_) => _search(),
                decoration: InputDecoration(
                  labelText: 'Müşteri, usta, iş, destek veya proje ara',
                  prefixIcon: const Icon(Icons.search),
                  suffixIcon: IconButton(
                    onPressed: _search,
                    icon: const Icon(Icons.arrow_forward),
                  ),
                  border: const OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                children: [
                  for (final entry in const [
                    ('all', 'Tümü'),
                    ('customer', 'Müşteri'),
                    ('provider', 'Usta'),
                    ('job', 'İş'),
                    ('support_case', 'Destek'),
                    ('project_desk', 'Proje Masası'),
                  ])
                    ChoiceChip(
                      label: Text(entry.$2),
                      selected: _entityFilter == entry.$1,
                      onSelected: (_) {
                        setState(() => _entityFilter = entry.$1);
                        if (_controller.text.trim().length >= 2) _search();
                      },
                    ),
                ],
              ),
            ],
          ),
        ),
        Expanded(child: _buildResults()),
      ],
    );
  }

  Widget _buildResults() {
    if (_emptyQueryMessage != null) {
      return CrmEmptyState(message: _emptyQueryMessage!, icon: Icons.search);
    }
    if (_results == null) {
      return const CrmEmptyState(
        message: 'Global arama: müşteri, usta, iş, destek kaydı veya proje.',
        icon: Icons.manage_search,
      );
    }
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _results,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          );
        }
        if (snapshot.hasError) {
          final diag = CrmQueryDiagnostics.fromError(
            snapshot.error!,
            queryName: 'Global arama',
          );
          return Center(
            child: CrmQueryErrorCard(
              queryName: diag.title,
              error: snapshot.error!,
              onRetry: diag.canRetry ? _search : null,
            ),
          );
        }
        final rows = snapshot.data ?? const [];
        if (rows.isEmpty) {
          return const CrmEmptyState(message: 'Eşleşen kayıt bulunamadı.');
        }
        return ListView.separated(
          padding: const EdgeInsets.all(12),
          itemCount: rows.length,
          separatorBuilder: (_, __) => const Divider(height: 1),
          itemBuilder: (context, index) => _resultTile(rows[index]),
        );
      },
    );
  }

  Widget _resultTile(Map<String, dynamic> row) {
    final type = row['type']?.toString() ?? 'unknown';
    final title = _titleFor(row, type);
    final subtitle = _subtitleFor(row, type);
    return ListTile(
      leading: Icon(_iconFor(type), color: AppTheme.accentMustard),
      title: Text(title, style: const TextStyle(color: AppTheme.textCream)),
      subtitle: Text(
        subtitle,
        style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
      ),
      trailing: CrmStatusChip(label: _typeLabel(type), color: Colors.blueGrey),
    );
  }

  String _titleFor(Map<String, dynamic> row, String type) {
    switch (type) {
      case 'customer':
        return row['fullName']?.toString().isNotEmpty == true
            ? row['fullName'].toString()
            : 'Müşteri kaydı';
      case 'provider':
        return row['provider'] is Map
            ? (row['provider'] as Map)['displayName']?.toString() ?? 'Usta'
            : 'Usta kaydı';
      case 'job':
      case 'project_desk':
        return row['title']?.toString() ?? row['id']?.toString() ?? 'İş';
      case 'support_case':
        return row['title']?.toString() ?? 'Destek kaydı';
      default:
        return row['id']?.toString() ?? 'Kayıt';
    }
  }

  String _subtitleFor(Map<String, dynamic> row, String type) {
    switch (type) {
      case 'customer':
        return [
          if (row['phoneNumber'] != null) 'Tel: ${row['phoneNumber']}',
          if (row['email'] != null) 'E-posta: ${row['email']}',
        ].join(' • ');
      case 'provider':
        final provider = row['provider'] is Map
            ? Map<String, dynamic>.from(row['provider'] as Map)
            : <String, dynamic>{};
        return [
          provider['serviceCity'],
          provider['primaryCategory'],
        ].whereType<String>().where((e) => e.isNotEmpty).join(' • ');
      case 'job':
        return [
          row['category'],
          row['district'],
          row['status'],
        ].whereType<String>().join(' • ');
      case 'project_desk':
        return [
          row['city'],
          row['district'],
          row['queue'],
        ].whereType<String>().join(' • ');
      case 'support_case':
        return [row['caseType'], row['status']].whereType<String>().join(' • ');
      default:
        return '';
    }
  }

  IconData _iconFor(String type) => switch (type) {
    'customer' => Icons.person_outline,
    'provider' => Icons.engineering_outlined,
    'job' => Icons.work_outline,
    'project_desk' => Icons.architecture_outlined,
    'support_case' => Icons.support_agent_outlined,
    _ => Icons.search,
  };

  String _typeLabel(String type) => switch (type) {
    'customer' => 'Müşteri',
    'provider' => 'Usta',
    'job' => 'İş',
    'project_desk' => 'Proje',
    'support_case' => 'Destek',
    _ => 'Kayıt',
  };
}
