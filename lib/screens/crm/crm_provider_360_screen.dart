import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../features/products/screens/seller_products_screen.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';
import 'widgets/crm_provider_account_actions.dart';
import 'widgets/crm_provider_area_card.dart';

class CrmProvider360Screen extends StatefulWidget {
  const CrmProvider360Screen({
    super.key,
    required this.staff,
    required this.providerId,
    this.initialName,
  });

  final StaffModel staff;
  final String providerId;
  final String? initialName;

  @override
  State<CrmProvider360Screen> createState() => _CrmProvider360ScreenState();
}

class _CrmProvider360ScreenState extends State<CrmProvider360Screen> {
  final _service = CrmWorkspaceService();
  Future<Map<String, dynamic>>? _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = _service.getProvider360(
        providerId: widget.providerId,
        testRunId: widget.staff.testRunId,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: widget.initialName ?? 'Usta 360',
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            );
          }
          if (snapshot.hasError) {
            return CrmQueryErrorCard(
              queryName: 'Usta 360',
              error: snapshot.error!,
              onRetry: _reload,
            );
          }
          final data = snapshot.data ?? {};
          final districts = (data['serviceDistricts'] as List? ?? [])
              .map((e) => e.toString())
              .join(', ');
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                data['displayName']?.toString() ?? '—',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                ),
              ),
              Text(
                '${data['maskedPhone'] ?? ''} • ${data['maskedEmail'] ?? ''}',
                style: TextStyle(color: AppTheme.secondaryGrey),
              ),
              const SizedBox(height: 12),
              _row('Onay', data['approvalStatus']),
              _row('Askı', data['suspensionStatus']),
              _row('Kategori', data['primaryCategory']),
              _row('Şehir', data['serviceCity']),
              _row('İlçeler', districts),
              if (CrmPermissionGuard.canReviewProviderCapabilities(
                widget.staff,
              ))
                CrmProviderAreaCard(
                  providerId: widget.providerId,
                  city: data['serviceCity']?.toString(),
                  districts: [
                    for (final d in data['serviceDistricts'] as List? ?? [])
                      '$d',
                  ],
                  approved: data['approvalStatus'] == 'approved',
                  onChanged: _reload,
                ),
              _row('Seviye', data['providerTier']),
              _row('Puan', data['rating']),
              _row(
                'Müsaitlik',
                data['availableNow'] == true ? 'Müsait' : 'Meşgul',
              ),
              _row(
                'Acil yetkin',
                data['emergencyCapable'] == true ? 'Evet' : 'Hayır',
              ),
              _row('Aktif iş', data['activeJobCount']),
              _row('Kapasite', data['capacityRemaining']),
              _row('Belge durumu', data['documentReviewStatus']),
              _row('Finans uygunluğu', data['financeEligibilityStatus']),
              _row(
                'Fatura',
                data['invoiceCapability'] == true ? 'Evet' : 'Hayır',
              ),
              _row(
                'Gider pusulası',
                data['expenseVoucherEligible'] == true ? 'Evet' : 'Hayır',
              ),
              const SizedBox(height: 12),
              // Ürün + Montaj: usta fotoğraf/fiyatı WhatsApp'tan gönderir, ekip
              // girer (sunucu providers.approve + satıcı uygunluğu doğrular).
              if (widget.staff.hasPermission('providers.approve'))
                Align(
                  alignment: Alignment.centerLeft,
                  child: OutlinedButton.icon(
                    key: const Key('crm-provider-products-on-behalf'),
                    onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                      builder: (_) => StaffSellerProductsScreen(
                        providerId: widget.providerId,
                        providerName: data['displayName']?.toString(),
                      ),
                    )),
                    icon: const Icon(Icons.inventory_2_outlined),
                    label: const Text('Ürünlerini yönet (usta adına)'),
                  ),
                ),
              CrmProviderAccountActions(
                staff: widget.staff,
                providerId: widget.providerId,
                approvalStatus: data['approvalStatus']?.toString(),
                suspensionStatus: data['suspensionStatus']?.toString(),
                onChanged: _reload,
                onDeleted: () => Navigator.of(context).pop(true),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _row(String label, dynamic value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          SizedBox(
            width: 140,
            child: Text(label, style: TextStyle(color: AppTheme.secondaryGrey)),
          ),
          Expanded(
            child: Text('$value', style: TextStyle(color: AppTheme.textCream)),
          ),
        ],
      ),
    );
  }
}
