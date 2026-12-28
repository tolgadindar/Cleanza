import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/customer_active_flow.dart';
import '../../core/marketplace/customer_open_jobs.dart';
import '../auth/controller/auth_provider.dart';
import '../auth/controller/firestore_provider.dart';

/// Open jobs of the signed-in customer; empty for a guest and while loading.
final customerOpenJobsProvider = Provider<List<CustomerOpenJob>>((ref) {
  final uid = ref.watch(currentUserProvider).valueOrNull?.uid;
  if (uid == null || uid.isEmpty) return const [];
  final jobs = ref.watch(customerJobsProvider(uid)).valueOrNull;
  if (jobs == null) return const [];
  final user = ref.watch(currentUserModelProvider).valueOrNull;
  return CustomerOpenJobs.from(
    jobs,
    activeJobId: CustomerActiveFlow.activeJobId(user),
  );
});
