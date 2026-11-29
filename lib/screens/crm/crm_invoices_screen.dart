import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/cleanza_design_tokens.dart';
import '../../models/staff_model.dart';
import '../../services/expense_voucher_pdf_service.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

/// CRM "Faturalar": every real job whose payout has already left the
/// platform (`payments.state == provider_release_approved`), split into
/// kesilecek (no belge / gider pusulası henüz issued değil) ve kesilmiş.
/// Para serbest bırakma artık belge beklemiyor (owner kararı, 2026-10-07) —
/// bu ekran, pusulasız kalan ödemeleri muhasebenin takip edebileceği tek yer.
/// `listPayoutDocuments` callable'ından gelir: `expenseVouchersPrivate` ve
/// `payments` istemciden okunamaz.
///
/// 2026-10-11: salt-okunur takipten, uçtan uca aksiyon alınabilir bir
/// ekrana geçti — "Pusula Oluştur" (createExpenseVoucher), "Onayla ve Kes"
/// (draft->accounting_review->approved->issued zincirini tek adımda yürütür)
/// ve "Yazdır" (getExpenseVoucherPrintDocument + ExpenseVoucherPdfService).
/// Stopaj oranı burada ASLA varsayılan/hardcode değildir — her pusulada
/// muhasebe tarafından elle girilir (VUK kaynakları birbiriyle çelişiyor,
/// doğru oranı mükellefin durumuna göre mali müşavir teyit etmeli).
bool _isIssued(Map<String, dynamic> item) =>
    item['tracked'] == true && item['issued'] == true;

class CrmInvoicesScreen extends StatefulWidget {
  const CrmInvoicesScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmInvoicesScreen> createState() => _CrmInvoicesScreenState();
}

class _CrmInvoicesScreenState extends State<CrmInvoicesScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs = TabController(length: 2, vsync: this);
  late Future<List<Map<String, dynamic>>> _future = _load();
  String? _busyPaymentId;

  FirebaseFunctions get _functions =>
      FirebaseFunctions.instanceFor(region: 'us-central1');

  Future<List<Map<String, dynamic>>> _load() async {
    final result = await _functions.httpsCallable('listPayoutDocuments').call();
    final rows = (result.data as Map)['items'] as List? ?? const [];
    return [for (final r in rows) Map<String, dynamic>.from(r as Map)];
  }

  void _reload() => setState(() => _future = _load());

  static String _money(dynamic minor) {
    final value = (minor is num ? minor.toDouble() : 0) / 100;
    return '${value.toStringAsFixed(2)} ₺';
  }

  static String _when(dynamic ms) {
    if (ms is! num) return '—';
    final d = DateTime.fromMillisecondsSinceEpoch(ms.toInt());
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(d.day)}.${two(d.month)}.${d.year} ${two(d.hour)}:${two(d.minute)}';
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _createVoucher(Map<String, dynamic> item) async {
    final descriptionController = TextEditingController(
      text: item['jobTitle']?.toString() ?? '',
    );
    final rateController = TextEditingController();
    final codeController = TextEditingController(text: 'GELIR_VERGISI_STOPAJI');
    DateTime completionDate = item['serviceCompletedAtMs'] is num
        ? DateTime.fromMillisecondsSinceEpoch(
            (item['serviceCompletedAtMs'] as num).toInt(),
          )
        : DateTime.now();

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Gider Pusulası Oluştur'),
          content: SizedBox(
            width: 420,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Usta: ${item['providerName'] ?? item['providerId']}',
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  Text('Brüt tutar: ${_money(item['grossMinor'])}'),
                  const SizedBox(height: 12),
                  TextField(
                    controller: descriptionController,
                    decoration: const InputDecoration(
                      labelText: 'Hizmet tanımı *',
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Hizmet tamamlanma tarihi: '
                          '${completionDate.day.toString().padLeft(2, '0')}.'
                          '${completionDate.month.toString().padLeft(2, '0')}.'
                          '${completionDate.year}',
                        ),
                      ),
                      TextButton(
                        onPressed: () async {
                          final picked = await showDatePicker(
                            context: ctx,
                            initialDate: completionDate,
                            firstDate: DateTime(2020),
                            lastDate: DateTime.now(),
                          );
                          if (picked != null) {
                            setDialogState(() => completionDate = picked);
                          }
                        },
                        child: const Text('Değiştir'),
                      ),
                    ],
                  ),
                  const Padding(
                    padding: EdgeInsets.only(bottom: 8),
                    child: Text(
                      'Yasal son düzenleme tarihi: bu tarihten 7 gün sonra. '
                      'Süre geçerse pusula "kesildi" olarak işaretlenemez.',
                      style: TextStyle(fontSize: 11, color: Colors.grey),
                    ),
                  ),
                  TextField(
                    controller: codeController,
                    decoration: const InputDecoration(
                      labelText: 'Kesinti türü (ör. GELIR_VERGISI_STOPAJI)',
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: rateController,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    decoration: const InputDecoration(
                      labelText: 'Stopaj oranı (%) *',
                      hintText: 'Örn: 10',
                    ),
                  ),
                  const Padding(
                    padding: EdgeInsets.only(top: 4),
                    child: Text(
                      'Varsayılan bir oran YOKTUR — ustanın vergi statüsüne '
                      'göre doğru oranı mali müşavirinizden teyit edip girin.',
                      style: TextStyle(fontSize: 11, color: Colors.red),
                    ),
                  ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Vazgeç'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Oluştur'),
            ),
          ],
        ),
      ),
    );
    if (confirmed != true) return;

    final rate = double.tryParse(rateController.text.replaceAll(',', '.'));
    if (rate == null || rate < 0 || rate > 100) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Geçerli bir stopaj oranı (%) girin.')),
      );
      return;
    }
    if (descriptionController.text.trim().isEmpty) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Hizmet tanımı zorunludur.')),
      );
      return;
    }

    setState(() => _busyPaymentId = item['paymentId']?.toString());
    try {
      await _functions.httpsCallable('createExpenseVoucher').call({
        'providerId': item['providerId'],
        'jobId': item['jobId'],
        'paymentId': item['paymentId'],
        'description': descriptionController.text.trim(),
        'grossMinor': item['grossMinor'],
        'taxComponents': [
          {
            'code': codeController.text.trim(),
            'rateBasisPoints': (rate * 100).round(),
          },
        ],
        'serviceCompletionAtMs': completionDate.millisecondsSinceEpoch,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Gider pusulası oluşturuldu (taslak).')),
      );
      _reload();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'Oluşturulamadı.')),
      );
    } finally {
      if (mounted) setState(() => _busyPaymentId = null);
    }
  }

  Future<void> _approveAndIssue(Map<String, dynamic> item) async {
    final voucherId = item['voucherId']?.toString();
    if (voucherId == null || voucherId.isEmpty) return;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Onayla ve Kes'),
        content: const Text(
          'Pusula "kesildi" durumuna alınacak. Bu, yasal 7 günlük süre '
          'içindeyse yapılabilir; süre geçtiyse işlem reddedilir. Devam '
          'edilsin mi?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Onayla ve Kes'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() => _busyPaymentId = item['paymentId']?.toString());
    try {
      final advance = _functions.httpsCallable('advanceExpenseVoucher');
      // draft -> accounting_review -> approved -> issued zincirini tek
      // staff aksiyonunda yürütüyoruz; her adım kendi denetimini yapıyor
      // (assertVoucherTransition), burada sadece sırayla çağırıyoruz.
      for (final next in ['accounting_review', 'approved', 'issued']) {
        await advance.call({'voucherId': voucherId, 'state': next});
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Gider pusulası kesildi.')),
      );
      _reload();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'İşlem tamamlanamadı.')),
      );
    } finally {
      if (mounted) setState(() => _busyPaymentId = null);
    }
  }

  Future<void> _printVoucher(Map<String, dynamic> item) async {
    final voucherId = item['voucherId']?.toString();
    if (voucherId == null || voucherId.isEmpty) return;
    setState(() => _busyPaymentId = item['paymentId']?.toString());
    try {
      final result = await _functions
          .httpsCallable('getExpenseVoucherPrintDocument')
          .call({'voucherId': voucherId});
      final document = Map<String, dynamic>.from(
        (result.data as Map)['document'] as Map,
      );
      await ExpenseVoucherPdfService.printVoucher(document);
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message ?? 'Belge yazdırılamadı.')),
      );
    } finally {
      if (mounted) setState(() => _busyPaymentId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewPayments(widget.staff)) {
      return const Center(child: Text('Ödeme görüntüleme yetkisi gerekli.'));
    }
    return Scaffold(
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Faturalar',
        actions: [
          IconButton(onPressed: _reload, icon: const Icon(Icons.refresh)),
        ],
        bottom: TabBar(
          controller: _tabs,
          tabs: const [
            Tab(text: 'Kesilecek'),
            Tab(text: 'Kesilmiş'),
          ],
        ),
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
          final pending = items.where((it) => !_isIssued(it)).toList();
          final issued = items.where((it) => _isIssued(it)).toList();
          return TabBarView(
            controller: _tabs,
            children: [
              _buildList(pending, emptyText: 'Kesilecek belge yok.'),
              _buildList(issued, emptyText: 'Henüz kesilmiş belge yok.'),
            ],
          );
        },
      ),
    );
  }

  Widget _buildList(
    List<Map<String, dynamic>> items, {
    required String emptyText,
  }) {
    if (items.isEmpty) {
      return Center(child: Text(emptyText));
    }
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: items.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (context, index) => _InvoiceCard(
        item: items[index],
        money: _money,
        when: _when,
        busy: _busyPaymentId == items[index]['paymentId']?.toString(),
        onCreateVoucher: () => _createVoucher(items[index]),
        onApproveAndIssue: () => _approveAndIssue(items[index]),
        onPrint: () => _printVoucher(items[index]),
      ),
    );
  }
}

class _InvoiceCard extends StatelessWidget {
  const _InvoiceCard({
    required this.item,
    required this.money,
    required this.when,
    required this.busy,
    required this.onCreateVoucher,
    required this.onApproveAndIssue,
    required this.onPrint,
  });

  final Map<String, dynamic> item;
  final String Function(dynamic) money;
  final String Function(dynamic) when;
  final bool busy;
  final VoidCallback onCreateVoucher;
  final VoidCallback onApproveAndIssue;
  final VoidCallback onPrint;

  @override
  Widget build(BuildContext context) {
    final tracked = item['tracked'] == true;
    final docType = item['docType'] == 'fatura' ? 'Fatura' : 'Gider Pusulası';
    final issued = _isIssued(item);
    final voucherState = item['voucherState']?.toString();
    final hasVoucher = voucherState != null && voucherState != 'eksik';
    final (statusLabel, statusColor) = issued
        ? ('Kesildi', CleanzaDesignTokens.success)
        : tracked
            ? ('Kesilecek', CleanzaDesignTokens.warning)
            : ('Uygulamada takip edilmiyor', AppTheme.secondaryGrey);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Text(
                    item['providerName']?.toString().trim().isNotEmpty == true
                        ? item['providerName'].toString()
                        : 'Usta (${item['providerId'] ?? '—'})',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: statusColor.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: statusColor.withValues(alpha: 0.4)),
                  ),
                  child: Text(
                    statusLabel,
                    style: TextStyle(
                      color: statusColor,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Text('Belge türü: $docType'),
            if (item['jobTitle'] != null &&
                item['jobTitle'].toString().isNotEmpty)
              Text('İş: ${item['jobTitle']}'),
            Text('Net ödenen: ${money(item['netPayableMinor'])}'),
            if (item['grossMinor'] != null)
              Text('Brüt: ${money(item['grossMinor'])}'),
            Text('Para çıkışı: ${when(item['releasedAtMs'])}'),
            if (!tracked)
              const Padding(
                padding: EdgeInsets.only(top: 6),
                child: Text(
                  'Bu usta kurumsal/vergi mükellefi — faturayı kendisi keser, '
                  'uygulama içinde durumu izlenmiyor.',
                  style: TextStyle(fontStyle: FontStyle.italic),
                ),
              ),
            if (tracked) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  if (!hasVoucher)
                    FilledButton.icon(
                      onPressed: busy ? null : onCreateVoucher,
                      icon: const Icon(Icons.note_add_outlined),
                      label: const Text('Pusula Oluştur'),
                    ),
                  if (hasVoucher && !issued)
                    FilledButton.icon(
                      onPressed: busy ? null : onApproveAndIssue,
                      icon: const Icon(Icons.task_alt_outlined),
                      label: const Text('Onayla ve Kes'),
                    ),
                  if (issued)
                    OutlinedButton.icon(
                      onPressed: busy ? null : onPrint,
                      icon: const Icon(Icons.print_outlined),
                      label: const Text('Yazdır'),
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
          ],
        ),
      ),
    );
  }
}
