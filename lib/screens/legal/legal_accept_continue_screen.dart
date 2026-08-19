import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';

import '../../core/legal/legal_document_types.dart';
import '../../core/legal/legal_prepared_document.dart';
import '../../core/legal/legal_template_catalog.dart';
import '../../core/theme/app_theme.dart';
import 'legal_document_viewer_screen.dart';

/// Simple reusable checklist: missing docs only, checkbox + İncele, then continue.
class LegalAcceptContinueScreen extends StatefulWidget {
  const LegalAcceptContinueScreen({
    super.key,
    required this.documents,
    this.isTestData = false,
    this.primaryButtonLabel = 'Sözleşmeleri Kabul Et',
    this.onAccepted,
  });

  final List<LegalPreparedDocument> documents;
  final bool isTestData;
  final String primaryButtonLabel;
  final Future<void> Function()? onAccepted;

  @override
  State<LegalAcceptContinueScreen> createState() =>
      _LegalAcceptContinueScreenState();
}

class _LegalAcceptContinueScreenState extends State<LegalAcceptContinueScreen> {
  late final Map<String, bool> _checked;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _checked = {
      for (final doc in widget.documents)
        doc.documentInstanceId: doc.alreadyAccepted,
    };
  }

  bool get _allChecked =>
      widget.documents.every((d) => _checked[d.documentInstanceId] == true);

  /// Whether any document shown here still lacks real, lawyer-approved
  /// content (see LegalTemplateCatalog's [LegalReviewStatus]). This is a
  /// property of the document text itself, independent of whether the
  /// current actor/session is a sandbox test account — a test account
  /// accepting an already-approvedForProduction document must not see a
  /// "draft, not for real use" warning.
  bool get _hasUnapprovedDocument => widget.documents.any((doc) {
    final status = LegalTemplateCatalog.byDocumentType(
      doc.documentType,
    )?.legalReviewStatus;
    return status != LegalReviewStatus.approvedForProduction;
  });

  Future<void> _openDocument(LegalPreparedDocument doc) async {
    final status = LegalTemplateCatalog.byDocumentType(
      doc.documentType,
    )?.legalReviewStatus;
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => LegalDocumentViewerScreen(
          title: doc.title,
          fullText: doc.fullText,
          isTestData: widget.isTestData,
          isDocumentApproved: status == LegalReviewStatus.approvedForProduction,
        ),
      ),
    );
  }

  Future<void> _confirm() async {
    if (!_allChecked || _busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('acceptLegalDocument');
      for (final doc in widget.documents) {
        if (doc.alreadyAccepted) continue;
        await callable.call(<String, dynamic>{
          'documentInstanceId': doc.documentInstanceId,
          'documentHash': doc.documentHash,
          'action': 'accept',
        });
      }
      if (widget.onAccepted != null) {
        await widget.onAccepted!();
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      debugPrint('LEGAL_CHECKLIST_ACCEPT_DIAG $e');
      if (!mounted) return;
      setState(() {
        _error =
            'Gerekli sözleşme şu anda onaylanamadı. '
            'İşlem bilgileriniz korundu. Lütfen tekrar deneyin.';
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Sözleşme onayı'),
      body: Column(
        children: [
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
              children: [
                if (widget.isTestData && _hasUnapprovedDocument) ...[
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: Colors.orange.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      'TEST TASLAĞI\n'
                      'HUKUKÇU ONAYI BEKLENİYOR\n'
                      'GERÇEK İŞLEMLERDE KULLANILAMAZ',
                      style: TextStyle(
                        color: Colors.orange.shade100,
                        fontWeight: FontWeight.w800,
                        fontSize: 12,
                        height: 1.35,
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                ],
                if (_hasUnapprovedDocument) ...[
                  Text(
                    LegalTemplateCatalog.attorneyReviewBanner,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
                const Text(
                  'Devam etmek için eksik belgeleri inceleyip kabul edin.',
                  style: TextStyle(color: AppTheme.textCream, height: 1.35),
                ),
                const SizedBox(height: 16),
                ...widget.documents.map(_buildDocRow),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(
                    _error!,
                    style: const TextStyle(
                      color: Colors.redAccent,
                      height: 1.3,
                    ),
                  ),
                ],
              ],
            ),
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
              child: SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: _allChecked && !_busy ? _confirm : null,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                    disabledBackgroundColor: AppTheme.accentMustard.withValues(
                      alpha: 0.35,
                    ),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  child: _busy
                      ? const SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Text(
                          widget.primaryButtonLabel,
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDocRow(LegalPreparedDocument doc) {
    final checked = _checked[doc.documentInstanceId] == true;
    return Material(
      color: AppTheme.surfaceOlive,
      borderRadius: BorderRadius.circular(10),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(4, 8, 8, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            CheckboxListTile(
              value: checked,
              onChanged: _busy
                  ? null
                  : (v) => setState(
                      () => _checked[doc.documentInstanceId] = v ?? false,
                    ),
              title: const Text(
                'Okudum ve kabul ediyorum',
                style: TextStyle(color: AppTheme.textCream, fontSize: 14),
              ),
              controlAffinity: ListTileControlAffinity.leading,
              activeColor: AppTheme.accentMustard,
              contentPadding: EdgeInsets.zero,
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 8, 4),
              child: Text(
                doc.title,
                style: const TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                ),
              ),
            ),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: _busy ? null : () => _openDocument(doc),
                child: const Text('İncele'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
