import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';
import 'widgets/live_visitors_card.dart';

class CrmAgentDashboardScreen extends StatefulWidget {
  const CrmAgentDashboardScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmAgentDashboardScreen> createState() => _CrmAgentDashboardScreenState();
}

class _CrmAgentDashboardScreenState extends State<CrmAgentDashboardScreen> {
  final _service = CrmWorkspaceService();
  Future<Map<String, dynamic>>? _future;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    setState(() {
      _future = _service.getAgentDashboard(
        environment: widget.staff.environment,
        testRunId: widget.staff.testRunId,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return Center(child: CircularProgressIndicator(color: AppTheme.accentMustard));
        }
        if (snapshot.hasError) {
          return CrmQueryErrorCard(
            queryName: 'Kontrol Paneli',
            error: snapshot.error!,
            onRetry: _load,
          );
        }
        final data = snapshot.data ?? {};
        final cards = [
          _KpiCard('Atanan kayıtlar', data['assignedCases']),
          _KpiCard('Acil kayıtlar', data['urgentCases']),
          _KpiCard('Geciken görevler', data['overdueTasks']),
          _KpiCard('Müşteri bekliyor', data['waitingForCustomer']),
          _KpiCard('Usta bekliyor', data['waitingForProvider']),
          _KpiCard('Ekip bekliyor', data['waitingForInternalTeam']),
          _KpiCard('Açık şikayetler', data['unresolvedComplaints']),
          _KpiCard('Acil vakalar', data['emergencyCases']),
          _KpiCard('Bugün çözülen', data['resolvedToday']),
          _KpiCard('Bugün kayıt olan müşteri', data['newCustomersToday']),
          _KpiCard('Bugün kayıt olan usta', data['newProvidersToday']),
        ];
        return RefreshIndicator(
          color: AppTheme.accentMustard,
          onRefresh: () async => _load(),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              const LiveVisitorsCard(),
              const SizedBox(height: 16),
              Text(
                'Operasyon özeti',
                style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold, fontSize: 16),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 12,
                runSpacing: 12,
                children: cards,
              ),
            ],
          ),
        );
      },
    );
  }
}

class _KpiCard extends StatelessWidget {
  const _KpiCard(this.label, this.value);

  final String label;
  final dynamic value;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 160,
      child: Card(
        color: AppTheme.surfaceOlive,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12)),
              const SizedBox(height: 8),
              Text(
                '${value ?? 0}',
                style: TextStyle(color: AppTheme.accentMustard, fontSize: 24, fontWeight: FontWeight.bold),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
