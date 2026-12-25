import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../features/products/product_marketplace_models.dart';
import '../../features/products/widgets/product_ui.dart';
import '../../models/staff_model.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';

const _monthNames = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

String _two(int n) => n.toString().padLeft(2, '0');

/// The running month and the eleven before it, newest first, as "2026-12".
List<String> commissionMonths(DateTime now) => List.generate(12, (i) {
      final d = DateTime(now.year, now.month - i);
      return '${d.year}-${_two(d.month)}';
    });

String commissionMonthLabel(String month) {
  final parts = month.split('-');
  return '${_monthNames[int.parse(parts[1]) - 1]} ${parts[0]}';
}

double _num(Object? v) => v is num ? v.toDouble() : 0;

/// Ürün satışlarının Cleanza komisyonu: ay + usta başına tek fatura. Fatura
/// burada kesilmez; tutarlar sunucudaki ödeme kaydından gelir
/// (`listCommissionInvoices`), kesildiği `markCommissionInvoice` ile işaretlenir.
class CrmCommissionInvoicesScreen extends StatefulWidget {
  const CrmCommissionInvoicesScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmCommissionInvoicesScreen> createState() => _CrmCommissionInvoicesScreenState();
}

class _CrmCommissionInvoicesScreenState extends State<CrmCommissionInvoicesScreen> {
  final List<String> _months = commissionMonths(DateTime.now());
  // Last month is the one waiting to be billed.
  late String _month = _months[1];
  bool _includeTest = false;
  Future<List<Map<String, dynamic>>>? _rows;

  FirebaseFunctions get _functions => FirebaseFunctions.instanceFor(region: 'us-central1');

  Future<List<Map<String, dynamic>>> _load() async {
    final result = await _functions.httpsCallable('listCommissionInvoices').call({
      'month': _month,
      'includeTest': _includeTest,
    });
    final rows = (result.data as Map)['rows'] as List? ?? const [];
    return [for (final r in rows) Map<String, dynamic>.from(r as Map)];
  }

  void _reload() => setState(() => _rows = _load());

  Future<void> _mark(Map<String, dynamic> row) async {
    final number = TextEditingController();
    var date = DateTime.now();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Komisyon faturası kesildi'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('${row['providerName']} · ${commissionMonthLabel(_month)} · ${formatTry(_num(row['total']))}'),
              const SizedBox(height: 12),
              TextField(controller: number, decoration: const InputDecoration(labelText: 'Fatura numarası')),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: () async {
                  final picked = await showDatePicker(
                    context: ctx,
                    initialDate: date,
                    firstDate: DateTime(2026),
                    lastDate: DateTime.now(),
                  );
                  if (picked != null) setLocal(() => date = picked);
                },
                child: Text('Fatura tarihi: ${_two(date.day)}.${_two(date.month)}.${date.year}'),
              ),
              const SizedBox(height: 8),
              const Text('Bu işaret geri alınamaz.'),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('İşaretle')),
          ],
        ),
      ),
    );
    if (confirmed != true) return;
    try {
      await _functions.httpsCallable('markCommissionInvoice').call({
        'month': _month,
        'providerId': row['providerId'],
        'invoiceNo': number.text.trim(),
        'invoiceDate': '${date.year}-${_two(date.month)}-${_two(date.day)}',
        'includeTest': _includeTest,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('İşaretlendi.')));
      _reload();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message ?? 'İşaretlenemedi.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canViewAccounting(widget.staff)) {
      return const Center(child: Text('Muhasebe görüntüleme yetkisi gerekli.'));
    }
    _rows ??= _load();
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Komisyon Faturaları',
        actions: [IconButton(onPressed: _reload, icon: const Icon(Icons.refresh))],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          mutedText('Ürün satışlarının Cleanza komisyonu, ustaya ayda tek fatura. '
              'Yalnız tamamlanmış ve iade edilmemiş siparişler sayılır.'),
          const SizedBox(height: 8),
          Wrap(
            spacing: 16,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              DropdownButton<String>(
                value: _month,
                dropdownColor: AppTheme.backgroundOlive,
                style: TextStyle(color: AppTheme.textCream),
                items: [
                  for (final m in _months) DropdownMenuItem(value: m, child: Text(commissionMonthLabel(m))),
                ],
                onChanged: (m) {
                  if (m == null) return;
                  _month = m;
                  _reload();
                },
              ),
              FilterChip(
                label: const Text('Test kayıtları'),
                selected: _includeTest,
                onSelected: (v) {
                  _includeTest = v;
                  _reload();
                },
              ),
            ],
          ),
          const SizedBox(height: 12),
          FutureBuilder<List<Map<String, dynamic>>>(
            future: _rows,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snap.hasError) {
                final e = snap.error;
                return mutedText(e is FirebaseFunctionsException ? (e.message ?? 'Liste okunamadı.') : 'Liste okunamadı.');
              }
              final rows = snap.data!;
              if (rows.isEmpty) return mutedText('Bu ayda faturalanacak ürün siparişi yok.');
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final row in rows) ...[
                    CommissionInvoiceCard(
                      row: row,
                      // The month must be over, or later sales would stay unbilled.
                      onMark: _month == _months.first ? null : () => _mark(row),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

/// One usta's commission for one month. [onMark] is null while the month runs.
class CommissionInvoiceCard extends StatelessWidget {
  const CommissionInvoiceCard({super.key, required this.row, required this.onMark});

  final Map<String, dynamic> row;
  final VoidCallback? onMark;

  List<Map<String, dynamic>> get _orders =>
      [for (final o in (row['orders'] as List? ?? const [])) Map<String, dynamic>.from(o as Map)];

  String get _copyText => [
        'Unvan: ${row['title'] ?? ''}',
        'VKN/TCKN: ${row['taxNumber'] ?? ''}',
        'Vergi dairesi: ${row['taxOffice'] ?? ''}',
        'Komisyon (KDV hariç): ${_num(row['net']).toStringAsFixed(2)} TL',
        'KDV: ${_num(row['vat']).toStringAsFixed(2)} TL',
        'Toplam: ${_num(row['total']).toStringAsFixed(2)} TL',
      ].join('\n');

  @override
  Widget build(BuildContext context) {
    final issued = row['issued'] as Map?;
    final orders = _orders;
    final cream = TextStyle(color: AppTheme.textCream);
    final changed = issued != null && (_num(issued['total']) - _num(row['total'])).abs() > 0.005;
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText('${row['providerName'] ?? 'Usta'}'),
          const SizedBox(height: 4),
          mutedText('${row['title'] ?? ''}'),
          mutedText('VKN/TCKN: ${row['taxNumber'] ?? '—'} · Vergi dairesi: ${row['taxOffice'] ?? '—'}'),
          const SizedBox(height: 8),
          Text('Komisyon (KDV hariç): ${formatTry(_num(row['net']))}', style: cream),
          Text('KDV: ${formatTry(_num(row['vat']))}', style: cream),
          Text(
            'Toplam: ${formatTry(_num(row['total']))}',
            style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800),
          ),
          // The card paints its own background; the tile needs a Material above it.
          Material(
            type: MaterialType.transparency,
            child: ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: Text('${orders.length} sipariş', style: cream),
              children: [
                for (final o in orders)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: mutedText(
                        '${formatDateTimeTr(DateTime.fromMillisecondsSinceEpoch(_num(o['completedAtMs']).toInt()))} · '
                        '${o['title']} · ${formatTry(_num(o['net']) + _num(o['vat']))}',
                      ),
                    ),
                  ),
              ],
            ),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () => Clipboard.setData(ClipboardData(text: _copyText)),
              icon: const Icon(Icons.copy_all),
              label: const Text('Fatura bilgilerini kopyala'),
            ),
          ),
          if (issued != null) ...[
            Text('Kesildi: ${issued['invoiceNo']} · ${issued['invoiceDate']}', style: cream),
            if (changed)
              Text(
                'İşaretlendikten sonra tutar değişti (kesilen: ${formatTry(_num(issued['total']))}).',
                style: TextStyle(color: CleanzaColors.error),
              ),
          ] else if (onMark != null)
            FilledButton(onPressed: onMark, child: const Text('Kesildi olarak işaretle'))
          else
            mutedText('Ay bitince işaretlenebilir.'),
        ],
      ),
    );
  }
}
