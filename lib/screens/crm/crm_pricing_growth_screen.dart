import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../models/staff_model.dart';
import '../../services/pricing_service.dart';

class CrmPricingGrowthScreen extends StatefulWidget {
  const CrmPricingGrowthScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmPricingGrowthScreen> createState() => _CrmPricingGrowthScreenState();
}

class _CrmPricingGrowthScreenState extends State<CrmPricingGrowthScreen> {
  final _service = PricingService();
  String _view = 'estimates';
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _overview;
  List<Map<String, dynamic>> _segments = [];
  List<Map<String, dynamic>> _candidates = [];

  static const _views = <String, String>{
    'estimates': 'Tahmini Fiyat Aralıkları',
    'insufficient': 'Veri Yetersiz Hizmetler',
    'outliers': 'Olağandışı Teklifler',
    'candidates': 'Sabit Fiyat Adayları',
    'packages': 'Aktif Paketler',
    'campaigns': 'Kampanyalar',
    'referrals': 'Referanslar',
    'conversion': 'Dönüşüm Analizi',
    'profitability': 'Kârlılık Riskleri',
  };

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (!CrmPermissionGuard.canPricingRead(widget.staff)) {
      setState(() {
        _loading = false;
        _error = 'Fiyatlandırma yetkisi gerekli.';
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final overview = await _service.getAdminGrowthOverview(
        testRunId: widget.staff.testRunId,
      );
      final segments = await _service.getAdminPriceSegments(
        testRunId: widget.staff.testRunId,
      );
      final candidates = await _service.getFixedPriceCandidates(
        testRunId: widget.staff.testRunId,
      );
      setState(() {
        _overview = overview;
        _segments = List<Map<String, dynamic>>.from(
          segments['segments'] as List? ?? [],
        );
        _candidates = List<Map<String, dynamic>>.from(
          candidates['candidates'] as List? ?? [],
        );
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Veriler yüklenemedi.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Fiyatlandırma ve Büyüme')),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.all(12),
            child: Row(
              children: _views.entries
                  .map(
                    (e) => Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(e.value),
                        selected: _view == e.key,
                        onSelected: (_) => setState(() => _view = e.key),
                      ),
                    ),
                  )
                  .toList(),
            ),
          ),
          if (_loading) const LinearProgressIndicator(),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(_error!, style: const TextStyle(color: Colors.red)),
            ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _buildBody(),
          ),
        ],
      ),
    );
  }

  Widget _buildBody() {
    final summary = _overview?['summary'] as Map<String, dynamic>? ?? {};
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            title: const Text('Özet'),
            subtitle: Text(
              'Tahmin görüntüleme: ${summary['estimateViews'] ?? 0} · '
              'Aktif kampanya: ${summary['activeCampaigns'] ?? 0} · '
              'Referans: ${summary['referralRecords'] ?? 0}',
            ),
          ),
        ),
        if (_view == 'estimates' || _view == 'insufficient')
          ..._segments.map(
            (s) => Card(
              child: ListTile(
                title: Text('${s['category']} — ${s['city']}'),
                subtitle: Text(
                  'Örnek: ${s['sampleCount'] ?? 0} · Güven: ${s['confidenceLevel'] ?? '-'}',
                ),
              ),
            ),
          ),
        if (_view == 'candidates' || _view == 'packages')
          ..._candidates.map(
            (c) => Card(
              child: ListTile(
                title: Text(
                  '${c['category'] ?? 'Hizmet'} — ${c['city'] ?? ''}',
                ),
                subtitle: Text('Durum: ${c['status'] ?? 'collecting_data'}'),
                trailing: c['status'] == 'active'
                    ? null
                    : const Icon(Icons.lock_outline),
              ),
            ),
          ),
        if (_segments.isEmpty && _candidates.isEmpty)
          const Padding(
            padding: EdgeInsets.all(24),
            child: Text(
              'Bu görünüm için henüz segment verisi yok. Doğrulanmış iş '
              'gözlemleri eklendikçe tahminler oluşacaktır.',
            ),
          ),
      ],
    );
  }
}
