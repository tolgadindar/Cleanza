import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/pricing/tl_amount.dart';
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
  List<Map<String, dynamic>> _campaigns = [];
  List<Map<String, dynamic>> _outliers = [];
  List<Map<String, dynamic>> _packages = [];

  static const _views = <String, String>{
    'estimates': 'Tahmini Fiyat Aralıkları',
    'insufficient': 'Veri Yetersiz Hizmetler',
    'outliers': 'Olağandışı Teklifler',
    'candidates': 'Sabit Fiyat Adayları',
    'packages': 'Aktif Paketler',
    'campaigns': 'Kampanyalar',
    'referrals': 'Referanslar',
    'profitability': 'Kârlılık Riskleri',
  };

  static const _viewIcons = <String, IconData>{
    'estimates': Icons.price_change_outlined,
    'insufficient': Icons.data_usage_outlined,
    'outliers': Icons.warning_amber_outlined,
    'candidates': Icons.price_check_outlined,
    'packages': Icons.inventory_2_outlined,
    'campaigns': Icons.campaign_outlined,
    'referrals': Icons.share_outlined,
    'profitability': Icons.trending_down_outlined,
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
      List<Map<String, dynamic>> campaigns = const [];
      if (CrmPermissionGuard.canCampaignsManage(widget.staff)) {
        final campSnap = await FirebaseFirestore.instance
            .collection('campaign_definitions')
            .limit(50)
            .get();
        campaigns = campSnap.docs
            .map((d) => {...d.data(), 'campaignId': d.id})
            .toList();
      }
      final obsSnap = await FirebaseFirestore.instance
          .collection('price_observations')
          .where('status', isEqualTo: 'active')
          .limit(50)
          .get();
      final outliers = obsSnap.docs
          .map((d) => {...d.data(), 'observationId': d.id})
          .toList();
      List<Map<String, dynamic>> packages = const [];
      if (CrmPermissionGuard.canFixedPackagesManage(widget.staff)) {
        final pkgSnap = await FirebaseFirestore.instance
            .collection('fixed_price_packages')
            .where('status', isEqualTo: 'active')
            .limit(50)
            .get();
        packages = pkgSnap.docs
            .map((d) => {...d.data(), 'packageId': d.id})
            .toList();
      }
      setState(() {
        _overview = overview;
        _segments = List<Map<String, dynamic>>.from(
          segments['segments'] as List? ?? [],
        );
        _candidates = List<Map<String, dynamic>>.from(
          candidates['candidates'] as List? ?? [],
        );
        _campaigns = campaigns;
        _outliers = outliers;
        _packages = packages;
        _loading = false;
      });
    } catch (e) {
      debugPrint('[CrmPricingGrowth] load error: $e');
      setState(() {
        _error = 'Veriler yüklenemedi: $e';
        _loading = false;
      });
    }
  }

  Future<void> _createCampaignDialog() async {
    final nameController = TextEditingController();
    final budgetController = TextEditingController();
    final discountController = TextEditingController();
    final result = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Yeni Kampanya'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameController,
              decoration: const InputDecoration(labelText: 'Kampanya adı'),
            ),
            TextField(
              controller: budgetController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Bütçe (TL)'),
            ),
            TextField(
              controller: discountController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'İndirim yüzdesi'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Oluştur (taslak)'),
          ),
        ],
      ),
    );
    if (result != true) return;
    final name = nameController.text.trim();
    if (name.isEmpty) return;
    final budgetTl = budgetController.text.trim().isEmpty
        ? 0.0
        : parseTlAmount(budgetController.text);
    if (budgetTl == null) return _showInvalidAmount();
    final discount = double.tryParse(discountController.text.trim()) ?? 0;
    try {
      await _service.createCampaign({
        'name': name,
        'campaignType': 'percentage_discount',
        'budgetMinor': (budgetTl * 100).round(),
        'discountPercent': discount,
        'testRunId': widget.staff.testRunId,
      });
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Kampanya oluşturulamadı: $e')));
      }
    }
  }

  void _showInvalidAmount() {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Geçerli bir tutar girmelisiniz.')),
    );
  }

  Future<void> _approveCampaign(String campaignId) async {
    final reasonController = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Onay nedeni'),
        content: TextField(controller: reasonController),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, reasonController.text),
            child: const Text('Onayla'),
          ),
        ],
      ),
    );
    if (reason == null || reason.trim().isEmpty) return;
    try {
      await _service.approveCampaign(
        campaignId: campaignId,
        reason: reason.trim(),
      );
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Kampanya onaylanamadı: $e')));
      }
    }
  }

  Future<void> _reviewOutlier(String observationId, String action) async {
    final reasonController = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(
          action == 'exclude' ? 'Gözlemi Hariç Tut' : 'Gözlemi Onayla',
        ),
        content: TextField(
          controller: reasonController,
          decoration: const InputDecoration(labelText: 'Neden'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, reasonController.text),
            child: const Text('Onayla'),
          ),
        ],
      ),
    );
    if (reason == null || reason.trim().isEmpty) return;
    try {
      await _service.reviewPriceOutlier(
        observationId: observationId,
        action: action,
        reason: reason.trim(),
      );
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('İşlem başarısız: $e')));
      }
    }
  }

  Future<void> _approveFixedPricePilotDialog(String candidateId) async {
    final reasonController = TextEditingController();
    final customerController = TextEditingController();
    final providerController = TextEditingController();
    final result = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Sabit Fiyat Pilotunu Onayla'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: customerController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Müşteri fiyatı (TL)',
              ),
            ),
            TextField(
              controller: providerController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Usta net kazancı (TL)',
              ),
            ),
            TextField(
              controller: reasonController,
              decoration: const InputDecoration(labelText: 'Neden'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Onayla'),
          ),
        ],
      ),
    );
    if (result != true) return;
    final customerTl = parseTlAmount(customerController.text) ?? 0;
    final providerTl = parseTlAmount(providerController.text) ?? 0;
    final reason = reasonController.text.trim();
    if (customerTl <= 0 || providerTl <= 0) return _showInvalidAmount();
    if (reason.isEmpty) return;
    try {
      await _service.approveFixedPricePilot(
        candidateId: candidateId,
        reason: reason,
        customerPriceMinor: (customerTl * 100).round(),
        providerNetMinor: (providerTl * 100).round(),
      );
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Pilot onaylanamadı: $e')));
      }
    }
  }

  Future<void> _pausePackageDialog(String packageId) async {
    final reasonController = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Paketi Duraklat'),
        content: TextField(
          controller: reasonController,
          decoration: const InputDecoration(labelText: 'Neden'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, reasonController.text),
            child: const Text('Duraklat'),
          ),
        ],
      ),
    );
    if (reason == null || reason.trim().isEmpty) return;
    try {
      await _service.pauseFixedPricePackage(
        packageId: packageId,
        reason: reason.trim(),
      );
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Paket duraklatılamadı: $e')));
      }
    }
  }

  Future<void> _editCampaignDialog(Map<String, dynamic> campaign) async {
    final budgetController = TextEditingController(
      text: (((campaign['budgetMinor'] as num? ?? 0) / 100)).toStringAsFixed(2),
    );
    final reasonController = TextEditingController();
    final result = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Kampanyayı Düzenle'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: budgetController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Bütçe (TL)'),
            ),
            TextField(
              controller: reasonController,
              decoration: const InputDecoration(labelText: 'Değişiklik nedeni'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Kaydet'),
          ),
        ],
      ),
    );
    if (result != true) return;
    final budgetTl = budgetController.text.trim().isEmpty
        ? 0.0
        : parseTlAmount(budgetController.text);
    if (budgetTl == null) return _showInvalidAmount();
    final reason = reasonController.text.trim();
    if (reason.isEmpty) return;
    try {
      await _service.updateCampaign({
        'campaignId': campaign['campaignId'],
        'reason': reason,
        'budgetMinor': (budgetTl * 100).round(),
      });
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Kampanya güncellenemedi: $e')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Fiyatlandırma ve Büyüme',
        actions: [
          if (_view == 'campaigns' &&
              CrmPermissionGuard.canCampaignsManage(widget.staff))
            IconButton(
              onPressed: _createCampaignDialog,
              icon: const Icon(Icons.add),
              tooltip: 'Yeni Kampanya',
            ),
        ],
      ),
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
                        avatar: Icon(_viewIcons[e.key], size: 18),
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
        if (_view == 'candidates')
          ..._candidates.map(
            (c) => Card(
              child: ListTile(
                title: Text(
                  '${c['category'] ?? 'Hizmet'} — ${c['city'] ?? ''}',
                ),
                subtitle: Text('Durum: ${c['status'] ?? 'collecting_data'}'),
                trailing:
                    c['status'] == 'active' ||
                        c['status'] == 'approved_for_pilot'
                    ? const Icon(Icons.lock_outline)
                    : (CrmPermissionGuard.canFixedPackagesManage(widget.staff)
                          ? FilledButton(
                              onPressed: () => _approveFixedPricePilotDialog(
                                c['candidateId']?.toString() ?? '',
                              ),
                              child: const Text('Pilotu Onayla'),
                            )
                          : null),
              ),
            ),
          ),
        if (_view == 'packages')
          if (_packages.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Text('Aktif sabit fiyat paketi yok.'),
            )
          else
            ..._packages.map(
              (p) => Card(
                child: ListTile(
                  title: Text(
                    '${p['category'] ?? 'Hizmet'} — ${p['city'] ?? ''}',
                  ),
                  subtitle: Text(
                    'Müşteri: ${((p['customerPriceMinor'] as num? ?? 0) / 100).toStringAsFixed(2)} TL · '
                    'Usta: ${((p['providerNetMinor'] as num? ?? 0) / 100).toStringAsFixed(2)} TL',
                  ),
                  trailing:
                      CrmPermissionGuard.canFixedPackagesManage(widget.staff)
                      ? OutlinedButton(
                          onPressed: () => _pausePackageDialog(
                            p['packageId']?.toString() ?? '',
                          ),
                          child: const Text('Duraklat'),
                        )
                      : null,
                ),
              ),
            ),
        if (_view == 'outliers')
          if (_outliers.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Text('İncelenecek fiyat gözlemi yok.'),
            )
          else
            ..._outliers.map(
              (o) => Card(
                child: ListTile(
                  title: Text(
                    '${o['category'] ?? 'Hizmet'} — ${o['city'] ?? ''}',
                  ),
                  subtitle: Text(
                    'Müşteri toplamı: ${((o['customerTotalMinor'] as num? ?? 0) / 100).toStringAsFixed(2)} TL',
                  ),
                  trailing:
                      CrmPermissionGuard.canPricingOutliersReview(widget.staff)
                      ? Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            TextButton(
                              onPressed: () => _reviewOutlier(
                                o['observationId']?.toString() ?? '',
                                'confirm',
                              ),
                              child: const Text('Onayla'),
                            ),
                            TextButton(
                              onPressed: () => _reviewOutlier(
                                o['observationId']?.toString() ?? '',
                                'exclude',
                              ),
                              child: const Text('Hariç Tut'),
                            ),
                          ],
                        )
                      : null,
                ),
              ),
            ),
        if (_view == 'campaigns') ...[
          if (_campaigns.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Text('Henüz kampanya yok.'),
            )
          else
            ..._campaigns.map(
              (c) => Card(
                child: ListTile(
                  title: Text(c['name']?.toString() ?? ''),
                  subtitle: Text(
                    'Durum: ${c['status'] ?? 'draft'} · Onay: ${c['approvalStatus'] ?? 'pending'} · '
                    'Bütçe: ${((c['budgetMinor'] as num? ?? 0) / 100).toStringAsFixed(2)} TL',
                  ),
                  trailing: !CrmPermissionGuard.canCampaignsManage(widget.staff)
                      ? null
                      : Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              tooltip: 'Düzenle',
                              onPressed: () => _editCampaignDialog(c),
                              icon: const Icon(Icons.edit_outlined),
                            ),
                            if (c['approvalStatus'] == 'pending' &&
                                CrmPermissionGuard.canCampaignsApprove(
                                  widget.staff,
                                ))
                              FilledButton(
                                onPressed: () => _approveCampaign(
                                  c['campaignId']?.toString() ?? '',
                                ),
                                child: const Text('Onayla'),
                              ),
                          ],
                        ),
                ),
              ),
            ),
        ],
        if (_segments.isEmpty &&
            _candidates.isEmpty &&
            _view != 'campaigns' &&
            _view != 'outliers' &&
            _view != 'packages')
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
