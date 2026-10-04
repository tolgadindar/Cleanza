import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../features/job_create/job_intake_wizard_screen.dart';
import '../../services/customer_integrity_service.dart';
import '../../services/pricing_service.dart';
import '../../widgets/guide/category_picker_sheet.dart';
import 'customer_price_estimates_history_screen.dart';

/// Phase 20 P1 — Price-research-only flow (no automatic job creation).
class CustomerPriceResearchScreen extends StatefulWidget {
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
  State<CustomerPriceResearchScreen> createState() =>
      _CustomerPriceResearchScreenState();
}

class _CustomerPriceResearchScreenState
    extends State<CustomerPriceResearchScreen> {
  final _pricing = PricingService();
  final _integrity = CustomerIntegrityService();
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
          'estimatedRangeText': '₺${saved['minTry']} – ₺${saved['maxTry']}',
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
        'environment': 'sandbox',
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

  Future<void> _saveOnly() async {
    if (_estimate == null) return;
    setState(() => _saving = true);
    try {
      final id = await _integrity.savePriceEstimate(
        estimate: {
          ..._estimate!,
          'nonBindingWarning': _nonBinding,
          'minTry': _estimate!['minTry'] ?? _estimate!['min'],
          'maxTry': _estimate!['maxTry'] ?? _estimate!['max'],
        },
        input: {
          'categoryName': _categoryCtrl.text.trim(),
          'city': _cityCtrl.text.trim(),
          'district': _districtCtrl.text.trim(),
          'scopeLabel': _scopeCtrl.text.trim(),
          'urgency': _urgency,
        },
        estimateId: _savedEstimateId,
        testRunId: widget.testRunId,
      );
      if (!mounted) return;
      setState(() {
        _savedEstimateId = id;
        _saving = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Fiyat tahmini kaydedildi.')),
      );
    } catch (e) {
      setState(() => _saving = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              SafeUserError.messageFor(
                e,
                fallback: SafeUserError.generalActionFailure,
              ),
            ),
          ),
        );
      }
    }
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
        children: [
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                _error!,
                style: const TextStyle(color: Colors.orange),
              ),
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
            decoration: const InputDecoration(
              labelText: 'Aciliyet (isteğe bağlı)',
            ),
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
              _estimate?['estimatedRangeText']?.toString() ?? '—',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                color: AppTheme.accentMustard,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Güven: ${_estimate?['confidence'] ?? _estimate?['estimateConfidence'] ?? 'orta'}',
              style: TextStyle(color: AppTheme.secondaryGrey),
            ),
            const SizedBox(height: 8),
            Text(_estimate?['estimateExplanation']?.toString() ?? ''),
            const SizedBox(height: 8),
            Text(
              _nonBinding,
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: AppTheme.textCream,
              ),
            ),
            if (_estimate?['validUntil'] != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text('Geçerlilik: ${_estimate!['validUntil']}'),
              ),
            const SizedBox(height: 24),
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
        ],
      ),
    );
  }
}
