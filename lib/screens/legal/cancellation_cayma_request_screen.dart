import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../config/legal_company_config.dart';
import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../utils/feedback_utils.dart';

/// İş bazlı iptal / cayma talebi — kayıt, takip ve CRM yönlendirme.
class CancellationCaymaRequestScreen extends ConsumerStatefulWidget {
  const CancellationCaymaRequestScreen({super.key, required this.jobId});

  final String jobId;

  @override
  ConsumerState<CancellationCaymaRequestScreen> createState() =>
      _CancellationCaymaRequestScreenState();
}

class _CancellationCaymaRequestScreenState
    extends ConsumerState<CancellationCaymaRequestScreen> {
  final _reasonController = TextEditingController();
  var _submitting = false;
  String _requestType = 'iptal';

  @override
  void dispose() {
    _reasonController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final user = ref.read(currentUserProvider).valueOrNull;
    if (user == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 10) {
      showThemedSnackBar(
        context,
        'Lütfen en az 10 karakterlik bir açıklama yazın.',
        type: FeedbackType.error,
      );
      return;
    }

    setState(() => _submitting = true);
    try {
      final doc = await FirebaseFirestore.instance
          .collection('cancellationCaymaRequests')
          .add({
            'jobId': widget.jobId,
            'userId': user.uid,
            'requestType': _requestType,
            'reason': reason,
            'status': 'submitted',
            'submittedAt': FieldValue.serverTimestamp(),
            'updatedAt': FieldValue.serverTimestamp(),
            'channel': 'in_app',
            'companyEmail': LegalCompanyConfig.legalEmail,
            'companyPhone': LegalCompanyConfig.supportPhoneNormalized,
          });
      if (mounted) {
        showThemedSnackBar(
          context,
          'Talebiniz alındı. Takip no: ${doc.id.substring(0, 8)}',
          type: FeedbackType.success,
        );
        Navigator.of(context).pop(doc.id);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          SafeUserError.messageFor(e, fallback: SafeUserError.generalRequestFailure),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'İptal / Cayma Talebi'),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'İş no: ${widget.jobId}',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.8)),
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            value: _requestType,
            dropdownColor: AppTheme.surfaceOlive,
            decoration: const InputDecoration(labelText: 'Talep türü'),
            items: const [
              DropdownMenuItem(value: 'iptal', child: Text('İptal')),
              DropdownMenuItem(value: 'cayma', child: Text('Cayma')),
              DropdownMenuItem(value: 'iade', child: Text('İade')),
            ],
            onChanged: _submitting
                ? null
                : (v) => setState(() => _requestType = v!),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _reasonController,
            maxLines: 5,
            decoration: const InputDecoration(
              labelText: 'Açıklama',
              hintText: 'Talebinizi kısaca açıklayın',
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Destek: ${LegalCompanyConfig.legalEmail} · ${LegalCompanyConfig.supportPhoneDisplay}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.65),
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _submitting ? null : _submit,
            child: _submitting
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('Talebi Gönder'),
          ),
        ],
      ),
    );
  }
}
