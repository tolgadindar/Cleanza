import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../screens/provider/maintenance_visit_report_screen.dart';
import '../../screens/provider/pest_application_report_screen.dart';

/// Category-gated entry point for the two regulated field report forms —
/// only shown for pest_control / periodic_maintenance jobs.
class RegulatedReportEntryButton extends StatelessWidget {
  const RegulatedReportEntryButton({super.key, required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context) {
    final category = job.category.toLowerCase().trim();
    final isPest = category == 'pest_control';
    final isPeriodic = category == 'periodic_maintenance';
    if (!isPest && !isPeriodic) return const SizedBox.shrink();

    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => isPest
                  ? PestApplicationReportScreen(
                      jobId: job.id,
                      isTestData: job.isTestData == true,
                      testRunId: job.testRunId,
                    )
                  : MaintenanceVisitReportScreen(
                      jobId: job.id,
                      isTestData: job.isTestData == true,
                      testRunId: job.testRunId,
                    ),
            ),
          ),
          icon: const Icon(Icons.assignment_outlined, size: 18, color: AppTheme.accentMustard),
          label: Text(
            isPest ? 'Uygulama Raporu Gönder' : 'Bakım Raporu Gönder',
            style: const TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w600),
          ),
        ),
      ),
    );
  }
}
