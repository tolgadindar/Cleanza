import 'package:flutter/material.dart';

import '../../core/discovery/discovery_measurement_labels.dart';
import '../../core/marketplace/workplan_child_ordering.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';

/// Müşteriye gösterilen sadeleştirilmiş keşif raporu özeti.
class DiscoveryReportSummarySection extends StatelessWidget {
  const DiscoveryReportSummarySection({
    super.key,
    required this.job,
    this.childJobs = const [],
  });

  final JobCard job;

  /// Varsa "Sıradaki açık iş" gerçek iş planı sırasından hesaplanır.
  final List<JobCard> childJobs;

  @override
  Widget build(BuildContext context) {
    final report = job.discoveryReport;
    if (report == null) return const SizedBox.shrink();

    final summary = report['customerSummary'] is Map
        ? Map<String, dynamic>.from(report['customerSummary'] as Map)
        : <String, dynamic>{
            'workSummary': report['summary']?.toString() ?? '',
            'requiredSteps':
                (report['selectedTrades'] as List?)
                    ?.map((t) {
                      if (t is Map) {
                        final p = t['priority'];
                        final label =
                            t['label'] ?? t['categoryName'] ?? t['tradeKey'];
                        if (p is num) return '${p.toInt()}. $label';
                        return label?.toString() ?? '';
                      }
                      return t.toString();
                    })
                    .where((s) => s.toString().trim().isNotEmpty)
                    .toList() ??
                const [],
            'riskNotes': report['riskNotes']?.toString(),
            'materialNotes': report['materialNotes']?.toString(),
          };

    final steps =
        (summary['requiredSteps'] as List?)
            ?.map((e) => e.toString())
            .toList() ??
        const [];
    final pending =
        (summary['pendingSteps'] as List?)?.map((e) => e.toString()).toList() ??
        const [];

    final nextFromChildren = childJobs.isNotEmpty
        ? WorkPlanChildOrdering.nextOpenJobLabel(
            childJobs,
            discoveryReport: report,
          )
        : null;
    final nextOpen =
        nextFromChildren ?? summary['nextOpenJob']?.toString().trim();

    final measurementRows = DiscoveryMeasurementLabels.formatRows(
      report['measurements'] ?? summary,
    );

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
            'Keşif Raporu Özeti',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          if (summary['workSummary']?.toString().isNotEmpty == true) ...[
            const SizedBox(height: 10),
            Text(
              summary['workSummary'].toString(),
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
                height: 1.45,
              ),
            ),
          ],
          if (steps.isNotEmpty) ...[
            const SizedBox(height: 12),
            const Text(
              'Gerekli iş adımları',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w600,
              ),
            ),
            ...steps.map(
              (s) => Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  '• $s',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 13,
                  ),
                ),
              ),
            ),
          ],
          if (measurementRows.isNotEmpty) ...[
            const SizedBox(height: 12),
            const Text(
              'Ölçüler',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w600,
              ),
            ),
            ...measurementRows.map(
              (row) => Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  '• $row',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 13,
                  ),
                ),
              ),
            ),
          ],
          if (nextOpen != null && nextOpen.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(
              'Sıradaki açık iş: $nextOpen',
              style: const TextStyle(
                color: AppTheme.textCream,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
          if (pending.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              'Bekleyen işler: ${pending.length} adım',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
                fontSize: 12.5,
              ),
            ),
          ],
          if (summary['riskNotes']?.toString().isNotEmpty == true) ...[
            const SizedBox(height: 10),
            Text(
              'Risk: ${summary['riskNotes']}',
              style: const TextStyle(
                color: Colors.orangeAccent,
                fontSize: 12.5,
              ),
            ),
          ],
          if (summary['materialNotes']?.toString().isNotEmpty == true) ...[
            const SizedBox(height: 6),
            Text(
              'Malzeme: ${summary['materialNotes']}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
                fontSize: 12.5,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
