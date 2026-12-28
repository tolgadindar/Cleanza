import '../../core/marketplace/job_list_sorting.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/pricing/offer_pricing_snapshot.dart';
import '../../models/job_card.dart';
import '../../models/user_model.dart';
import 'crm_section.dart';

class CrmDashboardFilters {
  const CrmDashboardFilters({
    this.city = '',
    this.district = '',
    this.neighborhood = '',
    this.category = '',
    this.status = '',
    this.search = '',
    this.serviceType = '',
    this.paymentStatus = '',
    this.providerId = '',
    this.customerId = '',
    this.urgency = '',
    this.showTestData = false,
    this.dateFrom,
    this.dateTo,
  });

  final String city;
  final String district;
  final String neighborhood;
  final String category;
  final String status;
  final String search;
  final String serviceType;
  final String paymentStatus;
  final String providerId;
  final String customerId;
  final String urgency;
  final bool showTestData;
  final DateTime? dateFrom;
  final DateTime? dateTo;

  CrmDashboardFilters copyWith({
    String? city,
    String? district,
    String? neighborhood,
    String? category,
    String? status,
    String? search,
    String? serviceType,
    String? paymentStatus,
    String? providerId,
    String? customerId,
    String? urgency,
    bool? showTestData,
    DateTime? dateFrom,
    DateTime? dateTo,
    bool clearDateFrom = false,
    bool clearDateTo = false,
  }) {
    return CrmDashboardFilters(
      city: city ?? this.city,
      district: district ?? this.district,
      neighborhood: neighborhood ?? this.neighborhood,
      category: category ?? this.category,
      status: status ?? this.status,
      search: search ?? this.search,
      serviceType: serviceType ?? this.serviceType,
      paymentStatus: paymentStatus ?? this.paymentStatus,
      providerId: providerId ?? this.providerId,
      customerId: customerId ?? this.customerId,
      urgency: urgency ?? this.urgency,
      showTestData: showTestData ?? this.showTestData,
      dateFrom: clearDateFrom ? null : (dateFrom ?? this.dateFrom),
      dateTo: clearDateTo ? null : (dateTo ?? this.dateTo),
    );
  }

  bool get hasActiveFilters =>
      city.isNotEmpty ||
      district.isNotEmpty ||
      neighborhood.isNotEmpty ||
      category.isNotEmpty ||
      status.isNotEmpty ||
      serviceType.isNotEmpty ||
      paymentStatus.isNotEmpty ||
      providerId.isNotEmpty ||
      customerId.isNotEmpty ||
      urgency.isNotEmpty ||
      showTestData ||
      dateFrom != null ||
      dateTo != null ||
      search.trim().isNotEmpty;
}

class CrmAgentTask {
  const CrmAgentTask({
    required this.title,
    required this.subtitle,
    required this.priority,
    required this.kind,
    this.relatedId,
  });

  final String title;
  final String subtitle;
  final String priority;
  final String kind;
  final String? relatedId;
}

class CrmProviderStatusSummary {
  const CrmProviderStatusSummary({
    required this.pendingReview,
    required this.approved,
    required this.rejectedOrSuspended,
  });

  final int pendingReview;
  final int approved;
  final int rejectedOrSuspended;
}

bool _matchesSearch(String haystack, String query) {
  if (query.trim().isEmpty) return true;
  return haystack.toLowerCase().contains(query.trim().toLowerCase());
}

String _providerSearchText(UserModel user) {
  return [
    user.displayName,
    user.email,
    user.phoneNumber,
    user.primaryCategory,
    user.profession,
    user.serviceCity,
    ...(user.serviceDistricts ?? []),
  ].whereType<String>().join(' ');
}

String _jobSearchText(JobCard job, UserModel? customer) {
  return [
    job.title,
    job.category,
    job.city,
    job.district,
    job.fullAddress,
    job.location,
    customer?.displayName,
    customer?.phoneNumber,
    customer?.email,
  ].whereType<String>().join(' ');
}

List<UserModel> filterProviders(
  List<UserModel> providers,
  CrmDashboardFilters filters,
) {
  return providers.where((provider) {
    if (filters.city.isNotEmpty &&
        (provider.serviceCity ?? '').toLowerCase() != filters.city.toLowerCase()) {
      return false;
    }
    if (filters.district.isNotEmpty) {
      final districts = provider.serviceDistricts ?? [];
      if (!districts.any((d) => d.toLowerCase() == filters.district.toLowerCase())) {
        return false;
      }
    }
    if (filters.category.isNotEmpty) {
      final categories = [
        provider.primaryCategory,
        ...(provider.serviceCategories ?? []),
        provider.profession,
      ].whereType<String>();
      if (!categories.any((c) => c.toLowerCase() == filters.category.toLowerCase())) {
        return false;
      }
    }
    if (filters.status.isNotEmpty &&
        (provider.providerStatus ?? '').toLowerCase() != filters.status.toLowerCase()) {
      return false;
    }
    return _matchesSearch(_providerSearchText(provider), filters.search);
  }).toList();
}

bool isTestJob(JobCard job) {
  // Only an explicit isTestData:true (or a mock payment) is a test job:
  // createCustomerJobRequest leaves the field out on real customer jobs, so
  // treating "missing" as test hid every one of them from the staff list.
  // Same rule as FirestoreService.mergeOpenJobDocs.
  return job.isMockPayment ||
      job.paymentProvider == 'mock' ||
      job.paymentStatus == PaymentStatus.mockPaid ||
      job.isTestData == true;
}

/// Whether a Cleanza Ekibi account may be offered a job in the CRM. Mirrors the
/// check in functions/src/admin/internal_team_dispatch.ts, so staff never pick
/// (or get preselected) an account the server refuses.
bool canReceiveTeamJob(Map<String, dynamic> user) =>
    user['isCleanzaInternalTeam'] == true &&
    user['providerStatus'] == 'approved';

List<JobCard> excludeTestJobs(List<JobCard> jobs, {required bool showTestData}) {
  if (showTestData) return jobs;
  return jobs.where((job) => !isTestJob(job)).toList();
}

List<JobCard> filterJobs(
  List<JobCard> jobs,
  CrmDashboardFilters filters, {
  Map<String, UserModel>? customersById,
}) {
  final withoutTest = excludeTestJobs(jobs, showTestData: filters.showTestData);
  return withoutTest.where((job) {
    if (filters.city.isNotEmpty &&
        (job.city ?? '').toLowerCase() != filters.city.toLowerCase()) {
      return false;
    }
    if (filters.district.isNotEmpty &&
        (job.district ?? '').toLowerCase() != filters.district.toLowerCase()) {
      return false;
    }
    if (filters.neighborhood.isNotEmpty &&
        (job.neighborhood ?? '').toLowerCase() != filters.neighborhood.toLowerCase()) {
      return false;
    }
    if (filters.category.isNotEmpty &&
        job.category.toLowerCase() != filters.category.toLowerCase()) {
      return false;
    }
    if (filters.serviceType.isNotEmpty &&
        (job.serviceName ?? '').toLowerCase() != filters.serviceType.toLowerCase()) {
      return false;
    }
    if (filters.status.isNotEmpty) {
      final normalized = JobStatusMapper.normalize(job.firestoreStatus);
      if (normalized != filters.status && job.status.name != filters.status) {
        return false;
      }
    }
    if (filters.paymentStatus.isNotEmpty &&
        job.paymentStatus.name.toLowerCase() != filters.paymentStatus.toLowerCase()) {
      return false;
    }
    if (filters.providerId.isNotEmpty) {
      final pid = job.acceptedProviderId ?? job.providerId ?? '';
      if (pid != filters.providerId) return false;
    }
    if (filters.customerId.isNotEmpty && job.customerId != filters.customerId) {
      return false;
    }
    if (filters.urgency.isNotEmpty) {
      final urgent = job.isUrgent ? 'acil' : 'planli';
      if (urgent != filters.urgency.toLowerCase()) return false;
    }
    if (filters.dateFrom != null && job.createdAt.isBefore(filters.dateFrom!)) {
      return false;
    }
    if (filters.dateTo != null) {
      final end = DateTime(
        filters.dateTo!.year,
        filters.dateTo!.month,
        filters.dateTo!.day,
        23,
        59,
        59,
      );
      if (job.createdAt.isAfter(end)) return false;
    }
    final customer = customersById?[job.customerId];
    return _matchesSearch(_jobSearchText(job, customer), filters.search);
  }).toList();
}

List<JobCard> adminOpenJobs(List<JobCard> jobs) {
  return jobs.where((job) {
    if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) return false;
    return job.isOpenForOffers ||
        JobStatusMapper.isOpenForOffers(job.firestoreStatus) ||
        JobCard.isOpenFirestoreStatus(job.firestoreStatus);
  }).toList();
}

List<JobCard> jobsWaitingForOffer(List<JobCard> jobs) {
  return jobs
      .where(
        (job) =>
            job.isOpenForOffers &&
            (job.providerId == null || job.providerId!.isEmpty),
      )
      .toList();
}

List<JobCard> jobsWithOffersReceived(List<JobCard> jobs) {
  return jobs.where((job) {
    if (job.offerStatus == JobOfferStatus.offersReceived) return true;
    if (JobStatusMapper.normalize(job.firestoreStatus) == JobStatusValue.offerReceived) {
      return true;
    }
    return job.offerCount > 0;
  }).toList();
}

int countProblematicJobs(List<JobCard> jobs) {
  return jobs.where((job) {
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return status == JobStatusValue.disputed || job.riskTags.isNotEmpty;
  }).length;
}

int countActiveWorkflowJobs(List<JobCard> jobs) {
  return jobs.where((job) {
    if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) return false;
    return JobStatusMapper.isAcceptedOrLater(job.firestoreStatus, job: job);
  }).length;
}

List<JobCard> discoveryRequiredJobs(List<JobCard> jobs) {
  return jobs.where((job) {
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return status == JobStatusValue.discoveryRequired ||
        job.requiresDiscovery ||
        job.discoveryRequired;
  }).toList();
}

Map<String, List<Map<String, dynamic>>> groupOffersByJobId(
  List<Map<String, dynamic>> offers,
) {
  final grouped = <String, List<Map<String, dynamic>>>{};
  for (final offer in offers) {
    final jobId = offer['jobId'] as String? ?? '';
    if (jobId.isEmpty) continue;
    grouped.putIfAbsent(jobId, () => []).add(offer);
  }
  return grouped;
}

int countUrgentToday(List<JobCard> jobs) {
  final now = DateTime.now();
  return jobs.where((job) {
    if (!job.isUrgent) return false;
    final created = job.createdAt;
    return created.year == now.year &&
        created.month == now.month &&
        created.day == now.day;
  }).length;
}

Map<String, int> summarizeJobsByCity(List<JobCard> jobs) {
  final counts = <String, int>{};
  for (final job in jobs) {
    final key = job.city?.trim().isNotEmpty == true ? job.city!.trim() : 'Belirtilmemiş';
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

Map<String, int> summarizeJobsByDistrict(List<JobCard> jobs) {
  final counts = <String, int>{};
  for (final job in jobs) {
    final city = job.city?.trim().isNotEmpty == true ? job.city!.trim() : '—';
    final district = job.district?.trim().isNotEmpty == true ? job.district!.trim() : 'Belirtilmemiş';
    final key = '$city / $district';
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

Map<String, int> summarizeJobsByCategory(List<JobCard> jobs) {
  final counts = <String, int>{};
  for (final job in jobs) {
    counts[job.category] = (counts[job.category] ?? 0) + 1;
  }
  return counts;
}

List<CrmAgentTask> buildAgentTasks({
  required List<UserModel> pendingProviders,
  required List<JobCard> urgentJobs,
  required List<JobCard> jobsWithoutOffer,
  List<JobCard> discoveryJobs = const [],
  List<JobCard> problematicJobs = const [],
  List<Map<String, dynamic>> recentOffers = const [],
  Map<String, JobCard> jobsById = const {},
}) {
  final tasks = <CrmAgentTask>[];

  for (final provider in pendingProviders.take(5)) {
    tasks.add(
      CrmAgentTask(
        title: 'Usta başvurusunu incele',
        subtitle: provider.displayName ?? provider.email,
        priority: 'yüksek',
        kind: 'provider_review',
        relatedId: provider.uid,
      ),
    );
  }

  for (final job in urgentJobs.take(5)) {
    tasks.add(
      CrmAgentTask(
        title: 'Acil iş takibi',
        subtitle: job.title,
        priority: 'acil',
        kind: 'urgent_job',
        relatedId: job.id,
      ),
    );
  }

  final sortedOffers = [...recentOffers]
    ..sort((a, b) {
      final aTime = _offerActivityTime(a);
      final bTime = _offerActivityTime(b);
      return bTime.compareTo(aTime);
    });

  for (final offer in sortedOffers.take(5)) {
    if (tasks.length >= 10) break;
    final jobId = offer['jobId'] as String? ?? '';
    if (jobId.isEmpty) continue;
    final job = jobsById[jobId];
    final providerName = offer['providerName'] as String? ?? 'Usta';
    final isUpdate = _offerWasUpdated(offer);
    tasks.add(
      CrmAgentTask(
        title: isUpdate ? 'Teklif güncellendi' : 'Yeni teklif geldi',
        subtitle: job?.title ?? '$providerName • $jobId',
        priority: 'yüksek',
        kind: 'offer_submitted',
        relatedId: jobId,
      ),
    );
  }

  for (final job in discoveryJobs.take(3)) {
    if (tasks.length >= 10) break;
    tasks.add(
      CrmAgentTask(
        title: 'Keşif gerektiren iş',
        subtitle: job.title,
        priority: 'yüksek',
        kind: 'discovery_required',
        relatedId: job.id,
      ),
    );
  }

  for (final job in problematicJobs.take(3)) {
    if (tasks.length >= 10) break;
    tasks.add(
      CrmAgentTask(
        title: 'Sorunlu iş',
        subtitle: job.title,
        priority: 'acil',
        kind: 'problematic_job',
        relatedId: job.id,
      ),
    );
  }

  for (final job in jobsWithoutOffer.take(3)) {
    if (tasks.length >= 10) break;
    tasks.add(
      CrmAgentTask(
        title: 'Teklif bekleyen iş',
        subtitle: job.title,
        priority: 'normal',
        kind: 'job_offer',
        relatedId: job.id,
      ),
    );
  }

  return tasks;
}

DateTime _offerActivityTime(Map<String, dynamic> offer) {
  return _parseFirestoreDate(offer['updatedAt']) ??
      _parseFirestoreDate(offer['createdAt']) ??
      DateTime.fromMillisecondsSinceEpoch(0);
}

DateTime? _parseFirestoreDate(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value;
  try {
    final converted = (value as dynamic).toDate();
    if (converted is DateTime) return converted;
  } catch (_) {}
  return null;
}

bool _offerWasUpdated(Map<String, dynamic> offer) {
  final created = _parseFirestoreDate(offer['createdAt']) ??
      DateTime.fromMillisecondsSinceEpoch(0);
  final updated = _parseFirestoreDate(offer['updatedAt']);
  if (updated == null) return false;
  return updated.isAfter(created.add(const Duration(seconds: 2)));
}

CrmProviderStatusSummary summarizeProviderStatuses({
  required List<UserModel> pendingProviders,
  required List<UserModel> activeProviders,
  required List<UserModel> allLoadedProviders,
}) {
  var rejectedOrSuspended = 0;
  for (final provider in allLoadedProviders) {
    final status = provider.providerStatus?.toLowerCase() ?? '';
    if (status == 'rejected' || status == 'suspended') {
      rejectedOrSuspended++;
    }
  }

  return CrmProviderStatusSummary(
    pendingReview: pendingProviders.length,
    approved: activeProviders.length,
    rejectedOrSuspended: rejectedOrSuspended,
  );
}

List<String> collectCities({
  required List<JobCard> jobs,
  required List<UserModel> providers,
}) {
  final values = <String>{};
  for (final job in jobs) {
    if (job.city?.trim().isNotEmpty == true) values.add(job.city!.trim());
  }
  for (final provider in providers) {
    if (provider.serviceCity?.trim().isNotEmpty == true) {
      values.add(provider.serviceCity!.trim());
    }
  }
  final sorted = values.toList()..sort();
  return sorted;
}

List<String> collectDistricts({
  required List<JobCard> jobs,
  required List<UserModel> providers,
  String cityFilter = '',
}) {
  final values = <String>{};
  for (final job in jobs) {
    if (cityFilter.isNotEmpty &&
        (job.city ?? '').toLowerCase() != cityFilter.toLowerCase()) {
      continue;
    }
    if (job.district?.trim().isNotEmpty == true) values.add(job.district!.trim());
  }
  for (final provider in providers) {
    if (cityFilter.isNotEmpty &&
        (provider.serviceCity ?? '').toLowerCase() != cityFilter.toLowerCase()) {
      continue;
    }
    values.addAll(provider.serviceDistricts ?? []);
  }
  final sorted = values.toList()..sort();
  return sorted;
}

List<String> collectCategories({
  required List<JobCard> jobs,
  required List<UserModel> providers,
}) {
  final values = <String>{};
  for (final job in jobs) {
    values.add(job.category);
  }
  for (final provider in providers) {
    if (provider.primaryCategory?.trim().isNotEmpty == true) {
      values.add(provider.primaryCategory!.trim());
    }
    values.addAll(provider.serviceCategories ?? []);
  }
  final sorted = values.toList()..sort();
  return sorted;
}

List<String> collectNeighborhoods({
  required List<JobCard> jobs,
  String cityFilter = '',
  String districtFilter = '',
}) {
  final values = <String>{};
  for (final job in jobs) {
    if (cityFilter.isNotEmpty &&
        (job.city ?? '').toLowerCase() != cityFilter.toLowerCase()) {
      continue;
    }
    if (districtFilter.isNotEmpty &&
        (job.district ?? '').toLowerCase() != districtFilter.toLowerCase()) {
      continue;
    }
    if (job.neighborhood?.trim().isNotEmpty == true) {
      values.add(job.neighborhood!.trim());
    }
  }
  return values.toList()..sort();
}

List<JobCard> jobsForTab(List<JobCard> jobs, CrmJobsTabPreset tab) {
  switch (tab) {
    case CrmJobsTabPreset.all:
      return jobs;
    case CrmJobsTabPreset.newOpen:
      return adminOpenJobs(jobs);
    case CrmJobsTabPreset.waitingOffer:
      return jobsWaitingForOffer(adminOpenJobs(jobs));
    case CrmJobsTabPreset.hasOffers:
      return jobsWithOffersReceived(jobs);
    case CrmJobsTabPreset.paymentPending:
      return jobsPaymentPending(jobs);
    case CrmJobsTabPreset.active:
      return jobsActiveWorkflow(jobs);
    case CrmJobsTabPreset.otpPending:
      return jobsOtpPending(jobs);
    case CrmJobsTabPreset.completed:
      return jobsCompleted(jobs);
    case CrmJobsTabPreset.cancelledProblem:
      return jobsCancelledOrProblematic(jobs);
    case CrmJobsTabPreset.discovery:
      return discoveryRequiredJobs(jobs);
  }
}

List<JobCard> jobsPaymentPending(List<JobCard> jobs) {
  return jobs.where((job) {
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return status == JobStatusValue.paymentPending ||
        (status == JobStatusValue.offerAccepted &&
            job.paymentStatus != PaymentStatus.odemeAlindi &&
            job.paymentStatus != PaymentStatus.mockPaid);
  }).toList();
}

List<JobCard> jobsOtpPending(List<JobCard> jobs) {
  return jobs.where((job) {
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return status == JobStatusValue.otpPending ||
        status == JobStatusValue.workCompleted;
  }).toList();
}

List<JobCard> jobsCompleted(List<JobCard> jobs) {
  return jobs.where((job) {
    return JobStatusMapper.normalize(job.firestoreStatus) == JobStatusValue.completed;
  }).toList();
}

List<JobCard> jobsCancelledOrProblematic(List<JobCard> jobs) {
  return jobs.where((job) {
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    return status == JobStatusValue.cancelled ||
        status == JobStatusValue.disputed ||
        job.riskTags.isNotEmpty;
  }).toList();
}

List<JobCard> jobsActiveWorkflow(List<JobCard> jobs) {
  return jobs.where((job) {
    if (JobStatusMapper.isTerminal(job.firestoreStatus, job: job)) return false;
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    if (status == JobStatusValue.completed ||
        status == JobStatusValue.cancelled ||
        status == JobStatusValue.expired) {
      return false;
    }
    return JobStatusMapper.isAcceptedOrLater(job.firestoreStatus, job: job) &&
        status != JobStatusValue.otpPending;
  }).toList();
}

int countNewJobsToday(List<JobCard> jobs) {
  final now = DateTime.now();
  return jobs.where((job) {
    final created = job.createdAt;
    return created.year == now.year &&
        created.month == now.month &&
        created.day == now.day;
  }).length;
}

int countPaymentPending(List<JobCard> jobs) => jobsPaymentPending(jobs).length;

int countOtpPending(List<JobCard> jobs) => jobsOtpPending(jobs).length;

int countCompletedJobs(List<JobCard> jobs) => jobsCompleted(jobs).length;

List<JobCard> sortJobsForAdminList(List<JobCard> jobs, {CrmJobsTabPreset? tab}) {
  final copy = List<JobCard>.from(jobs);
  if (tab == CrmJobsTabPreset.completed) {
    copy.sort((a, b) {
      final aTime = a.updatedAt ?? a.createdAt;
      final bTime = b.updatedAt ?? b.createdAt;
      return bTime.compareTo(aTime);
    });
    return copy;
  }
  if (tab == CrmJobsTabPreset.active) {
    copy.sort((a, b) {
      final aTime = a.updatedAt ?? a.createdAt;
      final bTime = b.updatedAt ?? b.createdAt;
      return bTime.compareTo(aTime);
    });
    return copy;
  }
  return JobListSorting.sortNewestFirst(copy);
}

class CrmAccountingSnapshot {
  const CrmAccountingSnapshot({
    this.todayCustomerTotal = 0,
    this.todayPlatformFeeNet = 0,
    this.todayProviderPayoutPending = 0,
    this.completedTodayCount = 0,
  });

  final double todayCustomerTotal;
  final double todayPlatformFeeNet;
  final double todayProviderPayoutPending;
  final int completedTodayCount;
}

CrmAccountingSnapshot computeAccountingSnapshot({
  required List<JobCard> jobs,
  required List<Map<String, dynamic>> offers,
  bool includeTestData = false,
}) {
  final now = DateTime.now();
  final offersByJob = groupOffersByJobId(offers);
  var customerTotal = 0.0;
  var platformFeeNet = 0.0;
  var providerPayoutPending = 0.0;
  var completedToday = 0;

  for (final job in jobs) {
    if (!includeTestData && isTestJob(job)) continue;
    final status = JobStatusMapper.normalize(job.firestoreStatus);
    if (status != JobStatusValue.completed) {
      if (JobStatusMapper.isAcceptedOrLater(job.firestoreStatus, job: job) &&
          job.payoutStatus != 'mock_completed' &&
          job.payoutStatus != 'payout_paid') {
        final jobOffers = offersByJob[job.id] ?? [];
        Map<String, dynamic>? accepted;
        for (final offer in jobOffers) {
          if (offer['status'] == 'accepted') {
            accepted = offer;
            break;
          }
        }
        accepted ??= jobOffers.isNotEmpty ? jobOffers.first : null;
        if (accepted != null) {
          final snap = OfferPricingSnapshot.fromOfferMap(accepted);
          providerPayoutPending += snap.providerPayoutAmount;
        }
      }
      continue;
    }

    final completedAt = job.updatedAt ?? job.createdAt;
    final isToday = completedAt.year == now.year &&
        completedAt.month == now.month &&
        completedAt.day == now.day;
    if (!isToday) continue;

    completedToday++;
    final jobOffers = offersByJob[job.id] ?? [];
    Map<String, dynamic>? acceptedOffer;
    for (final offer in jobOffers) {
      if (offer['status'] == 'accepted') {
        acceptedOffer = offer;
        break;
      }
    }
    acceptedOffer ??= jobOffers.isNotEmpty ? jobOffers.first : null;
    if (acceptedOffer == null) continue;

    final snap = OfferPricingSnapshot.fromOfferMap(acceptedOffer);
    customerTotal += snap.customerTotal;
    platformFeeNet += snap.platformFeeNet;
  }

  return CrmAccountingSnapshot(
    todayCustomerTotal: customerTotal,
    todayPlatformFeeNet: platformFeeNet,
    todayProviderPayoutPending: providerPayoutPending,
    completedTodayCount: completedToday,
  );
}

String formatMoneyTry(double value) {
  if (value <= 0) return '0 ₺';
  return '${value.toStringAsFixed(0)} ₺';
}

String shortJobId(String id) {
  if (id.length <= 8) return id;
  return id.substring(0, 8);
}

String formatDateTime(DateTime? value) {
  if (value == null) return '—';
  final local = value.toLocal();
  final day = local.day.toString().padLeft(2, '0');
  final month = local.month.toString().padLeft(2, '0');
  final hour = local.hour.toString().padLeft(2, '0');
  final minute = local.minute.toString().padLeft(2, '0');
  return '$day.$month.${local.year} $hour:$minute';
}
