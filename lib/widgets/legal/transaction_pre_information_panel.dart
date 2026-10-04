import 'package:flutter/material.dart';

import '../../config/legal_company_config.dart';
import '../../core/errors/safe_user_error.dart';
import '../../core/legal/release/legal_release_acceptance_service.dart';
import '../../core/legal/release/legal_release_document.dart';
import '../../core/legal/release/legal_release_registry.dart';
import '../../core/theme/app_theme.dart';

/// İşlem özelinde ön bilgilendirme özeti — ödeme öncesi zorunlu onay.
class TransactionPreInformationPanel extends StatefulWidget {
  const TransactionPreInformationPanel({
    super.key,
    required this.userId,
    required this.role,
    required this.serviceTypeLabel,
    required this.totalAmount,
    required this.taxAmount,
    required this.platformFee,
    required this.discoveryFee,
    required this.paymentMethodLabel,
    required this.performanceEstimate,
    required this.providerLabel,
    required this.isDiscoveryPayment,
    required this.jobId,
    required this.offerId,
    required this.onConfirmed,
    this.isTestData = false,
    this.testRunId,
  });

  final String userId;
  final String role;
  final String serviceTypeLabel;
  final double totalAmount;
  final double taxAmount;
  final double platformFee;
  final double discoveryFee;
  final String paymentMethodLabel;
  final String performanceEstimate;
  final String providerLabel;
  final bool isDiscoveryPayment;
  final String jobId;
  final String offerId;
  final VoidCallback onConfirmed;
  final bool isTestData;
  final String? testRunId;

  @override
  State<TransactionPreInformationPanel> createState() =>
      _TransactionPreInformationPanelState();
}

class _TransactionPreInformationPanelState
    extends State<TransactionPreInformationPanel> {
  var _confirmed = false;
  var _recording = false;

  String get _confirmButtonLabel =>
      widget.isDiscoveryPayment ? 'Ücretli Keşfi Onayla' : 'Ödemeyi Onayla';

  Future<void> _recordAndConfirm() async {
    if (!_confirmed || _recording) return;
    setState(() => _recording = true);
    try {
      final preInfo = LegalReleaseRegistry.byDocumentType(
        LegalReleaseDocumentType.preInformationCancellation,
      );
      if (preInfo != null) {
        await LegalReleaseAcceptanceService().recordAcceptance(
          userId: widget.userId,
          role: widget.role,
          document: preInfo,
          accepted: true,
          jobId: widget.jobId,
          transactionId: widget.offerId,
          isTestData: widget.isTestData,
          testRunId: widget.testRunId,
        );
      }
      widget.onConfirmed();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              SafeUserError.messageFor(
                e,
                fallback: SafeUserError.generalActionFailure,
              ),
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _recording = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Ön Bilgilendirme Özeti',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 12),
          _row('Hizmet', widget.serviceTypeLabel),
          _row('Usta / taraf', widget.providerLabel),
          _row('Şirket', LegalCompanyConfig.legalEntityTitle),
          _row('Toplam', '₺${widget.totalAmount.toStringAsFixed(2)}'),
          _row('Vergiler', '₺${widget.taxAmount.toStringAsFixed(2)}'),
          _row('Platform ücreti', '₺${widget.platformFee.toStringAsFixed(2)}'),
          if (widget.discoveryFee > 0)
            _row('Keşif ücreti', '₺${widget.discoveryFee.toStringAsFixed(2)}'),
          _row('Ödeme yöntemi', widget.paymentMethodLabel),
          _row('Tahmini ifa', widget.performanceEstimate),
          _row('Destek', LegalCompanyConfig.supportPhoneDisplay),
          _row('E-posta', LegalCompanyConfig.legalEmail),
          const SizedBox(height: 8),
          Text(
            'Aşağıdaki düğmeye basarak ödeme yükümlülüğü doğurursunuz. '
            'İptal/cayma koşulları Hukuki Metinler bölümünde yer alır.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              fontSize: 12,
              height: 1.35,
            ),
          ),
          CheckboxListTile(
            value: _confirmed,
            onChanged: (v) => setState(() => _confirmed = v == true),
            activeColor: AppTheme.accentMustard,
            title: Text(
              'Ön bilgilendirme özetini okudum ve onaylıyorum.',
              style: TextStyle(color: AppTheme.textCream, fontSize: 13),
            ),
            contentPadding: EdgeInsets.zero,
          ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: (!_confirmed || _recording) ? null : _recordAndConfirm,
            child: _recording
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(_confirmButtonLabel),
          ),
        ],
      ),
    );
  }

  Widget _row(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 12,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: TextStyle(color: AppTheme.textCream, fontSize: 12),
            ),
          ),
        ],
      ),
    );
  }
}
