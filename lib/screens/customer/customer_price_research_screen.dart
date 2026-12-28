import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../features/fixed_prices/fixed_price_models.dart';
import '../../features/fixed_prices/fixed_price_service.dart';
import '../../features/fixed_prices/price_comparison_view.dart';
import '../../features/job_create/job_intake_wizard_screen.dart';
import '../../services/customer_integrity_service.dart';
import '../../services/pricing_service.dart';
import '../../widgets/guide/category_picker_sheet.dart';
import 'customer_price_estimates_history_screen.dart';

/// Phase 20 P1 — Price-research-only flow (no automatic job creation).
///
/// Shows the ustas' own fixed prices once they are open to customers. Until
/// then, and for a job that is not on that list, it is the older estimate from
/// finished Cleanza jobs. The two sources are never mixed.
class CustomerPriceResearchScreen extends ConsumerStatefulWidget {
  const CustomerPriceResearchScreen({
    super.key,
    this.category,
    this.city,
    this.district,
    this.testRunId,
    this.savedEstimateId,
  });

  final String? category;
  final String? city;
  final String? district;
  final String? testRunId;
  final String? savedEstimateId;

  @override
  ConsumerState<CustomerPriceResearchScreen> createState() =>
      _CustomerPriceResearchScreenState();
}

class _CustomerPriceResearchScreenState
    extends ConsumerState<CustomerPriceResearchScreen> {
  late final _pricing = PricingService();
  late final _integrity = CustomerIntegrityService();
  final _categoryCtrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _districtCtrl = TextEditingController();
  final _scopeCtrl = TextEditingController();
  String _urgency = 'normal';
  bool _loading = false;
  bool _saving = false;
  String? _error;
  Map<String, dynamic>? _estimate;
  String? _savedEstimateId;

  /// The jobs ustas have fixed prices for; null = use the estimate form.
  List<FixedPriceServiceGroup>? _comparable;
  bool _checkingPrices = false;

  static const _nonBinding =
      'Bu tahmin bağlayıcı değildir; nihai fiyat iş kapsamına göre değişebilir.';

  @override
  void initState() {
    super.initState();
    _categoryCtrl.text = widget.category ?? '';
    _cityCtrl.text = widget.city ?? '';
    _districtCtrl.text = widget.district ?? '';
    if (widget.savedEstimateId != null) {
      _loadSaved(widget.savedEstimateId!);
    } else {
      _checkingPrices = true;
      _loadComparable();
    }
  }

  @override
  void dispose() {
    _categoryCtrl.dispose();
    _cityCtrl.dispose();
    _districtCtrl.dispose();
    _scopeCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadComparable() async {
    List<FixedPriceServiceGroup>? jobs;
    try {
      jobs = await ref
          .read(fixedPriceServiceProvider)
          .comparableJobs()
          .timeout(const Duration(seconds: 8));
    } catch (_) {
      // The estimate form below still works without the list.
    }
    if (!mounted) return;
    setState(() {
      _comparable = jobs;
      _checkingPrices = false;
    });
  }

  Future<void> _saveSearch(PriceSearch search) => _save(
    estimate: {
      'minTry': search.min,
      'maxTry': search.max,
      'nonBindingWarning':
          'Ustaların o gün yazdığı fiyatlardır. Usta fiyatını değiştirebilir.',
    },
    input: {
      'categoryName': search.job.title,
      'city': search.city,
      'district': search.district,
    },
  );

  Future<void> _loadSaved(String id) async {
    setState(() => _loading = true);
    try {
      final saved = await _integrity.getPriceEstimate(id);
      setState(() {
        _savedEstimateId = id;
        _categoryCtrl.text = saved['categoryName']?.toString() ?? '';
        _cityCtrl.text = saved['city']?.toString() ?? '';
        _districtCtrl.text = saved['district']?.toString() ?? '';
        _scopeCtrl.text = saved['scopeLabel']?.toString() ?? '';
        _urgency = saved['urgency']?.toString() ?? 'normal';
        _estimate = {
          'estimatedRangeText': saved['minTry'] == saved['maxTry']
              ? '₺${saved['minTry']}'
              : '₺${saved['minTry']} – ₺${saved['maxTry']}',
          'estimatedMinMinor': _minor(saved['minTry']),
          'estimatedMaxMinor': _minor(saved['maxTry']),
          'estimateExplanation': saved['nonBindingWarning'],
          'confidence': saved['confidence'],
          'factors': saved['factors'],
          'validUntil': saved['validUntil'],
        };
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        );
        _loading = false;
      });
    }
  }

  Future<void> _fetchEstimate() async {
    final category = _categoryCtrl.text.trim();
    final city = _cityCtrl.text.trim();
    if (category.length < 2 || city.length < 2) {
      setState(() => _error = 'Kategori ve şehir seçin.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await _pricing.getCustomerPriceEstimate({
        'category': category,
        'city': city,
        if (_districtCtrl.text.trim().isNotEmpty)
          'district': _districtCtrl.text.trim(),
        'scopeLabel': _scopeCtrl.text.trim(),
        'urgency': _urgency,
        'environment': widget.testRunId == null ? 'live' : 'sandbox',
        if (widget.testRunId != null) 'testRunId': widget.testRunId,
      });
      setState(() {
        _estimate = data;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalRequestFailure,
        );
        _loading = false;
      });
    }
  }

  static num _minor(dynamic lira) => (lira is num ? lira : 0) * 100;

  /// False when no finished job stands behind the answer: 0 is not a price.
  bool get _hasRange => (_estimate?['estimatedMaxMinor'] as num? ?? 0) > 0;

  Future<void> _saveOnly() => _save(
    estimate: {
      ..._estimate!,
      'nonBindingWarning': _nonBinding,
      'minTry': (_estimate!['estimatedMinMinor'] as num) / 100,
      'maxTry': (_estimate!['estimatedMaxMinor'] as num) / 100,
    },
    input: {
      'categoryName': _categoryCtrl.text.trim(),
      'city': _cityCtrl.text.trim(),
      'district': _districtCtrl.text.trim(),
      'scopeLabel': _scopeCtrl.text.trim(),
      'urgency': _urgency,
    },
    estimateId: _savedEstimateId,
  );

  Future<void> _save({
    required Map<String, dynamic> estimate,
    required Map<String, dynamic> input,
    String? estimateId,
  }) async {
    setState(() => _saving = true);
    String message;
    try {
      final id = await _integrity.savePriceEstimate(
        estimate: estimate,
        input: input,
        estimateId: estimateId,
        testRunId: widget.testRunId,
      );
      // A saved comparison is its own record; the form keeps updating one.
      if (_comparable == null) _savedEstimateId = id;
      message = 'Fiyat tahmini kaydedildi.';
    } catch (e) {
      message = SafeUserError.messageFor(
        e,
        fallback: SafeUserError.generalActionFailure,
      );
    }
    if (!mounted) return;
    setState(() => _saving = false);
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _createRequestWithConfirmation() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Talep oluşturulsun mu?'),
        content: const Text(
          'Bu adımda iş talebi oluşturulur. Tahmin bağlayıcı fiyat değildir; '
          'teklifler iş kapsamına göre değişebilir.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Talep Oluştur'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final category = _categoryCtrl.text.trim();
    if (category.isEmpty) {
      final picked = await CategoryPickerSheet.show(context);
      if (!mounted || picked == null) return;
      _categoryCtrl.text = picked;
    }
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) =>
            JobIntakeWizardScreen(categoryName: _categoryCtrl.text.trim()),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Fiyat Araştırması',
        actions: [
          IconButton(
            tooltip: 'Fiyat Araştırmalarım',
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => const CustomerPriceEstimatesHistoryScreen(),
              ),
            ),
            icon: const Icon(Icons.history),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: _checkingPrices
            ? const [
                Padding(
                  padding: EdgeInsets.all(24),
                  child: Center(child: CircularProgressIndicator()),
                ),
              ]
            : _comparable != null
            ? [
                PriceComparisonView(
                  services: _comparable!,
                  initialService: widget.category,
                  initialCity: widget.city,
                  initialDistrict: widget.district,
                  onSave: _saveSearch,
                  onCreateRequest: (service) {
                    _categoryCtrl.text = service;
                    _createRequestWithConfirmation();
                  },
                  onJobNotListed: () => setState(() => _comparable = null),
                ),
              ]
            : _estimateForm(context),
      ),
    );
  }

  List<Widget> _estimateForm(BuildContext context) => [
    if (_error != null)
      Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Text(_error!, style: const TextStyle(color: Colors.orange)),
      ),
    TextField(
      controller: _categoryCtrl,
      decoration: const InputDecoration(labelText: 'Hizmet kategorisi'),
    ),
    const SizedBox(height: 8),
    TextField(
      controller: _cityCtrl,
      decoration: const InputDecoration(labelText: 'Şehir'),
    ),
    const SizedBox(height: 8),
    TextField(
      controller: _districtCtrl,
      decoration: const InputDecoration(labelText: 'İlçe'),
    ),
    const SizedBox(height: 8),
    TextField(
      controller: _scopeCtrl,
      decoration: const InputDecoration(labelText: 'Yaklaşık kapsam'),
    ),
    const SizedBox(height: 8),
    DropdownButtonFormField<String>(
      value: _urgency,
      decoration: const InputDecoration(labelText: 'Aciliyet (isteğe bağlı)'),
      items: const [
        DropdownMenuItem(value: 'normal', child: Text('Normal')),
        DropdownMenuItem(value: 'soon', child: Text('Yakın tarih')),
        DropdownMenuItem(value: 'urgent', child: Text('Acil')),
      ],
      onChanged: _loading
          ? null
          : (v) => setState(() => _urgency = v ?? 'normal'),
    ),
    const SizedBox(height: 16),
    FilledButton(
      onPressed: _loading ? null : _fetchEstimate,
      child: _loading
          ? const SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(strokeWidth: 2),
            )
          : const Text('Tahmini Fiyatı Göster'),
    ),
    if (_estimate != null) ...[
      const SizedBox(height: 24),
      Text(
        _hasRange
            ? _estimate!['estimatedRangeText'].toString()
            : 'Bu iş için henüz fiyat kaydımız yok',
        style: Theme.of(
          context,
        ).textTheme.headlineSmall?.copyWith(color: AppTheme.accentMustard),
      ),
      const SizedBox(height: 8),
      Text(
        _hasRange
            ? (_estimate!['estimateExplanation'] ?? '').toString()
            : 'Talep oluşturursanız ustalar size özel teklif verebilir.',
      ),
      if (_hasRange) ...[
        const SizedBox(height: 8),
        Text(
          _nonBinding,
          style: TextStyle(
            fontWeight: FontWeight.w600,
            color: AppTheme.textCream,
          ),
        ),
      ],
      if (_estimate?['validUntil'] != null)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text('Geçerlilik: ${_estimate!['validUntil']}'),
        ),
      const SizedBox(height: 24),
      if (_hasRange)
        OutlinedButton(
          onPressed: _saving ? null : _saveOnly,
          child: _saving
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Text('Sadece Fiyatı Kaydet'),
        ),
      const SizedBox(height: 8),
      FilledButton(
        onPressed: _createRequestWithConfirmation,
        child: const Text('Bu Bilgilerle Talep Oluştur'),
      ),
    ],
  ];
}
