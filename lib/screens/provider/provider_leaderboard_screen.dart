import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';

/// Cleanza Ligi — usta tarafı tam liderlik tablosu. Kazanç yalnız ustanın
/// kendi satırında görünür; sunucu diğerlerininkini göndermez.
/// Sadece ustalara açık; bkz. FirestoreService.getProviderLeaderboard.
class ProviderLeaderboardScreen extends ConsumerStatefulWidget {
  const ProviderLeaderboardScreen({super.key});

  @override
  ConsumerState<ProviderLeaderboardScreen> createState() =>
      _ProviderLeaderboardScreenState();
}

class _ProviderLeaderboardScreenState
    extends ConsumerState<ProviderLeaderboardScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;

  static const _periods = ['week', 'month', 'year', 'allTime'];
  static const _periodLabels = [
    'Haftanın',
    'Ayın',
    'Yılın',
    'Tüm Zamanların',
  ];

  final Map<String, List<Map<String, dynamic>>> _cache = {};
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: _periods.length, vsync: this);
    _tabController.addListener(() {
      if (!_tabController.indexIsChanging) _loadCurrentTab();
    });
    _loadCurrentTab();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadCurrentTab() async {
    final period = _periods[_tabController.index];
    if (_cache.containsKey(period)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final service = ref.read(firestoreServiceProvider);
      final result = await service.getProviderLeaderboard(
        periodType: period,
        view: 'provider',
      );
      final entries = List<Map<String, dynamic>>.from(
        (result['entries'] as List? ?? const []).map(
          (e) => Map<String, dynamic>.from(e as Map),
        ),
      );
      if (!mounted) return;
      setState(() {
        _cache[period] = entries;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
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
    final myUid = ref.watch(currentUserProvider).valueOrNull?.uid;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
        title: const Text('Cleanza Ligi'),
        bottom: TabBar(
          controller: _tabController,
          isScrollable: true,
          indicatorColor: AppTheme.accentMustard,
          labelColor: AppTheme.accentMustard,
          unselectedLabelColor: AppTheme.secondaryGrey,
          tabs: _periodLabels.map((l) => Tab(text: l)).toList(),
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: _periods.map((period) => _buildBoard(period, myUid)).toList(),
      ),
    );
  }

  Widget _buildBoard(String period, String? myUid) {
    if (_loading && !_cache.containsKey(period)) {
      return Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      );
    }
    if (_error != null && !_cache.containsKey(period)) {
      return Center(
        child: Text(_error!, style: TextStyle(color: AppTheme.textCream)),
      );
    }
    final entries = _cache[period] ?? const [];
    if (entries.isEmpty) {
      return Center(
        child: Text(
          'Bu dönemde henüz sıralama oluşmadı.\nİlk işini tamamla, listeye gir!',
          textAlign: TextAlign.center,
          style: TextStyle(color: AppTheme.secondaryGrey),
        ),
      );
    }
    return RefreshIndicator(
      color: AppTheme.accentMustard,
      onRefresh: () async {
        _cache.remove(period);
        await _loadCurrentTab();
      },
      child: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: entries.length,
        separatorBuilder: (_, __) => const SizedBox(height: 8),
        itemBuilder: (context, index) {
          final entry = entries[index];
          final isMe = entry['providerId'] == myUid;
          final rank = (entry['rank'] as num?)?.toInt() ?? (index + 1);
          return Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: isMe
                  ? AppTheme.accentMustard.withValues(alpha: 0.15)
                  : AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: isMe
                    ? AppTheme.accentMustard
                    : AppTheme.secondaryGrey.withValues(alpha: 0.2),
              ),
            ),
            child: Row(
              children: [
                _RankBadge(rank: rank),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${entry['providerName'] ?? 'Usta'}${isMe ? ' (Sen)' : ''}',
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${entry['completedJobs'] ?? 0} iş • ${(entry['avgRating'] as num?)?.toStringAsFixed(1) ?? '-'} ★',
                        style: TextStyle(
                          color: AppTheme.secondaryGrey,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                if (isMe && entry['netEarnings'] is num)
                  Text(
                    '${(entry['netEarnings'] as num).toStringAsFixed(0)} ₺',
                    style: TextStyle(
                      color: AppTheme.accentMustard,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _RankBadge extends StatelessWidget {
  const _RankBadge({required this.rank});

  final int rank;

  @override
  Widget build(BuildContext context) {
    final color = switch (rank) {
      1 => const Color(0xFFFFD700),
      2 => const Color(0xFFC0C0C0),
      3 => const Color(0xFFCD7F32),
      _ => AppTheme.secondaryGrey,
    };
    return Container(
      width: 32,
      height: 32,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: color, shape: BoxShape.circle),
      child: Text(
        '$rank',
        style: const TextStyle(color: Colors.black, fontWeight: FontWeight.w800),
      ),
    );
  }
}
