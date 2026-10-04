import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../../models/staff_model.dart';
import '../../services/admin_operations_service.dart';
import '../../services/corporate_invoice_pdf_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmJobDetailAdminPanel extends ConsumerStatefulWidget {
  const CrmJobDetailAdminPanel({
    super.key,
    required this.job,
    required this.staff,
    required this.onChanged,
  });

  final JobCard job;
  final StaffModel staff;
  final VoidCallback onChanged;

  @override
  ConsumerState<CrmJobDetailAdminPanel> createState() => _CrmJobDetailAdminPanelState();
}

class _CrmJobDetailAdminPanelState extends ConsumerState<CrmJobDetailAdminPanel> {
  final _noteController = TextEditingController();
  final _accountingNoteController = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _noteController.dispose();
    _accountingNoteController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canManageJobs(widget.staff)) {
      return const CrmEmptyState(
        message: 'Bu işlem için yetkiniz yok.',
        icon: Icons.lock_outline,
      );
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'Her müdahale gerekçe ve onay gerektirir; denetim kaydına yazılır.',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _noteController,
          maxLines: 2,
          style: TextStyle(color: AppTheme.textCream),
          decoration: InputDecoration(
            labelText: 'Admin notu',
            labelStyle: TextStyle(color: AppTheme.secondaryGrey),
            filled: true,
            fillColor: AppTheme.surfaceOlive,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
          ),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _accountingNoteController,
          maxLines: 2,
          style: TextStyle(color: AppTheme.textCream),
          decoration: InputDecoration(
            labelText: 'Muhasebe notu',
            labelStyle: TextStyle(color: AppTheme.secondaryGrey),
            filled: true,
            fillColor: AppTheme.surfaceOlive,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
          ),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            _btn('Usta kilidini kaldır', () => _releaseLock()),
            _btn('İşi sorunluya al', () => _setStatus(JobStatusValue.disputed)),
            _btn('İşi iptal et', () => _setStatus(JobStatusValue.cancelled)),
            _btn('Hakedişi hazır işaretle', () => _setPayout('payout_ready')),
            _btn('Hakedişi ödendi işaretle', () => _setPayout('payout_paid')),
            _btn('Hakedişi bloke et', () => _setPayout('payout_blocked')),
          ],
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: _busy ? null : _downloadInvoiceRecord,
          icon: const Icon(Icons.receipt_long_outlined),
          label: const Text('Dahili Kayıt (PDF) Oluştur'),
          style: OutlinedButton.styleFrom(foregroundColor: AppTheme.accentMustard),
        ),
        Text(
          'Bu resmi bir e-Fatura değildir — yalnızca Cleanza içi kayıt/dekonttur. '
          'Sadece ödemesi tahsil edilmiş işler için çalışır.',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
        ),
        if (_forceClosureEligible() &&
            CrmPermissionGuard.canForceCloseJobs(widget.staff)) ...[
          const SizedBox(height: 20),
          Divider(color: AppTheme.secondaryGrey),
          const SizedBox(height: 8),
          Text(
            'Zorunlu kapanış (OTP baypas)',
            style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            'Müşteri OTP vermeyi reddediyor/erişilemez durumdaysa kullanın. '
            'Kanıt tamamlanmamışsa veya açık güvenlik olayı varsa reddedilir. '
            'Açık düzeltme talepleri otomatik kapatılır.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _busy ? null : _forceCompleteJob,
            style: OutlinedButton.styleFrom(foregroundColor: Colors.orangeAccent),
            child: const Text('Zorunlu Kapat (Admin)', style: TextStyle(fontSize: 11)),
          ),
        ],
        if (_busy)
          Padding(
            padding: EdgeInsets.only(top: 16),
            child: Center(child: CircularProgressIndicator(color: AppTheme.accentMustard)),
          ),
      ],
    );
  }

  bool _forceClosureEligible() {
    const eligible = {
      JobStatusValue.workCompleted,
      'work_completed_waiting_otp',
      'correction_required',
      'correction_resubmitted',
      JobStatusValue.otpPending,
    };
    return eligible.contains(widget.job.firestoreStatus);
  }

  Future<void> _forceCompleteJob() async {
    final reason = await _confirm(
      'Zorunlu Kapat (Admin) — OTP baypas edilecek',
    );
    if (reason == null) return;
    if (reason.length < 10) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gerekçe en az 10 karakter olmalı.')),
        );
      }
      return;
    }
    setState(() => _busy = true);
    try {
      final result = await ref.read(crmAdminServiceProvider).adminForceCompleteJob(
            jobId: widget.job.id,
            reason: reason,
          );
      widget.onChanged();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'İş zorunlu kapatıldı (kapanan düzeltme: ${result['correctionsClosed'] ?? 0}).',
            ),
          ),
        );
      }
    } on FirebaseFunctionsException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_forceCloseErrorMessage(e))),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('İşlem tamamlanamadı.')),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _forceCloseErrorMessage(FirebaseFunctionsException e) {
    final code = (e.details is Map) ? (e.details as Map)['code'] as String? : null;
    return switch (code) {
      'EVIDENCE_INCOMPLETE' => 'Kanıt tamamlanmadan zorunlu kapanış yapılamaz.',
      'BLOCKING_INCIDENT' => 'Açık güvenlik olayı varken zorunlu kapanış yapılamaz.',
      'DUPLICATE_FINAL_DELIVERY' => 'Bu iş için teslim kaydı zaten oluşturuldu.',
      _ => e.message ?? 'İşlem reddedildi.',
    };
  }

  Widget _btn(String label, Future<void> Function() action) {
    return OutlinedButton(
      onPressed: _busy
          ? null
          : () async {
              final reason = await _confirm(label);
              if (reason == null) return;
              _noteController.text = reason;
              setState(() => _busy = true);
              try {
                await action();
                widget.onChanged();
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('$label tamamlandı')),
                  );
                }
              } catch (_) {
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('İşlem tamamlanamadı.')),
                  );
                }
              } finally {
                if (mounted) setState(() => _busy = false);
              }
            },
      style: OutlinedButton.styleFrom(foregroundColor: AppTheme.accentMustard),
      child: Text(label, style: const TextStyle(fontSize: 11)),
    );
  }

  Future<String?> _confirm(String action) async {
    final ctrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(action, style: TextStyle(color: AppTheme.textCream)),
        content: TextField(
          controller: ctrl,
          maxLines: 3,
          style: TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(
            labelText: 'Gerekçe / not (zorunlu)',
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Onayla')),
        ],
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return null;
    return ctrl.text.trim();
  }

  Future<void> _releaseLock() async {
    final pid = widget.job.acceptedProviderId ?? widget.job.providerId;
    if (pid == null) return;
    await ref.read(firestoreServiceProvider).releaseProviderJobLock(pid);
    await ref.read(crmAdminServiceProvider).adminUpdateJob(
          actor: widget.staff,
          jobId: widget.job.id,
          patch: {
            if (_noteController.text.isNotEmpty) 'adminNote': _noteController.text.trim(),
          },
          reason: _noteController.text.trim(),
          before: {'providerId': pid},
        );
  }

  Future<void> _setStatus(String status) async {
    final patch = <String, dynamic>{
      'status': status,
      if (_noteController.text.isNotEmpty) 'adminNote': _noteController.text.trim(),
      if (status == JobStatusValue.cancelled) ...{
        'offerStatus': 'closed',
        'cancelledBy': widget.staff.uid,
        'cancelledAt': FieldValue.serverTimestamp(),
        'cancelReason': _noteController.text.trim(),
      },
      if (status == JobStatusValue.disputed)
        'disputeReason': _noteController.text.trim(),
    };
    await ref.read(crmAdminServiceProvider).adminUpdateJob(
          actor: widget.staff,
          jobId: widget.job.id,
          patch: patch,
          reason: _noteController.text.trim(),
          before: {'status': widget.job.firestoreStatus},
        );
  }

  Future<void> _setPayout(String payoutStatus) async {
    await ref.read(crmAdminServiceProvider).updatePayoutStatus(
          actor: widget.staff,
          jobId: widget.job.id,
          payoutStatus: payoutStatus,
          reason: _noteController.text.trim(),
          accountingNote: _accountingNoteController.text.trim(),
          before: {'payoutStatus': widget.job.payoutStatus},
        );
  }

  /// Read-only PDF pull — deliberately not routed through `_btn`'s
  /// reason/audit flow, since generating a record changes nothing on the
  /// job (see functions/src/marketplace/job_invoice.ts).
  Future<void> _downloadInvoiceRecord() async {
    setState(() => _busy = true);
    try {
      final data = await AdminOperationsService().getJobInvoiceRecord(widget.job.id);
      await CorporateInvoicePdfService.shareInvoice(data);
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'Kayıt oluşturulamadı.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Kayıt oluşturulamadı: $e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
