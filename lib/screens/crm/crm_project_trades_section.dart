import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';

import '../../core/services/project_trade_registry.dart';
import '../../core/theme/app_theme.dart';

/// Admin: Proje İş Kalemleri kataloğu (dar kapsam — CRM redesign yok).
class CrmProjectTradesSection extends StatelessWidget {
  const CrmProjectTradesSection({super.key});

  Future<Map<String, int>> _providerCounts() async {
    final counts = <String, int>{
      for (final t in ProjectTradeRegistry.activeProjectTrades()) t.tradeId: 0,
    };
    try {
      final snap = await FirebaseFirestore.instance
          .collection('users')
          .where('isProvider', isEqualTo: true)
          .limit(200)
          .get();
      for (final doc in snap.docs) {
        final d = doc.data();
        final trades =
            (d['tradeIds'] as List?)?.map((e) => e.toString()).toSet() ?? {};
        final services =
            (d['serviceIds'] as List?)?.map((e) => e.toString()).toSet() ?? {};
        final cats =
            (d['categoryIds'] as List?)?.map((e) => e.toString()).toSet() ?? {};
        for (final t in ProjectTradeRegistry.activeProjectTrades()) {
          if (trades.contains(t.tradeId) ||
              services.contains(t.serviceId) ||
              cats.contains(t.categoryId)) {
            counts[t.tradeId] = (counts[t.tradeId] ?? 0) + 1;
          }
        }
      }
    } catch (_) {}
    return counts;
  }

  @override
  Widget build(BuildContext context) {
    final trades = ProjectTradeRegistry.activeProjectTrades();
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Proje İş Kalemleri',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Keşif / adım adım iş planında kullanılan kanonik trade kayıtları',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              fontSize: 12.5,
            ),
          ),
          const SizedBox(height: 12),
          FutureBuilder<Map<String, int>>(
            future: _providerCounts(),
            builder: (context, snap) {
              final counts = snap.data ?? const <String, int>{};
              return Column(
                children: trades.map((t) {
                  final docs = t.specialDocumentRequired
                      ? 'Belge gerekli'
                      : 'Belge yok';
                  final training = t.requiredTraining.isEmpty
                      ? 'Eğitim yok'
                      : t.requiredTraining.join(', ');
                  return Container(
                    width: double.infinity,
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppTheme.primaryOlive.withValues(alpha: 0.3),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          t.displayName,
                          style: const TextStyle(
                            color: AppTheme.textCream,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'ID: ${t.tradeId} · ${t.isActive ? 'Aktif' : 'Pasif'}',
                          style: const TextStyle(
                            color: AppTheme.secondaryGrey,
                            fontSize: 12,
                          ),
                        ),
                        Text(
                          'Bireysel: ${t.individualProviderEligible ? 'Evet' : 'Hayır'} · '
                          'Ekip: ${t.teamEligible ? 'Evet' : 'Hayır'} · '
                          'Usta: ${counts[t.tradeId] ?? 0}',
                          style: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.85),
                            fontSize: 12,
                          ),
                        ),
                        Text(
                          '$docs · $training',
                          style: const TextStyle(
                            color: AppTheme.secondaryGrey,
                            fontSize: 11.5,
                          ),
                        ),
                      ],
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
      ),
    );
  }
}
