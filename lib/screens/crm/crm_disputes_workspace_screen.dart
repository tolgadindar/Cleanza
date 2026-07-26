import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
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

  Future<String?> _promptReason() async {
    final controller = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Zorunlu neden'),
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
          if (CrmPermissionGuard.canDisputesTriage(widget.staff))
            FilledButton(
              onPressed: () => _moveToEvidenceReview(disputeId),
              child: const Text('Kanıt incelemesine al'),
            ),
        ],
      ),
    );
  }
}
