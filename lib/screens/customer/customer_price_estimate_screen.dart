import 'package:flutter/material.dart';

import '../../services/pricing_service.dart';

class CustomerPriceEstimateScreen extends StatefulWidget {
  const CustomerPriceEstimateScreen({
    super.key,
    required this.category,
    required this.city,
    this.district,
    this.isLargeUncertain = false,
    this.testRunId,
  });

  final String category;
  final String city;
  final String? district;
  final bool isLargeUncertain;
  final String? testRunId;

  @override
  State<CustomerPriceEstimateScreen> createState() =>
      _CustomerPriceEstimateScreenState();
}

class _CustomerPriceEstimateScreenState
    extends State<CustomerPriceEstimateScreen> {
  final _service = PricingService();
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _estimate;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await _service.getCustomerPriceEstimate({
        'category': widget.category,
        'city': widget.city,
        if (widget.district != null) 'district': widget.district,
        'isLargeUncertain': widget.isLargeUncertain,
        'environment': 'sandbox',
        if (widget.testRunId != null) 'testRunId': widget.testRunId,
        'requiresPhotoReview': widget.isLargeUncertain,
      });
      setState(() {
        _estimate = data;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Tahmin alınamadı.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Tahmini fiyat')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _estimate?['estimatedRangeText']?.toString() ?? '—',
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  const SizedBox(height: 16),
                  Text(_estimate?['estimateExplanation']?.toString() ?? ''),
                  const SizedBox(height: 12),
                  ...List<Widget>.from(
                    ((_estimate?['exclusions'] as List?) ?? []).map(
                      (e) => Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Text('• $e'),
                      ),
                    ),
                  ),
                  if (widget.isLargeUncertain) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Bu iş kapsamı geniş veya belirsiz olabilir; keşif veya '
                      'fotoğraf incelemesi sonrası net fiyat belirlenir.',
                      style: TextStyle(fontWeight: FontWeight.w600),
                    ),
                  ],
                  const Spacer(),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Devam et'),
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
