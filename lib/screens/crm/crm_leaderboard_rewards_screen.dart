import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

/// CRM: Cleanza Ligi kazananlarına düşen ödemeleri gösterir — sabit nakit
/// bonus ve dönem sonunda kapanan komisyon rebate'i. Para hiçbir zaman
/// otomatik hareket etmez (bkz. functions/src/growth/provider_leaderboard.ts
/// dosya başlığı); bu ekran sadece "ödendi/uygulandı" işaretlemesi yapar,
/// gerçek ödemeyi personel mevcut finans akışından elle yapar.
class CrmLeaderboardRewardsScreen extends StatefulWidget {
  const CrmLeaderboardRewardsScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmLeaderboardRewardsScreen> createState() =>
      _CrmLeaderboardRewardsScreenState();
}

class _CrmLeaderboardRewardsScreenState
    extends State<CrmLeaderboardRewardsScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _rewards = const [];
  String? _busyRewardId;

  bool get _authorized => CrmPermissionGuard.canGrowthAnalytics(widget.staff);

  @override
  void initState() {
    super.initState();
    if (_authorized) _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('listPendingLeaderboardRewards').call();
      final data = Map<String, dynamic>.from(result.data as Map);
      final rewards = List<Map<String, dynamic>>.from(
        (data['rewards'] as List? ?? const []).map(
          (r) => Map<String, dynamic>.from(r as Map),
        ),
      );
      if (mounted) {
        setState(() {
          _rewards = rewards;
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = 'Ödüller yüklenemedi: $e';
          _loading = false;
        });
      }
    }
  }

  Future<void> _markCashPaid(String rewardId) async {
    setState(() => _busyRewardId = rewardId);
    try {
      await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('markLeaderboardRewardPaid')
          .call(<String, dynamic>{'rewardId': rewardId});
      await _load();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Hata: $e')));
    } finally {
      if (mounted) setState(() => _busyRewardId = null);
    }
  }

  Future<void> _markRebateSettled(String rewardId) async {
    setState(() => _busyRewardId = rewardId);
    try {
      await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('markLeaderboardRebateSettled')
          .call(<String, dynamic>{'rewardId': rewardId});
      await _load();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Hata: $e')));
    } finally {
      if (mounted) setState(() => _busyRewardId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_authorized) {
      return const Scaffold(
        body: Center(
          child: Text(
            'Bu alan yalnızca büyüme/analitik yetkisine sahip personel içindir.',
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Cleanza Ligi Ödülleri',
        actions: [
          IconButton(
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Text(
                _error!,
                style: const TextStyle(color: Colors.redAccent),
              ),
            )
          : _rewards.isEmpty
          ? Center(
              child: Text(
                'Henüz bir dönem kazananı yok.\nİlk hafta/ay/yıl kapandığında burada görünecek.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                ),
              ),
            )
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  'Kazananların komisyon indirimleri gerçek fiyatlandırma '
                  'formülüne dokunmadan geri ödeme (rebate) olarak hesaplanır. '
                  'Nakit bonus ve rebate tutarlarını elle ödedikten sonra '
                  'aşağıdan işaretleyin.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.65),
                  ),
                ),
                const SizedBox(height: 16),
                for (final r in _rewards) _buildRewardCard(r),
              ],
            ),
    );
  }

  static const _periodLabels = {
    'week': 'Haftanın',
    'month': 'Ayın',
    'year': 'Yılın',
  };

  Widget _buildRewardCard(Map<String, dynamic> r) {
    final id = r['id'] as String? ?? '';
    final busy = _busyRewardId == id;
    final periodType = r['periodType'] as String? ?? '';
    final periodLabel = _periodLabels[periodType] ?? periodType;
    final providerName = r['providerName'] as String? ?? 'Usta';
    final cashBonusTry = (r['cashBonusTry'] as num?)?.toDouble() ?? 0;
    final cashBonusStatus = r['cashBonusStatus'] as String? ?? 'not_applicable';
    final rebatePercent = (r['rebatePercent'] as num?)?.toDouble() ?? 0;
    final rebateStatus = r['rebateStatus'] as String? ?? 'active';
    final rebateAmountTry = (r['rebateAmountTry'] as num?)?.toDouble();

    return Card(
      color: const Color(0xFF3D4F3C),
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(
                  Icons.emoji_events,
                  color: AppTheme.accentMustard,
                  size: 20,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    '$periodLabel 1.si — $providerName',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${r['periodKey'] ?? ''}',
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.55), fontSize: 12),
            ),
            const SizedBox(height: 10),
            if (cashBonusStatus != 'not_applicable') ...[
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Nakit bonus: ${cashBonusTry.toStringAsFixed(0)} ₺ — '
                      '${cashBonusStatus == 'paid' ? 'Ödendi' : 'Ödenmedi'}',
                      style: const TextStyle(color: AppTheme.textCream),
                    ),
                  ),
                  if (cashBonusStatus != 'paid')
                    busy
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : TextButton(
                            onPressed: () => _markCashPaid(id),
                            child: const Text('Ödendi işaretle'),
                          ),
                ],
              ),
              const SizedBox(height: 4),
            ],
            Row(
              children: [
                Expanded(
                  child: Text(
                    rebateStatus == 'active'
                        ? 'Komisyon indirimi: %${rebatePercent.toStringAsFixed(0)} — dönem devam ediyor'
                        : rebateStatus == 'ready_for_payout'
                        ? 'Komisyon indirimi: ${(rebateAmountTry ?? 0).toStringAsFixed(2)} ₺ — ödemeye hazır'
                        : 'Komisyon indirimi: ${(rebateAmountTry ?? 0).toStringAsFixed(2)} ₺ — uygulandı',
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                ),
                if (rebateStatus == 'ready_for_payout')
                  busy
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : TextButton(
                          onPressed: () => _markRebateSettled(id),
                          child: const Text('Uygulandı işaretle'),
                        ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
