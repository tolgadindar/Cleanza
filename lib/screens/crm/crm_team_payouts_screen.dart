import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/pricing/tl_amount.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';

/// CRM: "Ekip Hakedişleri". The customer's payment for a Cleanza Ekibi job is
/// paid out to the team leader's account; this screen records how that amount
/// is shared with the team members and whether each private bank transfer was
/// made. It does not move money (functions/src/admin/team_payout_shares.ts).
class CrmTeamPayoutsScreen extends StatefulWidget {
  const CrmTeamPayoutsScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmTeamPayoutsScreen> createState() => _CrmTeamPayoutsScreenState();
}

class _CrmTeamPayoutsScreenState extends State<CrmTeamPayoutsScreen> {
  late Future<Map<String, dynamic>> _future = _load();
  bool _busy = false;

  FirebaseFunctions get _functions =>
      FirebaseFunctions.instanceFor(region: 'us-central1');

  Future<Map<String, dynamic>> _load() async {
    final result = await _functions
        .httpsCallable('listTeamPayoutOverview')
        .call();
    return Map<String, dynamic>.from(result.data as Map);
  }

  void _reload() => setState(() => _future = _load());

  static String _money(num minor) => '${(minor / 100).toStringAsFixed(2)} ₺';

  Future<void> _call(
    String name,
    Map<String, dynamic> data,
    String done,
  ) async {
    setState(() => _busy = true);
    try {
      await _functions.httpsCallable(name).call(data);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(done)));
      _reload();
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.message ?? 'İşlem yapılamadı.')));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem yapılamadı: $e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _editShares(
    Map<String, dynamic> job,
    List<Map<String, dynamic>> members,
  ) async {
    final leaderId = job['leaderId']?.toString() ?? '';
    final candidates = [
      for (final m in members)
        if (m['id'] != leaderId) m,
    ];
    if (candidates.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Lider dışında ekip üyesi yok.')),
      );
      return;
    }
    final total = (job['providerAmountMinor'] as num).toInt();
    final rows = <({String? memberId, TextEditingController amount})>[
      for (final s in (job['shares'] as List? ?? const []))
        (
          memberId: (s as Map)['memberId']?.toString(),
          amount: TextEditingController(
            text: ((s['amountMinor'] as num) / 100).toStringAsFixed(2),
          ),
        ),
    ];
    if (rows.isEmpty) {
      rows.add((memberId: null, amount: TextEditingController()));
    }
    final saved = await showDialog<List<Map<String, dynamic>>>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          int minorOf(TextEditingController c) =>
              ((parseTlAmount(c.text) ?? 0) * 100).round();
          final used = rows.fold<int>(0, (sum, r) => sum + minorOf(r.amount));
          final remainder = total - used;
          return AlertDialog(
            backgroundColor: AppTheme.surfaceOlive,
            title: Text(
              'Üye payları',
              style: TextStyle(color: AppTheme.textCream),
            ),
            content: SizedBox(
              width: 420,
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Ödenebilir tutar ${_money(total)}. Lider payı kalan '
                      'tutardır: ${_money(remainder)}',
                      style: TextStyle(
                        color: remainder < 0
                            ? Colors.redAccent
                            : AppTheme.secondaryGrey,
                        fontSize: 13,
                      ),
                    ),
                    const SizedBox(height: 10),
                    for (var i = 0; i < rows.length; i++)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Row(
                          children: [
                            Expanded(
                              flex: 3,
                              child: DropdownButtonFormField<String>(
                                initialValue: rows[i].memberId,
                                isExpanded: true,
                                decoration: const InputDecoration(
                                  labelText: 'Üye',
                                ),
                                items: [
                                  for (final m in candidates)
                                    DropdownMenuItem(
                                      value: m['id'] as String,
                                      child: Text(
                                        m['name'].toString(),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                ],
                                onChanged: (v) => setDialogState(
                                  () => rows[i] = (
                                    memberId: v,
                                    amount: rows[i].amount,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              flex: 2,
                              child: TextField(
                                controller: rows[i].amount,
                                keyboardType:
                                    const TextInputType.numberWithOptions(
                                      decimal: true,
                                    ),
                                decoration: const InputDecoration(
                                  labelText: 'Tutar (₺)',
                                ),
                                onChanged: (_) => setDialogState(() {}),
                              ),
                            ),
                            IconButton(
                              onPressed: () => setDialogState(() {
                                rows.removeAt(i);
                              }),
                              icon: const Icon(Icons.close, size: 18),
                            ),
                          ],
                        ),
                      ),
                    TextButton.icon(
                      onPressed: () => setDialogState(
                        () => rows.add((
                          memberId: null,
                          amount: TextEditingController(),
                        )),
                      ),
                      icon: const Icon(Icons.add, size: 16),
                      label: const Text('Üye ekle'),
                    ),
                  ],
                ),
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Vazgeç'),
              ),
              FilledButton(
                onPressed:
                    remainder < 0 ||
                        rows.any(
                          (r) => r.memberId == null || minorOf(r.amount) <= 0,
                        )
                    ? null
                    : () => Navigator.pop(ctx, [
                        for (final r in rows)
                          {
                            'memberId': r.memberId,
                            'amountMinor': minorOf(r.amount),
                          },
                      ]),
                child: const Text('Kaydet'),
              ),
            ],
          );
        },
      ),
    );
    if (saved == null) return;
    await _call('setTeamPayoutShares', {
      'jobId': job['jobId'],
      'shares': saved,
    }, 'Pay dağılımı kaydedildi.');
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canManagePayouts(widget.staff)) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: const CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.admin,
          title: 'Ekip Hakedişleri',
        ),
        body: const Center(child: Text('Bu ekran için yetkiniz yok.')),
      );
    }
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Ekip Hakedişleri',
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            );
          }
          if (snapshot.hasError) {
            final e = snapshot.error;
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  'Yüklenemedi: ${e is FirebaseFunctionsException ? (e.message ?? e.code) : e}',
                ),
              ),
            );
          }
          final data = snapshot.data!;
          final jobs = [
            for (final j in (data['jobs'] as List? ?? const []))
              Map<String, dynamic>.from(j as Map),
          ];
          final members = [
            for (final m in (data['members'] as List? ?? const []))
              Map<String, dynamic>.from(m as Map),
          ];
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                'Müşteri ödemesi ekip liderinin hesabına yatar. Burada bu '
                'tutarın üyelere nasıl paylaşılacağını kaydedip, özelden '
                'yaptığınız havaleyi "ödendi" diye işaretlersiniz. Uygulama '
                'para göndermez.',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
              ),
              const SizedBox(height: 12),
              if (jobs.isEmpty)
                Text(
                  'Ödemesi alınmış Cleanza Ekibi işi yok.',
                  style: TextStyle(color: AppTheme.textCream),
                )
              else
                for (final job in jobs) _jobCard(job, members),
            ],
          );
        },
      ),
    );
  }

  Widget _jobCard(
    Map<String, dynamic> job,
    List<Map<String, dynamic>> members,
  ) {
    final shares = [
      for (final s in (job['shares'] as List? ?? const []))
        Map<String, dynamic>.from(s as Map),
    ];
    final total = (job['providerAmountMinor'] as num).toInt();
    final used = shares.fold<int>(
      0,
      (sum, s) => sum + (s['amountMinor'] as num).toInt(),
    );
    final anyPaid = shares.any((s) => s['paid'] == true);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            job['title']?.toString().isNotEmpty == true
                ? job['title'].toString()
                : 'İş ${job['jobId']}',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Lider: ${job['leaderName']} • Ödenebilir tutar ${_money(total)}\n'
            'Lider payı ${_money(total - used)}',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          const SizedBox(height: 8),
          for (final s in shares)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      '${s['memberName']} • ${_money(s['amountMinor'] as num)}',
                      style: TextStyle(color: AppTheme.textCream, fontSize: 13),
                    ),
                  ),
                  if (s['paid'] == true)
                    TextButton(
                      onPressed: _busy
                          ? null
                          : () => _call('markTeamPayoutSharePaid', {
                              'jobId': job['jobId'],
                              'memberId': s['memberId'],
                              'paid': false,
                            }, 'Ödendi işareti kaldırıldı.'),
                      child: const Text('Ödendi ✓'),
                    )
                  else
                    OutlinedButton(
                      onPressed: _busy
                          ? null
                          : () => _call('markTeamPayoutSharePaid', {
                              'jobId': job['jobId'],
                              'memberId': s['memberId'],
                              'paid': true,
                            }, 'Ödendi olarak işaretlendi.'),
                      child: const Text('Ödendi işaretle'),
                    ),
                ],
              ),
            ),
          const SizedBox(height: 6),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(
              onPressed: _busy || anyPaid
                  ? null
                  : () => _editShares(job, members),
              icon: const Icon(Icons.tune, size: 16),
              label: Text(
                shares.isEmpty ? 'Payları belirle' : 'Payları düzenle',
              ),
            ),
          ),
          if (anyPaid)
            Text(
              'Ödemesi yapılmış pay olduğu için dağılım kilitli.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
        ],
      ),
    );
  }
}
