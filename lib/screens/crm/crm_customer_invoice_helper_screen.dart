import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/cleanza_design_tokens.dart';
import '../../models/staff_model.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

/// Müşteriye kesilecek e-Arşiv faturası için TÜRMOB Luca'ya (ya da başka bir
/// entegratöre) elle girilecek net/KDV rakamlarını hazırlar. Cleanza'nın
/// kendi entegratör API bağlantısı yok (2026-10-11) — bu, GERÇEK faturayı
/// GÖNDERMEZ, sadece doğru rakamları hesaplar. İsmail Kaya faturasında elle
/// hesaplama sırasında iki kez hata yapılması (KDV oranı yanlış satıra
/// uygulandı) bu ekranın doğrudan nedeni.
///
/// Platform komisyonu (net+KDV) `cleanza_pricing.ts`'ten kesin — ama hizmet
/// bedelinin KDV muamelesi (usta kayıtlı mükellefse pas-geçiş/%0 mi, yoksa
/// Cleanza'nın kendi gelir kalemi olarak KDV dahil mi faturalanacağı) genel
/// bir kural değil, işin ticari kurgusuna göre değişir — bu yüzden iki
/// olasılık da gösterilir, hangisinin uygulanacağına mali müşavir/muhasebe
/// karar verir.
class CrmCustomerInvoiceHelperScreen extends StatefulWidget {
  const CrmCustomerInvoiceHelperScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmCustomerInvoiceHelperScreen> createState() =>
      _CrmCustomerInvoiceHelperScreenState();
}

class _CrmCustomerInvoiceHelperScreenState
    extends State<CrmCustomerInvoiceHelperScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();
  String? _busyPaymentId;

  FirebaseFunctions get _functions =>
      FirebaseFunctions.instanceFor(region: 'us-central1');

  Future<List<Map<String, dynamic>>> _load() async {
    final result =
        await _functions.httpsCallable('listCustomerInvoiceHelperItems').call();
    final rows = (result.data as Map)['items'] as List? ?? const [];
    return [for (final r in rows) Map<String, dynamic>.from(r as Map)];
  }

  void _reload() => setState(() => _future = _load());

  Future<void> _markHandled(Map<String, dynamic> item) async {
    final noteController = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Faturalandı Olarak İşaretle'),
        content: SizedBox(
          width: 380,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Bu, GİB\'e fatura göndermez — sadece bu işin listeden '
                'kaybolmasını sağlar. Faturayı TÜRMOB/entegratörde zaten '
                'kestiğinizi onaylıyorsunuz.',
              ),
              const SizedBox(height: 12),
              TextField(
                controller: noteController,
                decoration: const InputDecoration(
                  labelText: 'Not (ör. fatura seri/sıra no) — isteğe bağlı',
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('İşaretle'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() => _busyPaymentId = item['paymentId']?.toString());
    try {
      await _functions.httpsCallable('markCustomerInvoiceHandled').call({
        'paymentId': item['paymentId'],
        'note': noteController.text.trim(),
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('İşaretlendi.')),
      );
      _reload();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'İşaretlenemedi.')),
      );
    } finally {
      if (mounted) setState(() => _busyPaymentId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewAccounting(widget.staff)) {
      return const Center(child: Text('Muhasebe görüntüleme yetkisi gerekli.'));
    }
    return Scaffold(
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Müşteri E-Fatura Yardımcısı',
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
            return Center(child: Text('Liste yüklenemedi: ${snapshot.error}'));
          }
          final items = snapshot.data ?? const [];
          if (items.isEmpty) {
            return const Center(
              child: Text('Faturalandırılacak ödeme bulunmuyor.'),
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (context, index) => _HelperCard(
              item: items[index],
              busy: _busyPaymentId == items[index]['paymentId']?.toString(),
              onMarkHandled: () => _markHandled(items[index]),
            ),
          );
        },
      ),
    );
  }
}

String _money(num value) => '${value.toStringAsFixed(2)} ₺';

class _HelperCard extends StatelessWidget {
  const _HelperCard({
    required this.item,
    required this.busy,
    required this.onMarkHandled,
  });

  final Map<String, dynamic> item;
  final bool busy;
  final VoidCallback onMarkHandled;

  @override
  Widget build(BuildContext context) {
    final amounts = Map<String, dynamic>.from(
      item['amounts'] as Map? ?? const {},
    );
    final providerAmount = (amounts['providerAmount'] as num?)?.toDouble() ?? 0;
    final platformFeeNet = (amounts['platformFeeNet'] as num?)?.toDouble() ?? 0;
    final platformFeeVat = (amounts['platformFeeVat'] as num?)?.toDouble() ?? 0;
    final customerTotal = (amounts['customerTotal'] as num?)?.toDouble() ?? 0;
    final vatRate = (amounts['vatRate'] as num?)?.toDouble() ?? 0.2;

    // Seçenek A: hizmet bedeli pas-geçiş, KDV'siz (TÜRMOB bu durumda "Vergi
    // Muafiyet Sebebi" ister — mali müşavirin onayladığı istisna kodu girilir).
    final optionANet = providerAmount;
    const optionAVat = 0.0;
    // Seçenek B: hizmet bedeli KDV dahil brüt kabul edilir (2026-10-11,
    // İsmail Kaya faturasında kullanılan yöntem).
    final optionBNet = providerAmount / (1 + vatRate);
    final optionBVat = providerAmount - optionBNet;

    final customerName = item['customerName']?.toString();
    final customerTckn = item['customerTckn']?.toString();
    final firm = item['firm'] is Map ? item['firm'] as Map : null;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              (customerName != null && customerName.trim().isNotEmpty)
                  ? customerName
                  : 'Müşteri (${item['jobId'] ?? '—'})',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            if (item['jobTitle'] != null &&
                item['jobTitle'].toString().isNotEmpty)
              Text('İş: ${item['jobTitle']}'),
            if (item['customerEmail'] != null)
              Text('E-posta: ${item['customerEmail']}'),
            if (item['customerAddress'] != null)
              Text('Adres: ${item['customerAddress']}'),
            if (firm != null) ...[
              const Text(
                'Firma adına fatura istiyor',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
              _CopyRow(label: 'Unvan', value: '${firm['title']}'),
              _CopyRow(label: 'Vergi dairesi', value: '${firm['taxOffice']}'),
              _CopyRow(label: 'Vergi no', value: '${firm['taxNumber']}'),
            ],
            if (customerTckn != null && customerTckn.isNotEmpty)
              _CopyRow(label: 'TCKN', value: customerTckn),
            const Divider(height: 24),
            Text(
              'Hizmet Bedeli (ustaya giden): ${_money(providerAmount)}',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            Padding(
              padding: const EdgeInsets.only(left: 12, top: 4),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'A) Pas-geçiş, %0 KDV → Net ${_money(optionANet)} + '
                    'KDV ${_money(optionAVat)} '
                    '(TÜRMOB "Vergi Muafiyet Sebebi" ister)',
                    style: const TextStyle(fontSize: 12, color: Colors.grey),
                  ),
                  Text(
                    'B) KDV dahil (%${(vatRate * 100).toStringAsFixed(0)}) → '
                    'Net ${_money(optionBNet)} + KDV ${_money(optionBVat)}',
                    style: const TextStyle(fontSize: 12, color: Colors.grey),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(left: 12, top: 4, bottom: 8),
              child: Text(
                'Hangi seçeneğin kullanılacağı bu işin ticari kurgusuna göre '
                'değişir — mali müşavire teyit ettirin.',
                style: TextStyle(
                  fontSize: 11,
                  fontStyle: FontStyle.italic,
                  color: CleanzaDesignTokens.warning,
                ),
              ),
            ),
            Text(
              'Platform Komisyonu: Net ${_money(platformFeeNet)} + '
              'KDV ${_money(platformFeeVat)} '
              '(%${(vatRate * 100).toStringAsFixed(0)}, kesin)',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            Text(
              'Fatura Toplamı: ${_money(customerTotal)}',
              style: Theme.of(context).textTheme.titleSmall,
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.icon(
                  onPressed: busy ? null : onMarkHandled,
                  icon: const Icon(Icons.check_circle_outline),
                  label: const Text('Faturalandı Olarak İşaretle'),
                ),
                if (busy)
                  const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _CopyRow extends StatelessWidget {
  const _CopyRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Text('$label: $value', style: const TextStyle(fontWeight: FontWeight.w600)),
        IconButton(
          icon: const Icon(Icons.copy, size: 16),
          tooltip: 'Kopyala',
          onPressed: () {
            Clipboard.setData(ClipboardData(text: value));
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text('$label kopyalandı.')),
            );
          },
        ),
      ],
    );
  }
}
