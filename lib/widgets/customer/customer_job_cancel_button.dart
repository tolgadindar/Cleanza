import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/job_cancellation.dart';
import '../../models/job_card.dart';
import 'customer_job_actions_bar.dart';

/// Backward-compatible cancel button; delegates to [CustomerJobActionsBar].
class CustomerJobCancelButton extends ConsumerWidget {
  const CustomerJobCancelButton({
    super.key,
    required this.job,
    this.onCancelled,
  });

  final JobCard job;
  final VoidCallback? onCancelled;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!JobCancellation.canCustomerCancel(job)) {
      return const SizedBox.shrink();
    }

    return CustomerJobActionsBar(
      job: job,
      compact: true,
      showPolicyBanner: false,
      onCancelled: onCancelled,
    );
  }
}
