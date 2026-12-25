import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

class CrmSellerApplicationsScreen extends StatefulWidget {
  const CrmSellerApplicationsScreen({super.key});

  @override
  State<CrmSellerApplicationsScreen> createState() =>
      _CrmSellerApplicationsScreenState();
}

class _CrmSellerApplicationsScreenState
    extends State<CrmSellerApplicationsScreen> {
  final _functions = FirebaseFunctions.instanceFor(region: 'us-central1');
  late Future<Map<String, dynamic>> _request = _load();
  String _filter = 'all';
  bool _saving = false;

  Future<Map<String, dynamic>> _load() async {
    final response = await _functions
        .httpsCallable('getCrmSellerApplications')
        .call();
    return Map<String, dynamic>.from(response.data as Map);
  }

  void _refresh() => setState(() => _request = _load());

  Future<void> _action(String leadId, String action) async {
    setState(() => _saving = true);
    try {
      await _functions.httpsCallable('updateCrmSellerApplication').call({
        'leadId': leadId,
        'action': action,
      });
      if (mounted) _refresh();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Durum kaydedilemedi. Listeyi yenileyip tekrar deneyin.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  String _date(Object? value) {
    final time = DateTime.tryParse(value?.toString() ?? '');
    if (time == null) return '—';
    return '${DateFormat('dd.MM.yyyy HH:mm').format(time.toUtc().add(const Duration(hours: 3)))} TSİ';
  }

  String _stage(Object? stage) => switch (stage) {
    'awaiting_account' => 'Hesap eşleşmesi bekleniyor',
    'awaiting_product' => 'Henüz ürün eklenmedi',
    'product_in_review' => 'Ürün incelemede',
    'product_rejected' => 'Ürün onaylanmadı',
    'first_published' => 'İlk ürün yayımlandı',
    'existing_seller' => 'Başvuru öncesi yayını var',
    _ => 'Yayın geçmişi doğrulanamadı',
  };

  void _notice(String message) => ScaffoldMessenger.of(
    context,
  ).showSnackBar(SnackBar(content: Text(message)));

  Future<void> _call(String phone) async {
    try {
      if (await launchUrl(Uri(scheme: 'tel', path: phone))) return;
    } catch (_) {
      // The browser or desktop may not provide a dialer.
    }
    if (mounted) {
      _notice('Arama uygulaması açılamadı. Karttaki numarayı kullanın.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _request,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError || !snapshot.hasData) {
          return Center(
            child: OutlinedButton.icon(
              onPressed: _refresh,
              icon: const Icon(Icons.refresh),
              label: const Text('Satıcı başvuruları yüklenemedi · Tekrar dene'),
            ),
          );
        }
        final data = snapshot.data!;
        final rows = (data['rows'] as List)
            .map((row) => Map<String, dynamic>.from(row as Map))
            .toList();
        final filters = <String, (String, bool Function(Map<String, dynamic>))>{
          'all': ('Tümü', (_) => true),
          'new': (
            'Aranacak',
            (row) =>
                row['contacted'] != true && row['stage'] != 'first_published',
          ),
          'called': ('Arandı', (row) => row['contacted'] == true),
          'promise': (
            'Ürün bekleniyor',
            (row) =>
                row['productPromised'] == true &&
                [
                  'awaiting_account',
                  'awaiting_product',
                  'product_rejected',
                ].contains(row['stage']),
          ),
          'published': (
            'İlk ürün yayımlandı',
            (row) => row['stage'] == 'first_published',
          ),
        };
        final visible = rows.where(filters[_filter]!.$2);
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Satıcı Başvuruları',
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                ),
                IconButton(
                  onPressed: _saving ? null : _refresh,
                  icon: const Icon(Icons.refresh),
                  tooltip: 'Yenile',
                ),
              ],
            ),
            const Text(
              'Görüşme ve ürün sözünü ekip kaydeder. İlk yayın ürün onayından gelir.',
            ),
            if (data['limited'] == true)
              const Text('En yeni 250 kayıt gösteriliyor.'),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final entry in filters.entries)
                  ChoiceChip(
                    label: Text(
                      '${entry.value.$1} (${rows.where(entry.value.$2).length})',
                    ),
                    selected: _filter == entry.key,
                    onSelected: (_) => setState(() => _filter = entry.key),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            if (visible.isEmpty)
              const Text('Bu görünümde satıcı başvurusu yok.'),
            for (final row in visible) _card(row),
          ],
        );
      },
    );
  }

  Widget _card(Map<String, dynamic> row) {
    final name = row['fullName'] as String;
    final phone = row['phone'] as String;
    final id = row['leadId'] as String;
    final called = row['contacted'] == true;
    final promised = row['productPromised'] == true;
    final published = row['stage'] == 'first_published';
    final canRecordPromise =
        !published &&
        (row['stage'] == 'awaiting_account' ||
            row['stage'] == 'awaiting_product' ||
            row['stage'] == 'product_rejected');
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              name.isEmpty ? 'İsimsiz başvuru' : name,
              style: Theme.of(context).textTheme.titleMedium,
            ),
            SelectableText(phone),
            Text('Başvuru: ${_date(row['applicationAt'])}'),
            Text(
              '${called ? 'Arandı' : 'Aranacak'}${promised ? ' · Ürün gönderme sözü var' : ''}',
            ),
            Text(_stage(row['stage'])),
            if (published) Text('İlk yayın: ${_date(row['firstPublishedAt'])}'),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                if (phone.isNotEmpty)
                  OutlinedButton.icon(
                    onPressed: () => _call(phone),
                    icon: const Icon(Icons.call_outlined),
                    label: const Text('Ara'),
                  ),
                if (!called && !published)
                  FilledButton.tonal(
                    onPressed: _saving ? null : () => _action(id, 'contacted'),
                    child: const Text('Arandı olarak kaydet'),
                  ),
                if (called && !promised && canRecordPromise)
                  FilledButton.tonal(
                    onPressed: _saving
                        ? null
                        : () => _action(id, 'product_promised'),
                    child: const Text('Ürün gönderecek'),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
