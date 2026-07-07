import '../../core/marketplace/job_status_mapper.dart';
import '../../models/job_card.dart';
import '../../models/user_model.dart';

class CrmDashboardFilters {
  const CrmDashboardFilters({
    this.city = '',
    this.district = '',
    this.category = '',
    this.status = '',
    this.search = '',
  });

  final String city;
  final String district;
  final String category;
  final String status;
  final String search;

  CrmDashboardFilters copyWith({
    String? city,
    String? district,
    String? category,
    String? status,
    String? search,
  }) {
    return CrmDashboardFilters(
      city: city ?? this.city,
      district: district ?? this.district,
      category: category ?? this.category,
      status: status ?? this.status,
      search: search ?? this.search,
    );
  }

  bool get hasActiveFilters =>
      city.isNotEmpty ||
      district.isNotEmpty ||
      category.isNotEmpty ||
      status.isNotEmpty ||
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

List<JobCard> filterJobs(
  List<JobCard> jobs,
  CrmDashboardFilters filters, {
  Map<String, UserModel>? customersById,
}) {
  return jobs.where((job) {
    if (filters.city.isNotEmpty &&
        (job.city ?? '').toLowerCase() != filters.city.toLowerCase()) {
      return false;
    }
    if (filters.district.isNotEmpty &&
        (job.district ?? '').toLowerCase() != filters.district.toLowerCase()) {
      return false;
    }
    if (filters.category.isNotEmpty &&
        job.category.toLowerCase() != filters.category.toLowerCase()) {
      return false;
    }
    if (filters.status.isNotEmpty &&
        job.status.name.toLowerCase() != filters.status.toLowerCase()) {
      return false;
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

String formatDateTime(DateTime? value) {
  if (value == null) return '—';
  final local = value.toLocal();
  final day = local.day.toString().padLeft(2, '0');
  final month = local.month.toString().padLeft(2, '0');
  final hour = local.hour.toString().padLeft(2, '0');
  final minute = local.minute.toString().padLeft(2, '0');
  return '$day.$month.${local.year} $hour:$minute';
}
