import 'package:flutter/material.dart';

import '../../core/marketplace/customer_cancellation_policy.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../core/marketplace/job_action_policy.dart';
import '../../core/marketplace/job_cancellation.dart';
import '../../core/marketplace/job_status_mapper.dart';

/// Canonical customer cancellation reason codes.
class CustomerCancellationReason {
  const CustomerCancellationReason({required this.code, required this.label});

  final String code;
  final String label;

  static const options = [
    CustomerCancellationReason(
      code: 'plan_changed',
      label: 'Planım değişti',
    ),
    CustomerCancellationReason(
      code: 'created_by_mistake',
      label: 'Yanlış talep oluşturdum',
    ),
    CustomerCancellationReason(
      code: 'no_suitable_offer',
      label: 'Uygun teklif bulamadım',
    ),
    CustomerCancellationReason(
      code: 'found_alternative',
      label: 'Başka bir çözüm buldum',
    ),
    CustomerCancellationReason(code: 'other', label: 'Diğer'),
  ];
}

/// Confirmation sheet for customer job cancellation.
class CustomerJobCancelSheet extends StatefulWidget {
  const CustomerJobCancelSheet({
    super.key,
    required this.job,
    required this.isReviewRequest,
  });

  final JobCard job;
  final bool isReviewRequest;

  static Future<CustomerJobCancelResult?> show(
    BuildContext context, {
    required JobCard job,
    required bool isReviewRequest,
  }) {
    return showModalBottomSheet<CustomerJobCancelResult>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (_) =>
          CustomerJobCancelSheet(job: job, isReviewRequest: isReviewRequest),
    );
  }

  @override
  State<CustomerJobCancelSheet> createState() => _CustomerJobCancelSheetState();
}

class CustomerJobCancelResult {
  const CustomerJobCancelResult({
    required this.reasonCode,
    required this.reasonText,
  });

  final String reasonCode;
  final String reasonText;
}

class _CustomerJobCancelSheetState extends State<CustomerJobCancelSheet> {
  String? _selectedCode;
  final _otherController = TextEditingController();

  @override
  void dispose() {
    _otherController.dispose();
    super.dispose();
  }

  String get _statusLabel => JobStatusMapper.turkishLabelForJob(widget.job);

  String get _policyNote {
    if (widget.isReviewRequest) {
      return 'Bu aşamada iptal için inceleme gerekir. Ödeme/iade durumu '
          'destek ekibi tarafından değerlendirilir.';
    }
    return 'Bu işlem hemen iptal edilir; usta teklifleri kapatılır.';
  }

  bool get _canConfirm {
    if (_selectedCode == null) return false;
    if (_selectedCode == 'other') {
      return _otherController.text.trim().length >= 5;
    }
    return true;
  }

  void _confirm() {
    if (!_canConfirm || _selectedCode == null) return;
    final label = CustomerCancellationReason.options
        .firstWhere((r) => r.code == _selectedCode)
        .label;
    final text = _selectedCode == 'other'
        ? _otherController.text.trim()
        : label;
    Navigator.pop(
      context,
      CustomerJobCancelResult(reasonCode: _selectedCode!, reasonText: text),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 16,
        bottom: MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            widget.isReviewRequest
                ? JobActionPolicy.requestCancelDialogTitle
                : CustomerCancellationPolicy.confirmDialogTitle,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontSize: 18,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            widget.job.title,
            style: TextStyle(
              color: AppTheme.accentMustard.withValues(alpha: 0.95),
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Durum: $_statusLabel',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            widget.isReviewRequest ? _policyNote : CustomerCancellationPolicy.confirmDialogImpact,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 16),
          const Text(
            'İptal nedeni',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 8),
          ...CustomerCancellationReason.options.map((reason) {
            final selected = _selectedCode == reason.code;
            return RadioListTile<String>(
              value: reason.code,
              groupValue: _selectedCode,
              onChanged: (v) => setState(() => _selectedCode = v),
              title: Text(
                reason.label,
                style: const TextStyle(color: AppTheme.textCream, fontSize: 14),
              ),
              activeColor: AppTheme.accentMustard,
              selected: selected,
              dense: true,
              contentPadding: EdgeInsets.zero,
            );
          }),
          if (_selectedCode == 'other') ...[
            TextField(
              controller: _otherController,
              maxLines: 3,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                hintText: 'Kısaca açıklayın (en az 5 karakter)',
                filled: true,
                fillColor: AppTheme.backgroundOlive,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
              onChanged: (_) => setState(() {}),
            ),
          ],
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context),
                  child: Text(JobActionPolicy.cancelDialogDismiss),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton(
                  onPressed: _canConfirm ? _confirm : null,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                  ),
                  child: Text(
                    widget.isReviewRequest
                        ? 'İptal Talebi Gönder'
                        : CustomerCancellationPolicy.confirmDialogConfirm,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Maps cancellation failures to user-safe Turkish messages.
String customerCancelErrorMessage(Object error) {
  final raw = error.toString().replaceFirst('Exception: ', '').trim();
  if (raw.contains('permission-denied') ||
      raw.contains('Missing or insufficient permissions')) {
    return 'İptal işlemi şu an tamamlanamadı. Lütfen birkaç dakika sonra tekrar deneyin.';
  }
  if (raw.contains(JobCancellation.customerBlockedMessage) ||
      raw.contains('iptal edilemez')) {
    return JobCancellation.customerBlockedMessage;
  }
  if (raw.contains('İş bulunamadı')) {
    return 'İş kaydı bulunamadı. Sayfayı yenileyip tekrar deneyin.';
  }
  if (raw.contains('yetkiniz yok')) {
    return 'Bu işlem için yetkiniz bulunmuyor.';
  }
  if (raw.startsWith('İptal')) return raw;
  return 'İptal işlemi tamamlanamadı. Lütfen tekrar deneyin.';
}
