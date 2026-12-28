import 'package:flutter/material.dart';

import '../../core/marketplace/customer_open_jobs.dart';
import '../../core/marketplace/emergency_job_ux.dart';
import '../../core/payment/mock_payment_policy.dart';
import '../../models/job_card.dart';
import '../../screens/customer_active_flow_screen.dart';
import '../../screens/emergency_job_waiting_screen.dart';
import '../../screens/job_detail_screen.dart';
import '../../screens/payment_pending_screen.dart';

/// Opens the screen where the customer continues [job]. Shared by the home
/// card, the İşlerim tab and the job history.
Future<void> openCustomerJob(BuildContext context, JobCard job) {
  final Widget screen;
  if (MockPaymentPolicy.isAwaitingPayment(job)) {
    screen = PaymentPendingScreen(jobId: job.id);
  } else if (EmergencyJobUx.isActiveEmergencyJob(job)) {
    screen = EmergencyJobWaitingScreen(jobId: job.id);
  } else if (CustomerOpenJobs.isProject(job)) {
    screen = CustomerActiveFlowScreen(overrideJobId: job.id);
  } else {
    screen = JobDetailScreen(jobId: job.id);
  }
  return Navigator.of(
    context,
  ).push(MaterialPageRoute<void>(builder: (_) => screen));
}
