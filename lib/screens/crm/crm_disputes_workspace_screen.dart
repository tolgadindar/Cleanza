import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/pricing/tl_amount.dart';
import '../../models/staff_model.dart';
import '../../services/dispute_service.dart';

class CrmDisputesWorkspaceScreen extends StatefulWidget {
  const CrmDisputesWorkspaceScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmDisputesWorkspaceScreen> createState() =>
      _CrmDisputesWorkspaceScreenState();
}

class _CrmDisputesWorkspaceScreenState
    extends State<CrmDisputesWorkspaceScreen> {
  final _service = DisputeService();
  String _queue = 'new_claims';
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _items = [];
  Map<String, dynamic>? _detail;

  static const _queues = <String, String>{
    'new_claims': 'Garanti Talepleri',
    'damage_triage': 'Hasar Bildirimleri',
    'waiting_customer_evidence': 'Müşteri Kanıtı Bekleyenler',
    'waiting_provider_evidence': 'Usta Kanıtı Bekleyenler',
    'quality_review': 'Kalite İncelemesi',
    'correction_queue': 'Düzeltme İşleri',
    'refund_review': 'İade İncelemesi',
    'compensation_review': 'Tazmin İncelemesi',
    'appeal_review': 'İtiraz İncelemesi',
    'critical_incidents': 'Kritik Olaylar',
  };

  @override
  void initState() {
    super.initState();
    _loadQueue();
  }

  Future<void> _loadQueue() async {
    if (!CrmPermissionGuard.canDisputesRead(widget.staff)) {
      setState(() {
        _loading = false;
        _error = 'Uyuşmazlık yetkisi gerekli.';
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
      _detail = null;
    });
    try {
      final data = await _service.listDisputeCases(queue: _queue);
      setState(() {
        _items = List<Map<String, dynamic>>.from(
          data['items'] as List? ?? const [],
        );
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Uyuşmazlık kuyruğu yüklenemedi.';
        _loading = false;
      });
    }
  }

  Future<void> _openDetail(String disputeId) async {
    setState(() => _loading = true);
    try {
      final data = await _service.getDisputeCase(disputeId: disputeId);
      setState(() {
        _detail = data;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Uyuşmazlık detayı yüklenemedi.';
        _loading = false;
      });
    }
  }

  Future<void> _moveToEvidenceReview(String disputeId) async {
    final reason = await _promptReason();
    if (reason == null || reason.trim().isEmpty) return;
    await _service.updateDisputeStatus({
      'disputeId': disputeId,
      'status': 'evidence_review',
      'reason': reason.trim(),
    });
    await _openDetail(disputeId);
    await _loadQueue();
  }

  Future<String?> _promptReason({String title = 'Zorunlu neden'}) async {
    final controller = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(hintText: 'İşlem nedeni'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, controller.text),
            child: const Text('Kaydet'),
          ),
        ],
      ),
    );
  }

  Future<void> _requestRefund(String disputeId) async {
    final amountController = TextEditingController();
    String refundType = 'partial';
    final result = await showDialog<Map<String, String>>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('İade Talep Et'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextField(
                controller: amountController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Tutar (TL)'),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: refundType,
                decoration: const InputDecoration(labelText: 'İade türü'),
                items: const [
                  DropdownMenuItem(value: 'partial', child: Text('Kısmi iade')),
                  DropdownMenuItem(value: 'full', child: Text('Tam iade')),
                ],
                onChanged: (v) => setDialogState(() => refundType = v ?? refundType),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('İptal'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, {
                'amount': amountController.text,
                'refundType': refundType,
              }),
              child: const Text('Talep Oluştur'),
            ),
          ],
        ),
      ),
    );
    if (result == null) return;
    final amountTl = parseTlAmount(result['amount'] ?? '');
    if (amountTl == null || amountTl <= 0) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Geçerli bir tutar girmelisiniz.')),
      );
      return;
    }
    await _service.requestDisputeRefund({
      'disputeId': disputeId,
      'amountMinor': (amountTl * 100).round(),
      'refundType': result['refundType'],
    });
    await _openDetail(disputeId);
    await _loadQueue();
  }

  Future<void> _approveRefund(String recordId, String disputeId) async {
    final reason = await _promptReason(title: 'İade onay nedeni');
    if (reason == null || reason.trim().isEmpty) return;
    await _service.approveDisputeRefund({
      'recordId': recordId,
      'reason': reason.trim(),
    });
    await _openDetail(disputeId);
    await _loadQueue();
  }

  Future<void> _createCorrectionJob(String disputeId) async {
    final providerId = await _promptReason(title: 'Usta kullanıcı ID');
    if (providerId == null || providerId.trim().isEmpty) return;
    await _service.createCorrectionJob({
      'disputeId': disputeId,
      'providerId': providerId.trim(),
    });
    await _openDetail(disputeId);
    await _loadQueue();
  }

  Future<void> _scheduleCorrectionJob(String correctionJobId, String disputeId) async {
    final startAt = await _promptReason(
      title: 'Randevu tarihi (ISO 8601, örn 2026-08-10T10:00:00+03:00)',
    );
    if (startAt == null || startAt.trim().isEmpty) return;
    await _service.scheduleCorrectionJob({
      'correctionJobId': correctionJobId,
      'scheduledStartAt': startAt.trim(),
    });
    await _openDetail(disputeId);
    await _loadQueue();
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Center(child: Text(_error!));
    }
    return Row(
      children: [
        SizedBox(
          width: 280,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.all(12),
                child: DropdownButtonFormField<String>(
                  initialValue: _queue,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Kuyruk'),
                  items: _queues.entries
                      .map(
                        (e) => DropdownMenuItem(
                          value: e.key,
                          child: Text(e.value, overflow: TextOverflow.ellipsis),
                        ),
                      )
                      .toList(),
                  onChanged: (v) {
                    if (v == null) return;
                    setState(() => _queue = v);
                    _loadQueue();
                  },
                ),
              ),
              Expanded(
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : ListView.builder(
                        itemCount: _items.length,
                        itemBuilder: (ctx, i) {
                          final item = _items[i];
                          final id = item['disputeId']?.toString() ?? '';
                          return ListTile(
                            title: Text(item['issueType']?.toString() ?? id),
                            subtitle: Text(item['status']?.toString() ?? ''),
                            onTap: () => _openDetail(id),
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
        const VerticalDivider(width: 1),
        Expanded(child: _buildDetail()),
      ],
    );
  }

  Widget _buildDetail() {
    if (_detail == null) {
      return const Center(child: Text('Detay için bir kayıt seçin'));
    }
    final dispute = Map<String, dynamic>.from(
      _detail!['dispute'] as Map? ?? const {},
    );
    final disputeId = dispute['disputeId']?.toString() ?? '';
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Durum: ${dispute['status']}',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          Text('Öncelik: ${dispute['priority']}'),
          Text('İş: ${dispute['jobId']}'),
          if (dispute['paymentId'] != null)
            Text('Ödeme: ${dispute['paymentId']}'),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (CrmPermissionGuard.canDisputesTriage(widget.staff))
                FilledButton(
                  onPressed: () => _moveToEvidenceReview(disputeId),
                  child: const Text('Kanıt incelemesine al'),
                ),
              if (CrmPermissionGuard.canRefundReview(widget.staff))
                OutlinedButton(
                  onPressed: () => _requestRefund(disputeId),
                  child: const Text('İade Talep Et'),
                ),
              if (CrmPermissionGuard.canCorrectionManage(widget.staff))
                OutlinedButton(
                  onPressed: () => _createCorrectionJob(disputeId),
                  child: const Text('Düzeltme İşi Oluştur'),
                ),
            ],
          ),
          const SizedBox(height: 20),
          _buildCompensationSection(disputeId),
          const SizedBox(height: 20),
          _buildCorrectionJobsSection(disputeId),
        ],
      ),
    );
  }

  Widget _buildCompensationSection(String disputeId) {
    final records = (_detail!['compensationRecords'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    if (records.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Tazminat / İade Kayıtları', style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 8),
        for (final r in records)
          Card(
            child: ListTile(
              title: Text(
                '${r['recordType'] ?? ''} — ${((r['amountMinor'] as num? ?? 0) / 100).toStringAsFixed(2)} TL',
              ),
              subtitle: Text('Durum: ${r['status'] ?? ''}'),
              trailing:
                  r['status'] == 'pending_approval' &&
                      CrmPermissionGuard.canRefundApprove(widget.staff)
                  ? FilledButton(
                      onPressed: () => _approveRefund(
                        r['recordId']?.toString() ?? r['id']?.toString() ?? '',
                        disputeId,
                      ),
                      child: const Text('Onayla'),
                    )
                  : null,
            ),
          ),
      ],
    );
  }

  Widget _buildCorrectionJobsSection(String disputeId) {
    final jobs = (_detail!['correctionJobs'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    if (jobs.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Düzeltme İşleri', style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 8),
        for (final c in jobs)
          Card(
            child: ListTile(
              title: Text('Usta: ${c['providerId'] ?? ''}'),
              subtitle: Text('Durum: ${c['status'] ?? ''}'),
              trailing:
                  c['status'] == 'proposed' &&
                      CrmPermissionGuard.canCorrectionManage(widget.staff)
                  ? OutlinedButton(
                      onPressed: () => _scheduleCorrectionJob(
                        c['correctionJobId']?.toString() ?? c['id']?.toString() ?? '',
                        disputeId,
                      ),
                      child: const Text('Randevu Planla'),
                    )
                  : null,
            ),
          ),
      ],
    );
  }
}
