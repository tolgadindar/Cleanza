import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../models/staff_model.dart';
import '../../services/provider_finance_service.dart';

class CrmExpenseVoucherReviewsScreen extends StatefulWidget {
  const CrmExpenseVoucherReviewsScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmExpenseVoucherReviewsScreen> createState() =>
      _CrmExpenseVoucherReviewsScreenState();
}

class _CrmExpenseVoucherReviewsScreenState
    extends State<CrmExpenseVoucherReviewsScreen> {
  final _service = ProviderFinanceService();
  late Future<List<Map<String, dynamic>>> _future = _service
      .listPendingReviews();
  String? _busyProvider;

  void _reload() => setState(() => _future = _service.listPendingReviews());

  Future<void> _decide(String providerId, String status) async {
    setState(() => _busyProvider = providerId);
    try {
      await _service.review(providerId: providerId, status: status);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            status == 'approved_for_expense_voucher'
                ? 'Gider pusulası profili onaylandı.'
                : 'Başvuru reddedildi.',
          ),
        ),
      );
      _reload();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('İnceleme kararı kaydedilemedi.')),
        );
      }
    } finally {
      if (mounted) setState(() => _busyProvider = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewAccounting(widget.staff)) {
      return const Center(child: Text('Muhasebe inceleme yetkisi gerekli.'));
    }
    return Scaffold(
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Gider Pusulası Başvuruları',
        actions: [
          IconButton(onPressed: _reload, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return const Center(child: Text('Başvurular yüklenemedi.'));
          }
          final reviews = snapshot.data ?? const [];
          if (reviews.isEmpty) {
            return const Center(
              child: Text('Bekleyen gider pusulası başvurusu yok.'),
            );
          }
          return ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: reviews.length,
            itemBuilder: (context, index) {
              final review = reviews[index];
              final providerId = review['providerId']?.toString() ?? '';
              final busy = _busyProvider == providerId;
              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        review['providerName']?.toString() ?? 'Usta',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      const SizedBox(height: 8),
                      Text(review['providerEmail']?.toString() ?? ''),
                      Text('Telefon: ${review['phoneNumber'] ?? '—'}'),
                      Text('Kimlik: ${review['identityNumberMasked'] ?? '—'}'),
                      Text('IBAN: ${review['ibanMasked'] ?? '—'}'),
                      Text('Adres: ${review['verifiedAddress'] ?? '—'}'),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        children: [
                          FilledButton(
                            onPressed: busy
                                ? null
                                : () => _decide(
                                    providerId,
                                    'approved_for_expense_voucher',
                                  ),
                            child: const Text('Gider pusulası için onayla'),
                          ),
                          OutlinedButton(
                            onPressed: busy
                                ? null
                                : () => _decide(providerId, 'rejected'),
                            child: const Text('Reddet'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
