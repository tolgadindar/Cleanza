import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/cleanza_design_tokens.dart';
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
    extends State<CrmExpenseVoucherReviewsScreen>
    with SingleTickerProviderStateMixin {
  final _service = ProviderFinanceService();
  late Future<List<Map<String, dynamic>>> _pendingFuture = _service
      .listPendingReviews();
  late Future<List<Map<String, dynamic>>> _allFuture = _service
      .listAllProviderStatuses();
  late final TabController _tabs = TabController(length: 2, vsync: this);
  String? _busyProvider;

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  void _reload() => setState(() {
    _pendingFuture = _service.listPendingReviews();
    _allFuture = _service.listAllProviderStatuses();
  });

  Future<void> _decide(
    String providerId,
    String status, {
    bool acknowledgeHolderMismatch = false,
  }) async {
    setState(() => _busyProvider = providerId);
    try {
      await _service.review(
        providerId: providerId,
        status: status,
        acknowledgeHolderMismatch: acknowledgeHolderMismatch,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(switch (status) {
            'approved_for_expense_voucher' =>
              'Gider pusulası profili onaylandı.',
            'approved_for_invoice' => 'Fatura profili onaylandı.',
            _ => 'Başvuru reddedildi.',
          }),
        ),
      );
      _reload();
    } on FirebaseFunctionsException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.message ?? 'İnceleme kararı kaydedilemedi.'),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('İnceleme kararı kaydedilemedi: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _busyProvider = null);
    }
  }

  /// Approval entry point: personal accounts get the expense-voucher approval,
  /// companies the invoice approval (the review screen used to offer only the
  /// former, so a company profile could never be approved from here). A name
  /// mismatch needs an explicit confirmation.
  Future<void> _approve(Map<String, dynamic> review) async {
    final providerId = review['providerId']?.toString() ?? '';
    final personal = review['legalStatus'] == 'PERSONAL_NON_TAXPAYER';
    final status = personal
        ? 'approved_for_expense_voucher'
        : 'approved_for_invoice';
    var acknowledge = false;
    if (review['holderNameMatch'] == 'mismatch') {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Ad soyad eşleşmiyor'),
          content: const Text(
            'Ödeme profilindeki ad soyad, hesaptaki isimle eşleşmiyor. IBAN '
            'başka birine ait olabilir. Yine de onaylamak istiyor musunuz?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Vazgeç'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Yine de onayla'),
            ),
          ],
        ),
      );
      if (ok != true) return;
      acknowledge = true;
    }
    await _decide(providerId, status, acknowledgeHolderMismatch: acknowledge);
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewAccounting(widget.staff)) {
      return const Center(child: Text('Muhasebe inceleme yetkisi gerekli.'));
    }
    return Scaffold(
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Usta Ödeme/Vergi Profilleri',
        actions: [
          IconButton(onPressed: _reload, icon: const Icon(Icons.refresh)),
        ],
        bottom: TabBar(
          controller: _tabs,
          tabs: const [
            Tab(text: 'Bekleyen Başvurular'),
            Tab(text: 'Tüm Ustalar'),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabs,
        children: [_buildPendingTab(), _buildAllProvidersTab()],
      ),
    );
  }

  Widget _buildPendingTab() {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _pendingFuture,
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
                    Text(
                      'IBAN: ${review['ibanMasked'] ?? '—'}'
                      '${review['ibanBank'] != null ? '  (${review['ibanBank']})' : ''}'
                      '${review['ibanValid'] == false ? '  — GEÇERSİZ IBAN' : ''}',
                    ),
                    Text(switch (review['holderNameMatch']) {
                      'match' => 'Ad soyad hesapla eşleşiyor ✓',
                      'mismatch' => 'Ad soyad hesapla EŞLEŞMİYOR ✗',
                      _ => 'Ad soyad eşleşmesi: kontrol edilemedi',
                    }),
                    Text('Statü: ${review['legalStatus'] ?? '—'}'),
                    Text('Adres: ${review['verifiedAddress'] ?? '—'}'),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      children: [
                        FilledButton(
                          onPressed: busy ? null : () => _approve(review),
                          child: Text(
                            review['legalStatus'] == 'PERSONAL_NON_TAXPAYER'
                                ? 'Gider pusulası için onayla'
                                : 'Fatura için onayla',
                          ),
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
    );
  }

  Widget _buildAllProvidersTab() {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _allFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return const Center(child: Text('Usta listesi yüklenemedi.'));
        }
        final providers = snapshot.data ?? const [];
        if (providers.isEmpty) {
          return const Center(child: Text('Onaylı usta bulunamadı.'));
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: providers.length,
          separatorBuilder: (_, __) => const SizedBox(height: 8),
          itemBuilder: (context, index) {
            final p = providers[index];
            final reviewStatus = p['reviewStatus']?.toString() ?? 'not_started';
            final hasProfile = p['hasProfile'] == true;
            final (label, color) = switch (reviewStatus) {
              'approved_for_expense_voucher' ||
              'approved_for_invoice' => ('Onaylı', CleanzaDesignTokens.success),
              'rejected' => ('Reddedildi', CleanzaDesignTokens.error),
              'pending_accounting_review' || 'pending_document_review' => (
                'İncelemede',
                CleanzaDesignTokens.warning,
              ),
              _ when !hasProfile => (
                'Bilgi girmedi',
                CleanzaDesignTokens.error,
              ),
              _ => ('Taslak (tamamlanmadı)', CleanzaDesignTokens.warning),
            };
            return Card(
              child: ListTile(
                title: Text(p['providerName']?.toString() ?? 'Usta'),
                subtitle: Text(
                  '${p['providerEmail'] ?? ''}${p['ibanMasked'] != null ? ' • IBAN: ${p['ibanMasked']}' : ''}',
                ),
                trailing: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: color.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: color.withValues(alpha: 0.4)),
                  ),
                  child: Text(
                    label,
                    style: TextStyle(color: color, fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }
}
