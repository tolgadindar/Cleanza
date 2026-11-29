import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../models/staff_model.dart';
import '../../../services/admin_operations_service.dart';

/// Account-level actions for a usta on the CRM "Usta 360" page: suspend /
/// reactivate, close the account (history kept) and - super_admin only -
/// permanently delete an account that has no history at all. Every action asks
/// for a reason and is enforced and audited server-side
/// (setProviderAccountStatus, closeProviderAccount).
class CrmProviderAccountActions extends StatefulWidget {
  const CrmProviderAccountActions({
    super.key,
    required this.staff,
    required this.providerId,
    required this.approvalStatus,
    required this.suspensionStatus,
    required this.onChanged,
    required this.onDeleted,
  });

  final StaffModel staff;
  final String providerId;
  final String? approvalStatus;
  final String? suspensionStatus;
  final VoidCallback onChanged;

  /// Called after a permanent delete succeeded (the screen should be left).
  final VoidCallback onDeleted;

  @override
  State<CrmProviderAccountActions> createState() =>
      _CrmProviderAccountActionsState();
}

class _CrmProviderAccountActionsState extends State<CrmProviderAccountActions> {
  bool _busy = false;

  bool get _canClose =>
      widget.staff.isAdminRole ||
      widget.staff.hasPermission('providers.suspend');

  bool get _canDelete =>
      widget.staff.isProtectedSuperAdmin ||
      widget.staff.effectiveRole.trim().toLowerCase() == 'super_admin';

  bool get _isSuspended => widget.suspensionStatus == 'suspended';

  Future<String?> _askReason({
    required String title,
    required String message,
    required String confirmLabel,
    String? typedConfirmation,
  }) {
    final reasonController = TextEditingController();
    final confirmController = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          final reasonOk = reasonController.text.trim().length >= 5;
          final confirmOk =
              typedConfirmation == null ||
              confirmController.text.trim() == typedConfirmation;
          return AlertDialog(
            backgroundColor: AppTheme.surfaceOlive,
            title: Text(title, style: TextStyle(color: AppTheme.textCream)),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  message,
                  style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: reasonController,
                  maxLines: 2,
                  style: TextStyle(color: AppTheme.textCream),
                  decoration: const InputDecoration(
                    labelText: 'Neden (en az 5 karakter)',
                  ),
                  onChanged: (_) => setDialogState(() {}),
                ),
                if (typedConfirmation != null) ...[
                  const SizedBox(height: 12),
                  TextField(
                    controller: confirmController,
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: InputDecoration(
                      labelText: 'Onaylamak için $typedConfirmation yazın',
                    ),
                    onChanged: (_) => setDialogState(() {}),
                  ),
                ],
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Vazgeç'),
              ),
              FilledButton(
                onPressed: reasonOk && confirmOk
                    ? () => Navigator.pop(ctx, reasonController.text.trim())
                    : null,
                child: Text(confirmLabel),
              ),
            ],
          );
        },
      ),
    );
  }

  Future<void> _run(
    String doneMessage,
    Future<void> Function() action, {
    bool accountRemoved = false,
  }) async {
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(doneMessage)));
      // A deleted account can no longer be loaded (server answers 404), so leave
      // the screen instead of reloading it into an error card.
      (accountRemoved ? widget.onDeleted : widget.onChanged)();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.message ?? 'İşlem yapılamadı.')));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem yapılamadı: $e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _suspendOrReactivate() async {
    if (_isSuspended) {
      await _run('Usta yeniden aktifleştirildi.', () {
        return AdminOperationsService().setProviderAccountStatus(
          providerId: widget.providerId,
          status: 'approved',
        );
      });
      return;
    }
    final reason = await _askReason(
      title: 'Ustayı askıya al',
      message:
          'Usta teklif veremez ve iş alamaz. Geçmiş kayıtlar korunur, istediğinde '
          'yeniden aktifleştirebilirsin.',
      confirmLabel: 'Askıya al',
    );
    if (reason == null) return;
    await _run('Usta askıya alındı.', () {
      return AdminOperationsService().setProviderAccountStatus(
        providerId: widget.providerId,
        status: 'suspended',
        reason: reason,
      );
    });
  }

  Future<void> _closeAccount({required bool permanent}) async {
    final reason = await _askReason(
      title: permanent ? 'Hesabı kalıcı sil' : 'Hesabı kapat',
      message: permanent
          ? 'Hesap ve ödeme profili geri alınamaz şekilde silinir. Yalnızca hiç '
                'işi, teklifi veya ödemesi olmayan hesaplar silinebilir.'
          : 'Usta bir daha giriş yapamaz ve iş alamaz. İş, teklif ve ödeme '
                'geçmişi muhasebe için saklanır. Devam eden işi varsa kapatılamaz.',
      confirmLabel: permanent ? 'Kalıcı sil' : 'Hesabı kapat',
      typedConfirmation: permanent ? 'SİL' : null,
    );
    if (reason == null) return;
    await _run(permanent ? 'Hesap silindi.' : 'Hesap kapatıldı.', () async {
      await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('closeProviderAccount').call({
        'providerId': widget.providerId,
        'reason': reason,
        'mode': permanent ? 'delete' : 'close',
      });
    }, accountRemoved: permanent);
  }

  @override
  Widget build(BuildContext context) {
    if (!_canClose) return const SizedBox.shrink();
    final closed = widget.approvalStatus == 'closed';
    return Container(
      margin: const EdgeInsets.only(top: 20),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.redAccent.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Hesap işlemleri',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            closed
                ? 'Bu hesap kapatılmış.'
                : 'Her işlem neden ister ve denetim kaydına yazılır.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if (!closed) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton(
                  onPressed: _busy ? null : _suspendOrReactivate,
                  child: Text(
                    _isSuspended ? 'Yeniden aktifleştir' : 'Askıya al',
                  ),
                ),
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () => _closeAccount(permanent: false),
                  child: const Text('Hesabı kapat'),
                ),
                if (_canDelete)
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () => _closeAccount(permanent: true),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.redAccent,
                      side: const BorderSide(color: Colors.redAccent),
                    ),
                    child: const Text('Kalıcı sil'),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
