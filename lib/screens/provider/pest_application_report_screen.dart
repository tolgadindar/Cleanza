import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/regulated_report_service.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/provider/regulated_report_evidence_picker.dart';

/// İlaçlama (pest control) uygulama raporu — submitPestApplicationReport
/// için zorunlu tüm alanlar. Rapor gönderilmeden ziyaret tamamlanamaz.
class PestApplicationReportScreen extends StatefulWidget {
  const PestApplicationReportScreen({
    super.key,
    required this.jobId,
    this.isTestData = false,
    this.testRunId,
  });

  final String jobId;
  final bool isTestData;
  final String? testRunId;

  @override
  State<PestApplicationReportScreen> createState() =>
      _PestApplicationReportScreenState();
}

class _PestApplicationReportScreenState
    extends State<PestApplicationReportScreen> {
  final _targetPest = TextEditingController();
  final _applicationArea = TextEditingController();
  final _productDetails = TextEditingController();
  final _applicationMethod = TextEditingController();
  final _reentryInstructions = TextEditingController();
  final _safetyPrecautions = TextEditingController();
  final _occupantsWarnings = TextEditingController();
  final _ventilationInstructions = TextEditingController();
  final _followUp = TextEditingController();
  List<String> _beforeEvidence = const [];
  List<String> _afterEvidence = const [];
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [
      _targetPest,
      _applicationArea,
      _productDetails,
      _applicationMethod,
      _reentryInstructions,
      _safetyPrecautions,
      _occupantsWarnings,
      _ventilationInstructions,
      _followUp,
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
    for (final entry in {
      'Hedef zararlı': _targetPest,
      'Uygulama alanı': _applicationArea,
      'Ürün / madde bilgisi': _productDetails,
      'Uygulama yöntemi': _applicationMethod,
      'Yeniden giriş talimatı': _reentryInstructions,
      'Güvenlik önlemleri': _safetyPrecautions,
    }.entries) {
      if (entry.value.text.trim().isEmpty) {
        setState(() => _error = '${entry.key} zorunludur.');
        return;
      }
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await RegulatedReportService().submitPestApplicationReport({
        'jobId': widget.jobId,
        'targetPest': _targetPest.text.trim(),
        'applicationArea': _applicationArea.text.trim(),
        'productDetails': _productDetails.text.trim(),
        'applicationMethod': _applicationMethod.text.trim(),
        'reentryInstructions': _reentryInstructions.text.trim(),
        'safetyPrecautions': _safetyPrecautions.text.trim(),
        'occupantsPetsPlantsWarnings': _occupantsWarnings.text.trim(),
        'ventilationInstructions': _ventilationInstructions.text.trim(),
        'followUpRecommendation': _followUp.text.trim(),
        'beforeEvidence': _beforeEvidence,
        'afterEvidence': _afterEvidence,
        'isTestData': widget.isTestData,
        if (widget.testRunId != null) 'testRunId': widget.testRunId,
      });
      if (mounted) {
        showThemedSnackBar(
          context,
          'Uygulama raporu gönderildi.',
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
        title: 'İlaçlama Uygulama Raporu',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _field('Hedef zararlı', _targetPest),
          _field('Uygulama alanı', _applicationArea),
          _field('Ürün / madde bilgisi', _productDetails, maxLines: 2),
          _field('Uygulama yöntemi', _applicationMethod, maxLines: 2),
          _field('Yeniden giriş talimatı', _reentryInstructions),
          _field('Güvenlik önlemleri', _safetyPrecautions, maxLines: 2),
          _field(
            'Sakinler/evcil hayvan/bitki uyarıları (varsa)',
            _occupantsWarnings,
            maxLines: 2,
          ),
          _field('Havalandırma talimatı (varsa)', _ventilationInstructions),
          _field('Takip önerisi (varsa)', _followUp, maxLines: 2),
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
