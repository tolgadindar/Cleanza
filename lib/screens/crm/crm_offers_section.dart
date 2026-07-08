import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import 'crm_dashboard_data.dart';
import 'crm_job_detail_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmOffersSection extends ConsumerWidget {
  const CrmOffersSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final offersAsync = ref.watch(adminLiveOffersProvider);

    return offersAsync.when(
      loading: () => const Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (error, _) => Center(
        child: CrmQueryErrorCard(
          queryName: 'Teklifler',
          error: error,
          onRetry: () => ref.invalidate(adminLiveOffersProvider),
        ),
      ),
      data: (offers) {
        if (offers.isEmpty) {
          return const Center(child: CrmEmptyState(message: 'Henüz kayıt yok.'));
        }
        final sorted = [...offers]
          ..sort((a, b) {
            final at = _parseDate(a['createdAt']) ?? DateTime.fromMillisecondsSinceEpoch(0);
            final bt = _parseDate(b['createdAt']) ?? DateTime.fromMillisecondsSinceEpoch(0);
            return bt.compareTo(at);
          });

        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: sorted.length,
          separatorBuilder: (_, __) => const SizedBox(height: 8),
          itemBuilder: (context, index) {
            final offer = sorted[index];
            final jobId = offer['jobId'] as String? ?? '';
            final price = offer['price'] ?? offer['providerAmount'];
            return Material(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(10),
              child: InkWell(
                onTap: jobId.isEmpty
                    ? null
                    : () {
                        Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => CrmJobDetailScreen(jobId: jobId),
                          ),
                        );
                      },
                borderRadius: BorderRadius.circular(10),
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.3)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'İş #${shortJobId(jobId)}',
                        style: const TextStyle(
                          color: AppTheme.accentMustard,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        '${offer['providerName'] ?? offer['providerId'] ?? "Usta"} • ${offer['status'] ?? "—"}',
                        style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
                      ),
                      Text(
                        '${price ?? "—"} TL • ${formatDateTime(_parseDate(offer['createdAt']))}',
                        style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }

  DateTime? _parseDate(dynamic value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    try {
      return (value as dynamic).toDate() as DateTime?;
    } catch (_) {
      return null;
    }
  }
}
