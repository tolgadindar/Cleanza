import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/regulated_report_service.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/provider/regulated_report_evidence_picker.dart';

/// Periyodik bakım ziyaret raporu — submitMaintenanceVisitReport için
/// zorunlu alanlar. Rapor gönderilmeden ziyaret tamamlanamaz.
class MaintenanceVisitReportScreen extends StatefulWidget {
  const MaintenanceVisitReportScreen({
    super.key,
    required this.jobId,
    this.occurrenceId,
    this.isTestData = false,
    this.testRunId,
  });

  final String jobId;
  final String? occurrenceId;
  final bool isTestData;
  final String? testRunId;

  @override
  State<MaintenanceVisitReportScreen> createState() =>
      _MaintenanceVisitReportScreenState();
}

class _MaintenanceVisitReportScreenState
    extends State<MaintenanceVisitReportScreen> {
  final _workPerformed = TextEditingController();
  final _findings = TextEditingController();
  final _recommendations = TextEditingController();
  final _detectedRisks = TextEditingController();
  final _followUpRequirements = TextEditingController();
  List<String> _beforeEvidence = const [];
  List<String> _afterEvidence = const [];
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [
      _workPerformed,
      _findings,
      _recommendations,
      _detectedRisks,
      _followUpRequirements,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (_beforeEvidence.isEmpty || _afterEvidence.isEmpty) {
      setState(
        () => _error = 'Başlangıç ve bitiş kanıt fotoğrafları zorunludur.',
      );
      return;
    }
    if (_workPerformed.text.trim().isEmpty) {
      setState(() => _error = 'Yapılan iş zorunludur.');
      return;
    }
    if (_findings.text.trim().isEmpty) {
      setState(() => _error = 'Bulgular zorunludur.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await RegulatedReportService().submitMaintenanceVisitReport({
        'jobId': widget.jobId,
        if (widget.occurrenceId != null) 'occurrenceId': widget.occurrenceId,
        'workPerformed': _workPerformed.text.trim(),
        'findings': _findings.text.trim(),
        'recommendations': _recommendations.text.trim(),
        'detectedRisks': _detectedRisks.text.trim(),
        'followUpRequirements': _followUpRequirements.text.trim(),
        'beforeEvidence': _beforeEvidence,
        'afterEvidence': _afterEvidence,
        'isTestData': widget.isTestData,
        if (widget.testRunId != null) 'testRunId': widget.testRunId,
      });
      if (mounted) {
        showThemedSnackBar(
          context,
          'Bakım raporu gönderildi.',
          type: FeedbackType.success,
        );
        Navigator.of(context).pop(true);
      }
    } catch (e) {
      setState(() => _error = SafeUserError.messageFor(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Bakım Ziyaret Raporu',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _field('Yapılan iş', _workPerformed, maxLines: 3),
          _field('Bulgular', _findings, maxLines: 3),
          _field('Öneriler (varsa)', _recommendations, maxLines: 2),
          _field('Tespit edilen riskler (varsa)', _detectedRisks, maxLines: 2),
          _field(
            'Takip gereksinimleri (varsa)',
            _followUpRequirements,
            maxLines: 2,
          ),
          const SizedBox(height: 12),
          RegulatedReportEvidencePicker(
            jobId: widget.jobId,
            label: 'Başlangıç kanıtı',
            onUrlsChanged: (urls) => setState(() => _beforeEvidence = urls),
          ),
          const SizedBox(height: 12),
          RegulatedReportEvidencePicker(
            jobId: widget.jobId,
            label: 'Bitiş kanıtı',
            onUrlsChanged: (urls) => setState(() => _afterEvidence = urls),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: Colors.redAccent)),
          ],
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _submitting ? null : _submit,
            style: FilledButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.backgroundOlive,
            ),
            child: Text(_submitting ? 'Gönderiliyor…' : 'Raporu Gönder'),
          ),
        ],
      ),
    );
  }

  Widget _field(
    String label,
    TextEditingController controller, {
    int maxLines = 1,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextField(
        controller: controller,
        maxLines: maxLines,
        style: TextStyle(color: AppTheme.textCream),
        decoration: InputDecoration(
          labelText: label,
          labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.54)),
        ),
      ),
    );
  }
}
