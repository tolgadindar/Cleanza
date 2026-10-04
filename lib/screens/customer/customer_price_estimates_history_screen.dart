import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/customer_integrity_service.dart';
import '../../services/price_research_service.dart';
import 'customer_price_research_detail_screen.dart';
import 'customer_price_research_screen.dart';

class CustomerPriceEstimatesHistoryScreen extends StatefulWidget {
  const CustomerPriceEstimatesHistoryScreen({super.key});

  @override
  State<CustomerPriceEstimatesHistoryScreen> createState() =>
      _CustomerPriceEstimatesHistoryScreenState();
}

class _CustomerPriceEstimatesHistoryScreenState
    extends State<CustomerPriceEstimatesHistoryScreen> {
  final _legacyService = CustomerIntegrityService();
  final _priceResearch = PriceResearchService();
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
      final research = await _priceResearch.list();
      final legacy = await _legacyService.listPriceEstimates();
      setState(() {
        _items = [
          ...research.map(
            (item) => {
              ...item,
              'kind': 'price_research',
              'title': item['categoryName']?.toString() ?? 'Fiyat araştırması',
              'subtitle': item['publicLocation']?.toString() ?? '',
              'requestId': item['requestId'] ?? item['id'],
            },
          ),
          ...legacy.map(
            (item) => {
              ...item,
              'kind': 'legacy_estimate',
              'title': item['categoryName']?.toString() ?? 'Tahmin',
              'subtitle': '₺${item['minTry']} – ₺${item['maxTry']}',
            },
          ),
        ];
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Fiyat Araştırmalarım',
      ),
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
                final kind = item['kind']?.toString() ?? 'legacy_estimate';
                final title = item['title']?.toString() ?? 'Kayıt';
                final subtitle = item['subtitle']?.toString() ?? '';
                return ListTile(
                  tileColor: AppTheme.surfaceOlive,
                  title: Text(
                    title,
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                  subtitle: Text(
                    subtitle,
                    style: TextStyle(color: AppTheme.secondaryGrey),
                  ),
                  trailing: Icon(
                    Icons.chevron_right,
                    color: AppTheme.textCream,
                  ),
                  onTap: () {
                    if (kind == 'price_research') {
                      final id =
                          item['requestId']?.toString() ??
                          item['id']?.toString() ??
                          '';
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              CustomerPriceResearchDetailScreen(requestId: id),
                        ),
                      );
                      return;
                    }
                    final id =
                        item['estimateId']?.toString() ??
                        item['id']?.toString() ??
                        '';
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) =>
                            CustomerPriceResearchScreen(savedEstimateId: id),
                      ),
                    );
                  },
                );
              },
            ),
    );
  }
}
