import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../services/customer_integrity_service.dart';
import 'customer_price_research_screen.dart';

class CustomerPriceEstimatesHistoryScreen extends StatefulWidget {
  const CustomerPriceEstimatesHistoryScreen({super.key});

  @override
  State<CustomerPriceEstimatesHistoryScreen> createState() =>
      _CustomerPriceEstimatesHistoryScreenState();
}

class _CustomerPriceEstimatesHistoryScreenState
    extends State<CustomerPriceEstimatesHistoryScreen> {
  final _service = CustomerIntegrityService();
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _items = [];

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
      final items = await _service.listPriceEstimates();
      setState(() {
        _items = items;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Geçmiş yüklenemedi.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(title: const Text('Fiyat Araştırmalarım')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : _items.isEmpty
          ? const Center(child: Text('Henüz kayıtlı fiyat araştırmanız yok.'))
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: _items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (context, index) {
                final item = _items[index];
                final id =
                    item['estimateId']?.toString() ??
                    item['id']?.toString() ??
                    '';
                final title = item['categoryName']?.toString() ?? 'Tahmin';
                final range = '₺${item['minTry']} – ₺${item['maxTry']}';
                return ListTile(
                  tileColor: AppTheme.surfaceOlive,
                  title: Text(
                    title,
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                  subtitle: Text(
                    range,
                    style: const TextStyle(color: AppTheme.secondaryGrey),
                  ),
                  trailing: const Icon(
                    Icons.chevron_right,
                    color: AppTheme.textCream,
                  ),
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) =>
                          CustomerPriceResearchScreen(savedEstimateId: id),
                    ),
                  ),
                );
              },
            ),
    );
  }
}
