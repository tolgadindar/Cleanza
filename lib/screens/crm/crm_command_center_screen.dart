import 'package:flutter/material.dart';

import '../../core/crm/admin_control_center_data.dart';
import '../../core/theme/app_theme.dart';
import '../../services/admin_control_center_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmCommandCenterScreen extends StatefulWidget {
  const CrmCommandCenterScreen({super.key});

  @override
  State<CrmCommandCenterScreen> createState() => _CrmCommandCenterScreenState();
}

class _CrmCommandCenterScreenState extends State<CrmCommandCenterScreen> {
  final _service = AdminControlCenterService();
  String _environment = 'sandbox';
  late Future<AdminControlCenterSnapshot> _snapshot = _load();

  Future<AdminControlCenterSnapshot> _load() =>
      _service.load(environment: _environment);

  void _selectEnvironment(String value) {
    if (value == _environment) return;
    setState(() {
      _environment = value;
      _snapshot = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Container(
          color: _environment == 'sandbox'
              ? Colors.orange.withValues(alpha: 0.18)
              : Colors.red.withValues(alpha: 0.18),
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              const Icon(Icons.shield_outlined, color: AppTheme.textCream),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  _environment == 'sandbox'
                      ? 'SANDBOX / TEST VERİLERİ'
                      : 'CANLI ORTAM — işlem öncesi kapsamı doğrulayın',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'sandbox', label: Text('Sandbox')),
                  ButtonSegment(value: 'live', label: Text('Canlı')),
                ],
                selected: {_environment},
                onSelectionChanged: (values) =>
                    _selectEnvironment(values.single),
              ),
            ],
          ),
        ),
        Expanded(
          child: FutureBuilder<AdminControlCenterSnapshot>(
            future: _snapshot,
            builder: (context, snapshot) {
              if (snapshot.connectionState != ConnectionState.done) {
                return const Center(
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                );
              }
              if (snapshot.hasError || !snapshot.hasData) {
                return Center(
                  child: CrmQueryErrorCard(
                    queryName: 'Admin Komuta Merkezi',
                    error: snapshot.error ?? 'Veri alınamadı',
                    onRetry: () => setState(() => _snapshot = _load()),
                  ),
                );
              }
              return _Dashboard(snapshot: snapshot.data!);
            },
          ),
        ),
      ],
    );
  }
}

class _Dashboard extends StatelessWidget {
  const _Dashboard({required this.snapshot});

  final AdminControlCenterSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    final cards = <(String, int, IconData)>[
      ('Aktif müşteriler', snapshot.count('customers'), Icons.people_outline),
      (
        'Onaylı ustalar',
        snapshot.count('providers', 'approved'),
        Icons.verified_outlined,
      ),
      (
        'Bekleyen ustalar',
        snapshot.count('providers', 'pending'),
        Icons.fact_check_outlined,
      ),
      (
        'Askıdaki ustalar',
        snapshot.count('providers', 'suspended'),
        Icons.block_outlined,
      ),
      ('Aktif işler', snapshot.count('activeJobs'), Icons.work_outline),
      (
        'Düzeltme bekleyen',
        snapshot.count('corrections'),
        Icons.replay_outlined,
      ),
      (
        'Emanette ödeme',
        snapshot.count('payments', 'paidHeld'),
        Icons.lock_clock_outlined,
      ),
      (
        'Ödeme hataları',
        snapshot.count('payments', 'failures'),
        Icons.error_outline,
      ),
      (
        'Muhasebe kuyruğu',
        snapshot.count('accountingQueue'),
        Icons.receipt_long_outlined,
      ),
      (
        'Gider pusulası kuyruğu',
        snapshot.count('expenseVoucherQueue'),
        Icons.description_outlined,
      ),
      ('Açık uyuşmazlıklar', snapshot.count('disputes'), Icons.gavel_outlined),
      (
        'Güvenlik uyarıları',
        snapshot.count('securityAlerts'),
        Icons.warning_amber_outlined,
      ),
    ];
    return GridView.extent(
      padding: const EdgeInsets.all(20),
      maxCrossAxisExtent: 290,
      mainAxisSpacing: 12,
      crossAxisSpacing: 12,
      childAspectRatio: 2.1,
      children: [
        for (final item in cards)
          CrmKpiCard(label: item.$1, value: '${item.$2}', icon: item.$3),
      ],
    );
  }
}
