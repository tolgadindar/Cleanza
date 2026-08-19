import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';

import '../../core/legal/legal_document_types.dart';
import '../../core/legal/legal_template_catalog.dart';
import '../../core/theme/app_theme.dart';

/// Katmanlı sözleşme inceleme: özet → tam metin → ayrı onaylar.
class ContractReviewScreen extends StatefulWidget {
  const ContractReviewScreen({
    super.key,
    required this.documentInstanceId,
    required this.title,
    required this.summary,
    required this.fullText,
    required this.documentHash,
    this.requireEarlyPerformance = false,
    this.isTestData = false,
    this.isDocumentApproved = false,
    this.onAccepted,
    this.onRejected,
  });

  final String documentInstanceId;
  final String title;
  final String summary;
  final String fullText;
  final String documentHash;
  final bool requireEarlyPerformance;
  final bool isTestData;
  // Whether this document's LegalReviewStatus is approvedForProduction —
  // independent of whether the current actor is a sandbox test account. A
  // test account accepting an already-approved document must not see a
  // "draft, not for real use" warning.
  final bool isDocumentApproved;
  final VoidCallback? onAccepted;
  final VoidCallback? onRejected;

  @override
  State<ContractReviewScreen> createState() => _ContractReviewScreenState();
}

class _ContractReviewScreenState extends State<ContractReviewScreen> {
  bool _scopeAccepted = false;
  bool _earlyPerformanceAccepted = false;
  bool _commercialConsent = false;
  bool _showFull = false;
  bool _busy = false;
  String? _error;

  Future<void> _submit({required bool accept}) async {
    if (accept) {
      if (!_scopeAccepted) {
        setState(() => _error = 'İş kapsamını ve bedeli kabul etmelisiniz.');
        return;
      }
      if (widget.requireEarlyPerformance && !_earlyPerformanceAccepted) {
        setState(() => _error = 'Erken ifa talebi ayrı olarak onaylanmalıdır.');
        return;
      }
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('acceptLegalDocument');
      await callable.call(<String, dynamic>{
        'documentInstanceId': widget.documentInstanceId,
        'documentHash': widget.documentHash,
        'action': accept ? 'accept' : 'reject',
      });
      if (!mounted) return;
      if (accept) {
        widget.onAccepted?.call();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Belge kabul edildi. Kopya: Sözleşmelerim ve Belgelerim.',
            ),
          ),
        );
        Navigator.of(context).pop(true);
      } else {
        widget.onRejected?.call();
        Navigator.of(context).pop(false);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error =
            'Gerekli sözleşme şu anda hazırlanamadı. '
            'İşlem bilgileriniz korundu. Lütfen tekrar deneyin.';
      });
      debugPrint('LEGAL_ACCEPT_DIAG $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(title: widget.title),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: Colors.orange.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (!widget.isDocumentApproved) ...[
                  if (widget.isTestData) ...[
                    Text(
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
                    const SizedBox(height: 8),
                  ],
                  Text(
                    LegalTemplateCatalog.attorneyReviewBanner,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.9),
                      fontSize: 12,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            '1. Özet',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            widget.summary,
            style: const TextStyle(color: AppTheme.textCream, height: 1.4),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: () => setState(() => _showFull = !_showFull),
            child: Text(
              _showFull ? 'Özeti Göster' : 'Sözleşmenin Tamamını Gör',
            ),
          ),
          if (_showFull) ...[
            const SizedBox(height: 12),
            const Text(
              '2. Tam metin',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 6),
            SelectableText(
              widget.fullText,
              style: const TextStyle(color: AppTheme.textCream, height: 1.4),
            ),
          ],
          const SizedBox(height: 16),
          const Text(
            '3. Ayrı onaylar',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
            ),
          ),
          CheckboxListTile(
            value: _scopeAccepted,
            onChanged: (v) => setState(() => _scopeAccepted = v ?? false),
            title: const Text(
              'İş kapsamını ve bedeli kabul ediyorum.',
              style: TextStyle(color: AppTheme.textCream, fontSize: 14),
            ),
            controlAffinity: ListTileControlAffinity.leading,
            activeColor: AppTheme.accentMustard,
          ),
          if (widget.requireEarlyPerformance)
            CheckboxListTile(
              value: _earlyPerformanceAccepted,
              onChanged: (v) =>
                  setState(() => _earlyPerformanceAccepted = v ?? false),
              title: const Text(
                'Hizmetin erken başlamasını talep ediyorum.',
                style: TextStyle(color: AppTheme.textCream, fontSize: 14),
              ),
              controlAffinity: ListTileControlAffinity.leading,
              activeColor: AppTheme.accentMustard,
            ),
          CheckboxListTile(
            value: _commercialConsent,
            onChanged: (v) => setState(() => _commercialConsent = v ?? false),
            title: const Text(
              'Ticari ileti izni (isteğe bağlı — işlem için zorunlu değil).',
              style: TextStyle(color: AppTheme.textCream, fontSize: 14),
            ),
            controlAffinity: ListTileControlAffinity.leading,
            activeColor: AppTheme.accentMustard,
          ),
          Text(
            'Hash: ${widget.documentHash.length >= 12 ? widget.documentHash.substring(0, 12).toUpperCase() : widget.documentHash}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.55),
              fontSize: 11,
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: const TextStyle(color: Colors.redAccent)),
          ],
          const SizedBox(height: 16),
          if (_busy)
            const Center(child: CircularProgressIndicator())
          else ...[
            ElevatedButton(
              onPressed: () => _submit(accept: true),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
              ),
              child: const Text('Sözleşmeleri Kabul Et'),
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              onPressed: () => _submit(accept: false),
              child: const Text('Reddet'),
            ),
            TextButton(
              onPressed: () => Navigator.of(context).pop(null),
              child: const Text('Daha Sonra İncele'),
            ),
          ],
          const SizedBox(height: 8),
          Text(
            LegalContractReason.turkish(
              LegalContractReason.transactionAgreementMissing,
            ),
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.45),
              fontSize: 11,
            ),
          ),
        ],
      ),
    );
  }
}
