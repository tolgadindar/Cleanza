import 'package:flutter/material.dart';

import '../../core/crm/ai_assistance_data.dart';
import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/ai_service.dart';
import 'crm_job_detail_screen.dart';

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
    final monitoringSummary = Map<String, dynamic>.from(
      (_monitoring?['summary'] as Map?) ?? const {},
    );
    final offerRiskJobs = ((_monitoring?['offerRiskJobs'] as List?) ?? const [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList();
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
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _funnelMetric('Talep', monitoringSummary['jobsRequested']),
              _funnelMetric('Teklif alan', monitoringSummary['jobsWithOffer']),
              _funnelMetric('Kabul', monitoringSummary['jobsAccepted']),
              _funnelMetric('Ödeme', monitoringSummary['jobsPaid']),
              _funnelMetric('Tamamlanan', monitoringSummary['jobsCompleted']),
              _funnelMetric(
                'Teklifsiz aktif',
                monitoringSummary['activeWithoutOffer'],
                warning:
                    (monitoringSummary['activeWithoutOffer'] as num? ?? 0) > 0,
              ),
              _funnelMetric(
                'İlk teklif ölçülen',
                monitoringSummary['firstOfferMeasuredJobs'],
              ),
              _funnelMetric(
                'İlk teklif medyan',
                '${monitoringSummary['firstOfferMedianMinutes'] ?? 0} dk',
              ),
              _funnelMetric(
                'İlk teklif P90',
                '${monitoringSummary['firstOfferP90Minutes'] ?? 0} dk',
              ),
              _funnelMetric(
                'En eski teklifsiz',
                '${monitoringSummary['oldestActiveWithoutOfferMinutes'] ?? 0} dk',
                warning:
                    (monitoringSummary['activeWithoutOffer'] as num? ?? 0) > 0,
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'Teklif kapsaması %${monitoringSummary['offerCoveragePercent'] ?? 0} • '
            'Kabul %${monitoringSummary['acceptancePercent'] ?? 0} • '
            'Ödeme %${monitoringSummary['paymentPercent'] ?? 0} • '
            'Tamamlama %${monitoringSummary['completionPercent'] ?? 0}',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if (offerRiskJobs.isNotEmpty) ...[
            const SizedBox(height: 16),
            const Text(
              'Concierge — teklifsiz talepler',
              style: TextStyle(color: AppTheme.accentMustard),
            ),
            const SizedBox(height: 4),
            const Text(
              'En uzun süredir bekleyen talepler önce gösterilir. Müdahale ve kayıt için iş detayını açın.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
            const SizedBox(height: 8),
            for (final risk in offerRiskJobs)
              Card(
                color: AppTheme.surfaceOlive,
                child: ListTile(
                  leading: const Icon(
                    Icons.notification_important_outlined,
                    color: Colors.orange,
                  ),
                  title: Text(
                    [risk['category']?.toString(), risk['district']?.toString()]
                        .where((value) => value != null && value.isNotEmpty)
                        .join(' • '),
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                  subtitle: Text(
                    risk['ageMinutes'] == null
                        ? 'Bekleme süresi ölçülemedi'
                        : '${risk['ageMinutes']} dakikadır teklif yok',
                    style: const TextStyle(color: AppTheme.secondaryGrey),
                  ),
                  trailing: const Icon(
                    Icons.chevron_right,
                    color: AppTheme.secondaryGrey,
                  ),
                  onTap: () {
                    final jobId = risk['jobId']?.toString() ?? '';
                    if (jobId.isEmpty) return;
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => CrmJobDetailScreen(jobId: jobId),
                      ),
                    );
                  },
                ),
              ),
          ],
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

  Widget _funnelMetric(String label, Object? value, {bool warning = false}) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(
          color: warning
              ? Colors.orange
              : AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: Text(
        '$label: ${value ?? 0}',
        style: TextStyle(
          color: warning ? Colors.orange : AppTheme.textCream,
          fontWeight: FontWeight.w600,
          fontSize: 12,
        ),
      ),
    );
  }
}
