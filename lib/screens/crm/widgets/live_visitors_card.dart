import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../services/site_presence_service.dart';

/// Live "şu an sitede/uygulamada kaç kişi var" counter for the CRM dashboard.
///
/// Runs its own short poll loop independent of the dashboard's callable-based
/// KPI grid (which only refreshes on pull-to-refresh) so the number stays
/// current without user action. Uses a Firestore count() aggregation query —
/// billed as a single read regardless of how many presence docs match, and
/// returns no document data (no PII surface even at the client).
class LiveVisitorsCard extends StatefulWidget {
  const LiveVisitorsCard({super.key});

  @override
  State<LiveVisitorsCard> createState() => _LiveVisitorsCardState();
}

class _LiveVisitorsCardState extends State<LiveVisitorsCard> {
  static const _pollInterval = Duration(seconds: 15);

  Timer? _timer;
  int? _count;
  bool _error = false;

  @override
  void initState() {
    super.initState();
    _poll();
    _timer = Timer.periodic(_pollInterval, (_) => _poll());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _poll() async {
    try {
      final cutoff = Timestamp.fromDate(
        DateTime.now().subtract(SitePresenceService.staleAfter),
      );
      final aggregate = await FirebaseFirestore.instance
          .collection('presence')
          .where('lastSeen', isGreaterThan: cutoff)
          .count()
          .get();
      if (!mounted) return;
      setState(() {
        _count = aggregate.count ?? 0;
        _error = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: Row(
        children: [
          Container(
            width: 10,
            height: 10,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: _error ? AppTheme.secondaryGrey : Colors.greenAccent.shade400,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _error ? '—' : '${_count ?? '…'}',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 22,
                  ),
                ),
                Text(
                  _error
                      ? 'Şu an sitede — okunamadı'
                      : 'Şu an sitede/uygulamada (son 90 sn)',
                  style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
