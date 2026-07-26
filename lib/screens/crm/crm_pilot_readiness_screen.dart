import 'package:flutter/material.dart';

import '../../core/crm/ai_assistance_data.dart';
import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/ai_service.dart';

class CrmPilotReadinessScreen extends StatefulWidget {
  const CrmPilotReadinessScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmPilotReadinessScreen> createState() =>
      _CrmPilotReadinessScreenState();
}

class _CrmPilotReadinessScreenState extends State<CrmPilotReadinessScreen> {
  final _service = AiService();
  final _reason = TextEditingController();
  bool _loading = true;
  String? _error;
  PilotReadinessOverview? _overview;
  Map<String, dynamic>? _monitoring;
  String? _launchDecisionId;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (!CrmPermissionGuard.canViewPilotReadiness(widget.staff)) {
      setState(() {
        _loading = false;
        _error = 'Pilot hazırlık yetkisi gerekli.';
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final overview = await _service.getPilotReadinessOverview(
        testRunId: widget.staff.testRunId,
      );
      Map<String, dynamic>? monitoring;
      if (CrmPermissionGuard.canViewPilotMonitoring(widget.staff)) {
        monitoring = await _service.getPilotMonitoring(
          testRunId: widget.staff.testRunId,
        );
      }
      setState(() {
        _overview = overview;
        _monitoring = monitoring;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _loading = false;
        _error = 'Pilot hazırlık verisi yüklenemedi.';
      });
    }
  }

  Future<void> _reevaluate() async {
    if (!CrmPermissionGuard.canEvaluatePilotReadiness(widget.staff)) return;
    setState(() => _loading = true);
    try {
      final overview = await _service.evaluatePilotReadiness(
        testRunId: widget.staff.testRunId,
      );
      setState(() {
        _overview = overview;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _loading = false;
        _error = 'Değerlendirme başarısız.';
      });
    }
  }

  Future<void> _approveLaunch() async {
    if (!CrmPermissionGuard.canApprovePilotLaunch(widget.staff)) return;
    final reason = _reason.text.trim();
    if (reason.length < 5) {
      setState(() => _error = 'Onay nedeni zorunludur (min. 5 karakter).');
      return;
    }
    try {
      final result = await _service.approvePilotLaunch(
        reason: reason,
        testRunId: widget.staff.testRunId,
        rollbackPlan: 'Pilot kapanışı manuel yönetilir.',
      );
      setState(() {
        _launchDecisionId = result['decisionId'] as String?;
        _error = null;
      });
    } catch (_) {
      setState(() => _error = 'Pilot onayı kaydedilemedi.');
    }
  }

  Color _statusColor(String status) => switch (status) {
    'ready' => Colors.green,
    'warning' => Colors.orange,
    'blocked' => Colors.red,
    _ => AppTheme.secondaryGrey,
  };

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null && _overview == null) {
      return Center(child: Text(_error!));
    }
    final overview = _overview!;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'Pilot Hazırlığı — ${overview.city}',
          style: const TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.bold,
            fontSize: 18,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'Genel durum: ${overview.overall.toUpperCase()}',
          style: TextStyle(color: _statusColor(overview.overall)),
        ),
        if (overview.autoActivation)
          const Text(
            'UYARI: otomatik aktivasyon',
            style: TextStyle(color: Colors.red),
          )
        else
          const Text(
            'Otomatik pazar aktivasyonu kapalı.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
        const SizedBox(height: 12),
        for (final check in overview.checks)
          Card(
            color: AppTheme.surfaceOlive,
            child: ListTile(
              leading: Icon(
                Icons.circle,
                color: _statusColor(check.status),
                size: 12,
              ),
              title: Text(
                check.label,
                style: const TextStyle(color: AppTheme.textCream),
              ),
              subtitle: Text(
                check.detail,
                style: const TextStyle(color: AppTheme.secondaryGrey),
              ),
            ),
          ),
        if (CrmPermissionGuard.canEvaluatePilotReadiness(widget.staff))
          OutlinedButton(
            onPressed: _reevaluate,
            child: const Text('Yeniden değerlendir'),
          ),
        if (_monitoring != null) ...[
          const SizedBox(height: 16),
          const Text(
            'Pilot izleme',
            style: TextStyle(color: AppTheme.accentMustard),
          ),
          Text(
            'İşler: ${(_monitoring!['summary'] as Map?)?['jobsRequested'] ?? 0} • '
            'AI: ${(_monitoring!['summary'] as Map?)?['aiUsage'] ?? 0}',
            style: const TextStyle(color: AppTheme.textCream),
          ),
        ],
        if (CrmPermissionGuard.canApprovePilotLaunch(widget.staff)) ...[
          const SizedBox(height: 16),
          TextField(
            controller: _reason,
            decoration: const InputDecoration(labelText: 'Pilot onay nedeni'),
          ),
          FilledButton(
            onPressed: _approveLaunch,
            child: const Text('Pilot GO onayı (manuel)'),
          ),
          if (_launchDecisionId != null)
            Text(
              'Karar kaydı: $_launchDecisionId',
              style: const TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 11,
              ),
            ),
        ],
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(_error!, style: const TextStyle(color: Colors.orange)),
          ),
      ],
    );
  }
}
