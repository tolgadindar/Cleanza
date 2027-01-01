import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';

/// CRM "Ödemeler": customer payment records newest first, so staff can see what
/// was collected, what is still waiting on the customer, and re-verify a
/// payment with iyzico when the callback never arrived. The list comes from the
/// `listStaffPayments` callable: `payments/{id}` is not readable from the
/// client by design (it holds the marketplace split).
class CrmPaymentsScreen extends StatefulWidget {
  const CrmPaymentsScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmPaymentsScreen> createState() => _CrmPaymentsScreenState();
}

class _CrmPaymentsScreenState extends State<CrmPaymentsScreen> {
  bool _showTest = false;
  String? _busyPayment;
  late Future<List<Map<String, dynamic>>> _future = _load();

  FirebaseFunctions get _functions =>
      FirebaseFunctions.instanceFor(region: 'us-central1');

  Future<List<Map<String, dynamic>>> _load() async {
    final result = await _functions.httpsCallable('listStaffPayments').call({
      'testData': _showTest,
    });
    final rows = (result.data as Map)['payments'] as List? ?? const [];
    return [for (final r in rows) Map<String, dynamic>.from(r as Map)];
  }

  void _reload() => setState(() => _future = _load());

  static (String, Color) _stateLabel(String state) => switch (state) {
    'paid_held' => ('Alındı • havuzda', Colors.greenAccent),
    'provider_release_approved' => (
      'Usta hakedişi onaylandı',
      Colors.greenAccent,
    ),
    'released' || 'provider_paid' => ('Usta ödendi', Colors.greenAccent),
    'awaiting_customer_payment' => ('Müşteri ödemesi bekleniyor', Colors.amber),
    'verification_pending' => ('Doğrulanıyor', Colors.amber),
    'initialization_pending' => ('Başlatılıyor', Colors.amber),
    'fraud_review' => ('Güvenlik incelemesi', Colors.orangeAccent),
    'failed' => ('Başarısız', Colors.redAccent),
    'refunded' || 'cancelled' => ('İade edildi', Colors.blueGrey),
    _ => (state.isEmpty ? 'Bilinmiyor' : state, AppTheme.secondaryGrey),
  };

  static bool _isSettled(String state) =>
      state == 'paid_held' ||
      state == 'provider_release_approved' ||
      state == 'released' ||
      state == 'provider_paid' ||
      state == 'refunded' ||
      state == 'cancelled';

  static String _money(dynamic minor) {
    final value = (minor is num ? minor.toDouble() : 0) / 100;
    return '${value.toStringAsFixed(2)} ₺';
  }

  static String _when(dynamic ms) {
    if (ms is! num) return '—';
    final d = DateTime.fromMillisecondsSinceEpoch(ms.toInt());
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(d.day)}.${two(d.month)}.${d.year} ${two(d.hour)}:${two(d.minute)}';
  }

  /// Manual payout release for a job stuck at `paid_held` — normally
  /// automatic right after job completion (2026-10-07 owner decision), but a
  /// job that completed BEFORE that wiring went live has nothing to retrigger
  /// it. Same gates as the automatic path (finance profile approval, no open
  /// correction/dispute) — never a shortcut.
  Future<void> _release(String jobId) async {
    setState(() => _busyPayment = jobId);
    try {
      final result = await _functions
          .httpsCallable('adminReleaseJobPayout')
          .call({'jobId': jobId});
      final data = Map<String, dynamic>.from(result.data as Map);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            data['ok'] == true
                ? 'Para ustaya gönderildi.'
                : 'Serbest bırakma tamamlanamadı.',
          ),
        ),
      );
      _reload();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'Serbest bırakma yapılamadı.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Serbest bırakma yapılamadı: $e')));
    } finally {
      if (mounted) setState(() => _busyPayment = null);
    }
  }

  /// Cancels a paid service job and gives the customer everything back.
  Future<void> _refund(String jobId, String amount) async {
    final reason = await showDialog<String>(
      context: context,
      builder: (_) => _RefundDialog(amount: amount),
    );
    if (reason == null || !mounted) return;
    setState(() => _busyPayment = jobId);
    String message;
    try {
      await _functions.httpsCallable('adminRefundJobPayment').call({
        'jobId': jobId,
        'reason': reason,
      });
      message = 'İş iptal edildi, ödemenin tamamı müşteriye iade edildi.';
    } on FirebaseFunctionsException catch (e) {
      message = e.message ?? 'İade yapılamadı.';
    } catch (e) {
      message = 'İade yapılamadı: $e';
    }
    if (!mounted) return;
    _busyPayment = null;
    _reload();
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _reconcile(String paymentId) async {
    setState(() => _busyPayment = paymentId);
    try {
      final result = await _functions
          .httpsCallable('reconcileIyzicoPayment')
          .call({'paymentId': paymentId});
      final data = Map<String, dynamic>.from(result.data as Map);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            data['ok'] == true
                ? 'iyzico ödemeyi doğruladı, iş güncellendi.'
                : 'iyzico ödemeyi onaylamadı (${data['reason'] ?? data['state'] ?? 'bilinmiyor'}).',
          ),
        ),
      );
      _reload();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'Doğrulama yapılamadı.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Doğrulama yapılamadı: $e')));
    } finally {
      if (mounted) setState(() => _busyPayment = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewPayments(widget.staff)) {
      return const Center(child: Text('Ödemeleri görme yetkiniz yok.'));
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: Row(
            children: [
              FilterChip(
                label: const Text('Test verileri'),
                selected: _showTest,
                onSelected: (v) {
                  _showTest = v;
                  _reload();
                },
              ),
              const Spacer(),
              IconButton(
                tooltip: 'Yenile',
                onPressed: _reload,
                icon: Icon(Icons.refresh, color: AppTheme.accentMustard),
              ),
            ],
          ),
        ),
        Expanded(
          child: FutureBuilder<List<Map<String, dynamic>>>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState != ConnectionState.done) {
                return Center(
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                );
              }
              if (snapshot.hasError) {
                final error = snapshot.error;
                return Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(
                      'Ödemeler yüklenemedi: '
                      '${error is FirebaseFunctionsException ? (error.message ?? error.code) : error}',
                    ),
                  ),
                );
              }
              final rows = snapshot.data ?? const [];
              if (rows.isEmpty) {
                return Center(
                  child: Text(
                    _showTest
                        ? 'Test ödemesi yok.'
                        : 'Henüz gerçek ödeme kaydı yok.',
                    style: TextStyle(color: AppTheme.secondaryGrey),
                  ),
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.all(16),
                itemCount: rows.length,
                separatorBuilder: (_, _) => const SizedBox(height: 10),
                itemBuilder: (context, i) => _paymentCard(rows[i]),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _paymentCard(Map<String, dynamic> p) {
    final paymentId = p['paymentId']?.toString() ?? '';
    final jobId = p['jobId']?.toString() ?? '';
    final state = p['state']?.toString() ?? '';
    final (label, color) = _stateLabel(state);
    final title = p['jobTitle']?.toString() ?? '';
    final jobStatus = p['jobStatus']?.toString() ?? '';
    final busy = _busyPayment == paymentId || _busyPayment == jobId;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.5)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  _money(p['grossMinor']),
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.18),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  label,
                  style: TextStyle(
                    color: color,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            [
              if (title.isNotEmpty) title,
              'İş: ${p['jobId']}',
              if (jobStatus.isNotEmpty) 'İş durumu: $jobStatus',
            ].join(' • '),
            style: TextStyle(color: AppTheme.textCream, fontSize: 13),
          ),
          const SizedBox(height: 4),
          Text(
            'Usta payı ${_money(p['providerAmountMinor'])} • '
            'Cleanza komisyonu ${_money(p['platformCommissionMinor'])}',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          Text(
            'Oluşturma ${_when(p['createdAtMs'])} • Güncelleme ${_when(p['updatedAtMs'])}'
            '${p['verifiedAtMs'] != null ? ' • Doğrulama ${_when(p['verifiedAtMs'])}' : ''}',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if (!_isSettled(state) && state != 'failed') ...[
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerRight,
              child: OutlinedButton.icon(
                onPressed: busy ? null : () => _reconcile(paymentId),
                icon: busy
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.sync, size: 16),
                label: const Text("iyzico'dan yeniden doğrula"),
              ),
            ),
          ],
          if (state == 'paid_held' && jobId.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              alignment: WrapAlignment.end,
              spacing: 8,
              runSpacing: 8,
              children: [
                if (CrmPermissionGuard.canRefundApprove(widget.staff))
                  OutlinedButton.icon(
                    onPressed: busy
                        ? null
                        : () => _refund(jobId, _money(p['grossMinor'])),
                    icon: const Icon(Icons.undo, size: 16),
                    label: const Text('İptal et ve parayı iade et'),
                  ),
                FilledButton.icon(
                  onPressed: busy ? null : () => _release(jobId),
                  icon: busy
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.send, size: 16),
                  label: const Text('Ustaya parayı gönder'),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _RefundDialog extends StatefulWidget {
  const _RefundDialog({required this.amount});

  final String amount;

  @override
  State<_RefundDialog> createState() => _RefundDialogState();
}

class _RefundDialogState extends State<_RefundDialog> {
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reason = _reason.text.trim();
    return AlertDialog(
      title: const Text('İşi iptal et ve parayı iade et'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'İş iptal edilir ve ${widget.amount} müşterinin kartına geri '
            'gönderilir. Bu işlem geri alınamaz.',
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _reason,
            maxLength: 500,
            maxLines: 3,
            minLines: 1,
            decoration: const InputDecoration(labelText: 'İade nedeni'),
            onChanged: (_) => setState(() {}),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Vazgeç'),
        ),
        FilledButton(
          onPressed: reason.isEmpty
              ? null
              : () => Navigator.pop(context, reason),
          child: const Text('İptal et ve iade et'),
        ),
      ],
    );
  }
}
