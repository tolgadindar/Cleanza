import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../models/staff_model.dart';
import '../../services/firestore_service.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

class CrmBroadcastMessagingScreen extends StatefulWidget {
  const CrmBroadcastMessagingScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmBroadcastMessagingScreen> createState() =>
      _CrmBroadcastMessagingScreenState();
}

class _CrmBroadcastMessagingScreenState
    extends State<CrmBroadcastMessagingScreen> {
  final _service = FirestoreService();
  final _titleController = TextEditingController();
  final _bodyController = TextEditingController();

  static const _channelLabels = <String, String>{
    'inApp': 'Uygulama içi',
    'sms': 'SMS',
    'email': 'E-posta',
    'push': 'Push bildirimi',
  };

  static const _audienceLabels = <String, String>{
    'all': 'Herkes',
    'customers': 'Tüm müşteriler',
    'providers': 'Tüm ustalar',
    'customers_with_active_job': 'Aktif işi olan müşteriler',
  };

  final Set<String> _selectedChannels = {'inApp'};
  String _audienceType = 'all';
  // Safe default: commercial/marketing-gated. Staff must explicitly tick
  // this per campaign to confirm there is no sales/discount/campaign
  // content before it bypasses marketing consent — see broadcast_campaign.ts.
  bool _isNonCommercial = false;
  bool _drafting = false;
  bool _sending = false;
  String? _error;
  Map<String, dynamic>? _draft;

  @override
  void dispose() {
    _titleController.dispose();
    _bodyController.dispose();
    super.dispose();
  }

  Future<void> _preview() async {
    final title = _titleController.text.trim();
    final body = _bodyController.text.trim();
    if (title.isEmpty || body.isEmpty || _selectedChannels.isEmpty) {
      setState(
        () => _error = 'Başlık, mesaj ve en az bir kanal seçilmeli.',
      );
      return;
    }
    setState(() {
      _drafting = true;
      _error = null;
      _draft = null;
    });
    try {
      final result = await _service.createBroadcastCampaign(
        title: title,
        body: body,
        channels: _selectedChannels.toList(),
        audienceType: _audienceType,
        isCommercial: !_isNonCommercial,
      );
      setState(() => _draft = result);
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _drafting = false);
    }
  }

  Future<void> _confirmAndSend() async {
    final draft = _draft;
    if (draft == null) return;
    final targeted = draft['targetedCount'] ?? 0;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Kampanyayı gönder'),
        content: Text(
          '$targeted alıcıya, ${_selectedChannels.map((c) => _channelLabels[c]).join(', ')} '
          'kanal(lar)ından gönderilecek.\n\n'
          '${_isNonCommercial ? 'Bu kampanya TİCARİ DEĞİL (bilgilendirme/kutlama) olarak '
                'işaretli — pazarlama onayı olmayan alıcılara da gidecek.' : 'Bu kampanya ticari/pazarlama '
                'olarak gönderilecek — sadece pazarlama onayı veren alıcılara ulaşır.'}\n\n'
          'Bu işlem geri alınamaz. Onaylıyor musunuz?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Gönder'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final result = await _service.sendBroadcastCampaign(
        campaignId: draft['campaignId'] as String,
      );
      if (!mounted) return;
      final sent = result['sent'] ?? 0;
      final skipped = result['skipped'] ?? 0;
      final failed = result['failed'] ?? 0;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            skipped == 0 && failed == 0
                ? 'Kampanya gönderildi: $sent kişiye ulaştı.'
                : 'Kampanya tamamlandı: $sent ulaştı, $skipped onay vermediği için '
                      'atlandı, $failed hata aldı.',
          ),
          duration: const Duration(seconds: 6),
        ),
      );
      setState(() {
        _draft = null;
        _titleController.clear();
        _bodyController.clear();
        _isNonCommercial = false;
      });
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canMessagingRead(widget.staff)) {
      return Scaffold(
        appBar: CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.admin,
          title: 'Toplu Mesaj',
        ),
        body: const Center(child: Text('Bu bölüm için yetkiniz yok.')),
      );
    }

    final canSend = CrmPermissionGuard.canMessagingSend(widget.staff);

    return Scaffold(
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Toplu Mesaj',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Yeni kampanya',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _titleController,
                    decoration: const InputDecoration(labelText: 'Başlık'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _bodyController,
                    maxLines: 4,
                    decoration: const InputDecoration(labelText: 'Mesaj'),
                  ),
                  const SizedBox(height: 12),
                  Text('Kanal', style: Theme.of(context).textTheme.labelLarge),
                  Wrap(
                    spacing: 8,
                    children: _channelLabels.entries
                        .map(
                          (e) => FilterChip(
                            label: Text(e.value),
                            selected: _selectedChannels.contains(e.key),
                            onSelected: (selected) => setState(() {
                              if (selected) {
                                _selectedChannels.add(e.key);
                              } else {
                                _selectedChannels.remove(e.key);
                              }
                              _draft = null;
                            }),
                          ),
                        )
                        .toList(),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Hedef kitle',
                    style: Theme.of(context).textTheme.labelLarge,
                  ),
                  Wrap(
                    spacing: 8,
                    children: _audienceLabels.entries
                        .map(
                          (e) => ChoiceChip(
                            label: Text(e.value),
                            selected: _audienceType == e.key,
                            onSelected: (_) => setState(() {
                              _audienceType = e.key;
                              _draft = null;
                            }),
                          ),
                        )
                        .toList(),
                  ),
                  const SizedBox(height: 12),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    value: _isNonCommercial,
                    onChanged: (v) => setState(() {
                      _isNonCommercial = v ?? false;
                      _draft = null;
                    }),
                    title: const Text(
                      'Bu ticari değil, bilgilendirme/kutlama mesajı '
                      '(bayram kutlaması, hizmet duyurusu vb.)',
                    ),
                    subtitle: const Text(
                      'İşaretlerseniz pazarlama onayı olmayan kullanıcılara da '
                      'gider. Kampanya, indirim, satış çağrısı içeren mesajlarda '
                      'işaretlemeyin — bu alanlar için pazarlama onayı gerekir.',
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (_error != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(
                        _error!,
                        style: const TextStyle(color: Colors.red),
                      ),
                    ),
                  Row(
                    children: [
                      OutlinedButton(
                        onPressed: _drafting ? null : _preview,
                        child: _drafting
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Text('Önizle'),
                      ),
                      const SizedBox(width: 12),
                      if (_draft != null)
                        Text(
                          '${_draft!['targetedCount'] ?? 0} alıcı hedeflenecek',
                        ),
                    ],
                  ),
                  if (_draft != null && canSend) ...[
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      onPressed: _sending ? null : _confirmAndSend,
                      icon: _sending
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.send),
                      label: const Text('Gönder'),
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Text('Geçmiş', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          _HistoryList(),
        ],
      ),
    );
  }
}

class _HistoryList extends StatelessWidget {
  const _HistoryList();

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: FirebaseFirestore.instance
          .collection('broadcast_campaigns')
          .orderBy('createdAt', descending: true)
          .limit(50)
          .snapshots(),
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Padding(
            padding: const EdgeInsets.symmetric(vertical: 16),
            child: Text(
              'Geçmiş yüklenemedi: ${snapshot.error}',
              style: const TextStyle(color: Colors.red),
            ),
          );
        }
        if (!snapshot.hasData) {
          return const Padding(
            padding: EdgeInsets.symmetric(vertical: 24),
            child: Center(child: CircularProgressIndicator()),
          );
        }
        final docs = snapshot.data!.docs;
        if (docs.isEmpty) {
          return const Padding(
            padding: EdgeInsets.symmetric(vertical: 16),
            child: Text('Henüz kampanya gönderilmedi.'),
          );
        }
        return Column(
          children: docs.map((d) {
            final data = d.data();
            final status = data['status'] as String? ?? 'draft';
            final stats = data['stats'] as Map<String, dynamic>?;
            final skipped = stats?['skipped'] ?? 0;
            return Card(
              child: ListTile(
                title: Text(data['title'] as String? ?? '—'),
                subtitle: Text(
                  'Durum: $status · Hedeflenen: ${data['targetedCount'] ?? 0}'
                  '${stats != null ? ' · Gönderilen: ${stats['sent'] ?? 0}'
                        ' · Onaysız atlandı: $skipped'
                        ' · Hata: ${stats['failed'] ?? 0}' : ''}',
                ),
              ),
            );
          }).toList(),
        );
      },
    );
  }
}
