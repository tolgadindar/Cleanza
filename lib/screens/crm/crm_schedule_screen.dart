import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/scheduling_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmScheduleScreen extends StatefulWidget {
  const CrmScheduleScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmScheduleScreen> createState() => _CrmScheduleScreenState();
}

class _CrmScheduleScreenState extends State<CrmScheduleScreen> {
  final _service = SchedulingService();
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _overview;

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
      final data = await _service.getAdminScheduleOverview(
        view: 'daily',
        environment: widget.staff.environment,
        testRunId: widget.staff.testRunId,
      );
      if (!mounted) return;
      setState(() => _overview = data);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Takvim yüklenemedi.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final summary = Map<String, dynamic>.from(
      (_overview?['summary'] as Map?) ?? const {},
    );
    final analytics = Map<String, dynamic>.from(
      (_overview?['capacityAnalytics'] as Map?) ?? const {},
    );
    final rows = (_overview?['rows'] as List?)?.cast<Map>() ?? const [];

    return RefreshIndicator(
      color: AppTheme.accentMustard,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          CrmSectionCard(
            title: 'Günlük takvim',
            subtitle: 'Kapasite, çakışma ve yedek kuyruğu',
            child: _loading
                ? const Center(
                    child: CircularProgressIndicator(
                      color: AppTheme.accentMustard,
                    ),
                  )
                : _error != null
                ? CrmQueryErrorCard(
                    queryName: 'Takvim',
                    error: _error ?? 'unknown',
                    onRetry: _load,
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          _chip('Toplam', '${summary['total'] ?? 0}'),
                          _chip('Çakışma', '${summary['conflicts'] ?? 0}'),
                          _chip('Atanmamış', '${summary['unassigned'] ?? 0}'),
                          _chip('Geciken', '${summary['late'] ?? 0}'),
                          _chip(
                            'Yedek kuyruk',
                            '${summary['backupQueue'] ?? 0}',
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'Doluluk: %${analytics['averageUtilization'] ?? 0} • Yedek devreye alma: ${analytics['backupActivationRate'] ?? 0}',
                        style: const TextStyle(
                          color: AppTheme.secondaryGrey,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
          ),
          const SizedBox(height: 16),
          CrmSectionCard(
            title: 'Planlanan işler',
            child: _loading
                ? const SizedBox.shrink()
                : rows.isEmpty
                ? const CrmEmptyState(message: 'Henüz planlı iş yok.')
                : Column(
                    children: rows.take(20).map((row) {
                      final map = Map<String, dynamic>.from(row);
                      return ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          'İş ${map['jobId'] ?? '—'}',
                          style: const TextStyle(
                            color: AppTheme.textCream,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        subtitle: Text(
                          '${map['scheduleStatus'] ?? '—'} • ${map['activeProviderId'] ?? 'atanmadı'}',
                          style: const TextStyle(
                            color: AppTheme.secondaryGrey,
                            fontSize: 11,
                          ),
                        ),
                      );
                    }).toList(),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _chip(String label, String value) {
    return Chip(
      label: Text('$label: $value', style: const TextStyle(fontSize: 11)),
      backgroundColor: AppTheme.surfaceOlive,
      side: BorderSide.none,
    );
  }
}
