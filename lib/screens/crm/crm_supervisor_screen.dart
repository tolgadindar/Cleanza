import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmSupervisorScreen extends StatefulWidget {
  const CrmSupervisorScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmSupervisorScreen> createState() => _CrmSupervisorScreenState();
}

class _CrmSupervisorScreenState extends State<CrmSupervisorScreen> {
  final _service = CrmWorkspaceService();
  Future<Map<String, dynamic>>? _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = _service.getSupervisorSnapshot(
        environment: widget.staff.environment,
        testRunId: widget.staff.testRunId,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canSupervise(widget.staff)) {
      return const Center(child: CrmEmptyState(message: 'Süpervizör yetkisi gerekli.', icon: Icons.lock_outline));
    }
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return Center(child: CircularProgressIndicator(color: AppTheme.accentMustard));
        }
        if (snapshot.hasError) {
          return CrmQueryErrorCard(queryName: 'Süpervizör', error: snapshot.error!, onRetry: _reload);
        }
        final data = snapshot.data ?? {};
        final workload = (data['teamWorkload'] as List? ?? []).cast<Map>();
        final backlog = (data['queueBacklog'] as List? ?? []).cast<Map>();
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: [
                _kpi('Açık kayıt', data['assignedCaseCount']),
                _kpi('Geciken', data['overdueCaseCount']),
                _kpi('Eskale', data['escalatedCases']),
                _kpi('Kritik', data['criticalCases']),
                _kpi('SLA ihlali', data['slaViolations']),
                _kpi('Yeniden açılan', data['reopenedCases']),
              ],
            ),
            const SizedBox(height: 20),
            Text('Kuyruk yükü', style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.bold)),
            for (final row in backlog)
              ListTile(
                dense: true,
                title: Text(row['queue']?.toString() ?? '', style: TextStyle(color: AppTheme.textCream)),
                trailing: Text('${row['count'] ?? 0}', style: TextStyle(color: AppTheme.accentMustard)),
              ),
            const SizedBox(height: 20),
            Text('Ekip iş yükü', style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.bold)),
            for (final row in workload)
              ListTile(
                dense: true,
                title: Text(row['name']?.toString() ?? row['staffId']?.toString() ?? '', style: TextStyle(color: AppTheme.textCream)),
                subtitle: Text('Müsaitlik: ${row['availability'] ?? '—'}', style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11)),
                trailing: Text('${row['openCases'] ?? 0}', style: TextStyle(color: AppTheme.accentMustard)),
              ),
          ],
        );
      },
    );
  }

  Widget _kpi(String label, dynamic value) {
    return Card(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11)),
            Text('$value', style: TextStyle(color: AppTheme.accentMustard, fontSize: 20, fontWeight: FontWeight.bold)),
          ],
        ),
      ),
    );
  }
}
