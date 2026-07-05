import 'package:flutter/material.dart';

import '../../core/marketplace/job_status_mapper.dart';
import '../../models/job_card.dart';

class JobStatusChip extends StatelessWidget {
  const JobStatusChip({
    super.key,
    required this.job,
    this.compact = false,
  });

  final JobCard job;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final label = JobStatusMapper.turkishLabelForJob(job);
    final color = JobStatusMapper.chipColor(job.firestoreStatus, job: job);

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : 10,
        vertical: compact ? 4 : 5,
      ),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: compact ? 10 : 12,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
