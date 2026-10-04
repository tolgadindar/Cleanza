import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../models/staff_model.dart';
import '../../services/provider_trust_service.dart';

class CrmQualityControlScreen extends StatefulWidget {
  const CrmQualityControlScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmQualityControlScreen> createState() =>
      _CrmQualityControlScreenState();
}

class _CrmQualityControlScreenState extends State<CrmQualityControlScreen> {
  final _service = ProviderTrustService();
  String _view = 'pending_review';
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _items = [];
  Map<String, dynamic>? _detail;

  static const _views = <String, String>{
    'pending_review': 'İnceleme Bekleyenler',
    'high_risk': 'Yüksek Riskli Ustalar',
    'high_correction': 'Düzeltme Oranı Yüksek',
    'open_complaints': 'Şikâyeti Açık Olanlar',
    'expiring_documents': 'Belgesi Yakında Bitecekler',
    'missing_training': 'Eğitimi Eksik Olanlar',
    'probation': 'Deneme Sürecindeki Ustalar',
    'trusted': 'Güvenilir Ustalar',
    'elite_candidates': 'Elite Adayları',
  };

  @override
  void initState() {
    super.initState();
    _loadQueue();
  }

  Future<void> _loadQueue() async {
    if (!CrmPermissionGuard.canProviderQualityRead(widget.staff)) {
      setState(() {
        _loading = false;
        _error = 'Kalite kontrol yetkisi gerekli.';
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
      _detail = null;
    });
    try {
      final data = await _service.getAdminProviderQualityQueue(view: _view);
      setState(() {
        _items = List<Map<String, dynamic>>.from(
          data['items'] as List? ?? const [],
        );
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Kalite kuyruğu yüklenemedi: $e';
        _loading = false;
      });
    }
  }

  Future<void> _openDetail(String providerId) async {
    setState(() => _loading = true);
    try {
      final data = await _service.getAdminProviderQualityDetail(
        providerId: providerId,
      );
      setState(() {
        _detail = data;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Usta detayı yüklenemedi: $e';
        _loading = false;
      });
    }
  }

  Future<void> _applyAction(String providerId, String action) async {
    final reason = await _promptReason();
    if (reason == null || reason.trim().isEmpty) return;
    await _service.applyProviderQualityAction({
      'providerId': providerId,
      'action': action,
      'reason': reason.trim(),
    });
    await _openDetail(providerId);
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
          maxLines: 3,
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
    return Scaffold(
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Kalite Kontrol',
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : Row(
              children: [
                SizedBox(
                  width: 280,
                  child: ListView(
                    children: [
                      Padding(
                        padding: const EdgeInsets.all(12),
                        child: DropdownButtonFormField<String>(
                          value: _view,
                          isExpanded: true,
                          decoration: const InputDecoration(
                            labelText: 'Görünüm',
                          ),
                          items: _views.entries
                              .map(
                                (e) => DropdownMenuItem(
                                  value: e.key,
                                  child: Text(
                                    e.value,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              )
                              .toList(),
                          onChanged: (v) {
                            if (v == null) return;
                            setState(() => _view = v);
                            _loadQueue();
                          },
                        ),
                      ),
                      ..._items.map((item) {
                        final id = '${item['providerId']}';
                        return ListTile(
                          title: Text(id),
                          subtitle: Text(
                            'Puan: ${item['trustScore'] ?? '-'} • ${item['trustLevel'] ?? ''}',
                          ),
                          onTap: () => _openDetail(id),
                        );
                      }),
                    ],
                  ),
                ),
                const VerticalDivider(width: 1),
                Expanded(child: _buildDetail()),
              ],
            ),
    );
  }

  Widget _buildDetail() {
    if (_detail == null) {
      return const Center(child: Text('Detay için usta seçin'));
    }
    final profile = Map<String, dynamic>.from(
      _detail!['profile'] as Map? ?? {},
    );
    final badges = List<String>.from(
      _detail!['customerBadges'] as List? ?? const [],
    );
    final canRestrict = CrmPermissionGuard.canProviderQualityRestrict(
      widget.staff,
    );
    final providerId = '${profile['providerId']}';
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'Güven puanı: ${profile['trustScore'] ?? '-'}',
          style: Theme.of(context).textTheme.titleLarge,
        ),
        Text(
          'Seviye: ${profile['trustLevel'] ?? '-'} • Risk: ${profile['riskLevel'] ?? '-'}',
        ),
        const SizedBox(height: 12),
        Text('Müşteri rozetleri: ${badges.join(', ')}'),
        const SizedBox(height: 12),
        Text('Tamamlanan iş: ${profile['completedJobCount'] ?? 0}'),
        Text('Şikâyet oranı: ${profile['complaintRate'] ?? 0}'),
        Text('Düzeltme oranı: ${profile['correctionRate'] ?? 0}'),
        if (canRestrict) ...[
          const SizedBox(height: 24),
          Wrap(
            spacing: 8,
            children: [
              OutlinedButton(
                onPressed: () => _applyAction(providerId, 'probation'),
                child: const Text('Deneme sürecine al'),
              ),
              OutlinedButton(
                onPressed: () =>
                    _applyAction(providerId, 'suspend_job_acceptance'),
                child: const Text('İş kabulünü durdur'),
              ),
              OutlinedButton(
                onPressed: () =>
                    _applyAction(providerId, 'restore_eligibility'),
                child: const Text('Uygunluğu geri yükle'),
              ),
            ],
          ),
        ],
      ],
    );
  }
}
