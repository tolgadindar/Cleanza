import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../../services/matching_service.dart';

/// TEMP DEV — marketplace flow diagnostics. Remove before production.
class JobMarketplaceDiagnostics {
  JobMarketplaceDiagnostics._();

  static const _tag = '[JobMarketplace]';

  static void logCreatedJob({
    required String jobId,
    required String customerId,
    required String customerName,
    required String category,
    required String city,
    required String district,
    required String status,
    required String offerStatus,
    required bool fullAddressPresent,
  }) {
    if (!kDebugMode) return;
    print('$_tag created jobId=$jobId');
    print('$_tag customerId=$customerId');
    print('$_tag customerName=$customerName');
    print('$_tag category=$category');
    print('$_tag city=$city');
    print('$_tag district=$district');
    print('$_tag status=$status');
    print('$_tag offerStatus=$offerStatus');
    print('$_tag fullAddress exists=$fullAddressPresent');
    print('$_tag PROVIDER QUERY: jobs where status in [open,pending] then MatchingService');
  }

  static void logProviderFeedDiagnosis({
    required int rawPendingCount,
    required UserModel? provider,
    required List<JobCard> rawJobs,
    required List<JobCard> visibleJobs,
    required MatchingService matchingService,
  }) {
    if (!kDebugMode) return;
    if (rawPendingCount == 0) {
      print('$_tag PROVIDER FEED: no open/pending jobs in Firestore query');
      return;
    }
    if (visibleJobs.isNotEmpty) return;

    print('$_tag PROVIDER FEED: $rawPendingCount jobs loaded but 0 visible after filters');
    print('$_tag PROVIDER uid: ${provider?.uid}');
    print('$_tag PROVIDER approved: ${provider?.isApprovedProvider}');
    print('$_tag PROVIDER categories: ${provider?.serviceCategories} primary: ${provider?.primaryCategory}');
    print('$_tag PROVIDER serviceCity: ${provider?.serviceCity} districts: ${provider?.serviceDistricts}');
    print('$_tag PROVIDER canBid: ${provider?.resolvedCanBid} scheduled: ${provider?.resolvedCanReceiveScheduledJobs} emergency: ${provider?.resolvedCanReceiveEmergencyJobs}');

    final sample = rawJobs.first;
    print('$_tag SAMPLE JOB id: ${sample.id} category: ${sample.category} city: ${sample.city} district: ${sample.district} status: ${sample.status.name} offerStatus: ${sample.offerStatus}');

    if (provider != null) {
      final reason = matchingService.explainProviderJobMismatch(provider, sample);
      print('$_tag SAMPLE JOB mismatch reason: $reason');
    }
  }

  static void logOfferSubmit({
    required String jobId,
    required String providerId,
    required bool allowed,
    String? reason,
  }) {
    if (!kDebugMode) return;
    print('$_tag OFFER SUBMIT jobId=$jobId providerId=$providerId allowed=$allowed reason=${reason ?? "ok"}');
  }
}
