import '../../core/marketplace/job_status_mapper.dart';
import '../../core/pricing/offer_pricing_snapshot.dart';
import '../../models/job_card.dart';
import '../../screens/crm/crm_dashboard_data.dart';

enum CrmAccountingDatePreset {
  today,
  yesterday,
  thisWeek,
  thisMonth,
  custom,
}

extension CrmAccountingDatePresetX on CrmAccountingDatePreset {
  String get label => switch (this) {
        CrmAccountingDatePreset.today => 'Bugün',
        CrmAccountingDatePreset.yesterday => 'Dün',
        CrmAccountingDatePreset.thisWeek => 'Bu hafta',
        CrmAccountingDatePreset.thisMonth => 'Bu ay',
        CrmAccountingDatePreset.custom => 'Özel tarih',
      };
}

class CrmAccountingFilters {
  const CrmAccountingFilters({
    this.datePreset = CrmAccountingDatePreset.thisMonth,
    this.dateFrom,
    this.dateTo,
    this.city = '',
    this.district = '',
    this.category = '',
    this.providerId = '',
    this.paymentStatus = '',
    this.payoutStatus = '',
    this.showTestData = false,
  });

  final CrmAccountingDatePreset datePreset;
  final DateTime? dateFrom;
  final DateTime? dateTo;
  final String city;
  final String district;
  final String category;
  final String providerId;
  final String paymentStatus;
  final String payoutStatus;
  final bool showTestData;

  CrmAccountingFilters copyWith({
    CrmAccountingDatePreset? datePreset,
    DateTime? dateFrom,
    DateTime? dateTo,
    String? city,
    String? district,
    String? category,
    String? providerId,
    String? paymentStatus,
    String? payoutStatus,
    bool? showTestData,
    bool clearDateFrom = false,
    bool clearDateTo = false,
  }) {
    return CrmAccountingFilters(
      datePreset: datePreset ?? this.datePreset,
      dateFrom: clearDateFrom ? null : (dateFrom ?? this.dateFrom),
      dateTo: clearDateTo ? null : (dateTo ?? this.dateTo),
      city: city ?? this.city,
      district: district ?? this.district,
      category: category ?? this.category,
      providerId: providerId ?? this.providerId,
      paymentStatus: paymentStatus ?? this.paymentStatus,
      payoutStatus: payoutStatus ?? this.payoutStatus,
      showTestData: showTestData ?? this.showTestData,
    );
  }

  (DateTime?, DateTime?) resolveRange() {
    final now = DateTime.now();
    final todayStart = DateTime(now.year, now.month, now.day);
    switch (datePreset) {
      case CrmAccountingDatePreset.today:
        return (todayStart, todayStart.add(const Duration(days: 1)));
      case CrmAccountingDatePreset.yesterday:
        final y = todayStart.subtract(const Duration(days: 1));
        return (y, todayStart);
      case CrmAccountingDatePreset.thisWeek:
        final weekStart = todayStart.subtract(Duration(days: now.weekday - 1));
        return (weekStart, todayStart.add(const Duration(days: 1)));
      case CrmAccountingDatePreset.thisMonth:
        return (DateTime(now.year, now.month), DateTime(now.year, now.month + 1));
      case CrmAccountingDatePreset.custom:
        return (dateFrom, dateTo?.add(const Duration(days: 1)));
    }
  }
}

class CrmCompletedJobRow {
  const CrmCompletedJobRow({
    required this.job,
    required this.snapshot,
    required this.completedAt,
    this.customerName = '',
    this.providerName = '',
    this.isTest = false,
  });

  final JobCard job;
  final OfferPricingSnapshot snapshot;
  final DateTime completedAt;
  final String customerName;
  final String providerName;
  final bool isTest;
}

class CrmAccountingReport {
  const CrmAccountingReport({
    this.totalCustomerCollection = 0,
    this.totalPlatformFeeNet = 0,
    this.totalPlatformFeeVat = 0,
    this.totalIyzicoFee = 0,
    this.totalProviderPayout = 0,
    this.estimatedNetRevenue = 0,
    this.pendingCollection = 0,
    this.pendingProviderPayout = 0,
    this.completedCount = 0,
    this.cancelRiskCount = 0,
    this.completedRows = const [],
    this.testRows = const [],
    this.payoutPendingRows = const [],
  });

  final double totalCustomerCollection;
  final double totalPlatformFeeNet;
  final double totalPlatformFeeVat;
  final double totalIyzicoFee;
  final double totalProviderPayout;
  final double estimatedNetRevenue;
  final double pendingCollection;
  final double pendingProviderPayout;
  final int completedCount;
  final int cancelRiskCount;
  final List<CrmCompletedJobRow> completedRows;
  final List<CrmCompletedJobRow> testRows;
  final List<CrmCompletedJobRow> payoutPendingRows;
}

OfferPricingSnapshot? pricingForJob(
  JobCard job,
  Map<String, List<Map<String, dynamic>>> offersByJob,
) {
  final jobOffers = offersByJob[job.id] ?? [];
  Map<String, dynamic>? accepted;
  for (final offer in jobOffers) {
    if (offer['status'] == 'accepted') {
      accepted = offer;
      break;
    }
  }
  if (accepted == null && job.acceptedOfferId != null) {
    for (final offer in jobOffers) {
      if (offer['id'] == job.acceptedOfferId) {
        accepted = offer;
        break;
      }
    }
  }
  accepted ??= jobOffers.isNotEmpty ? jobOffers.first : null;
  if (accepted == null) return null;
  final snap = OfferPricingSnapshot.fromOfferMap(accepted);
  if (snap.providerAmount <= 0 && snap.customerTotal <= 0) return null;
  return snap;
}

CrmAccountingReport buildAccountingReport({
  required List<JobCard> jobs,
  required List<Map<String, dynamic>> offers,
  required CrmAccountingFilters filters,
  Map<String, String> customerNames = const {},
  Map<String, String> providerNames = const {},
}) {
  final offersByJob = groupOffersByJobId(offers);
  final (rangeStart, rangeEnd) = filters.resolveRange();

  bool inRange(DateTime? dt) {
    if (dt == null) return false;
    if (rangeStart != null && dt.isBefore(rangeStart)) return false;
    if (rangeEnd != null && !dt.isBefore(rangeEnd)) return false;
    return true;
  }

  var totalCustomer = 0.0;
  var totalFeeNet = 0.0;
  var totalFeeVat = 0.0;
  var totalIyzico = 0.0;
  var totalPayout = 0.0;
  var pendingCollection = 0.0;
  var pendingPayout = 0.0;
  var completedCount = 0;
  var cancelRisk = 0;

  final completedRows = <CrmCompletedJobRow>[];
  final testRows = <CrmCompletedJobRow>[];
  final payoutPendingRows = <CrmCompletedJobRow>[];

  for (final job in jobs) {
    if (filters.city.isNotEmpty && (job.city ?? '') != filters.city) continue;
    if (filters.district.isNotEmpty && (job.district ?? '') != filters.district) {
      continue;
    }
    if (filters.category.isNotEmpty && job.category != filters.category) continue;
    if (filters.providerId.isNotEmpty &&
        job.acceptedProviderId != filters.providerId &&
        job.providerId != filters.providerId) {
      continue;
    }
    if (filters.paymentStatus.isNotEmpty &&
        job.paymentStatus.name != filters.paymentStatus) {
      continue;
    }
    if (filters.payoutStatus.isNotEmpty && job.payoutStatus != filters.payoutStatus) {
      continue;
    }

    final test = isTestJob(job);
    if (test && !filters.showTestData) {
      continue;
    }

    final snap = pricingForJob(job, offersByJob);
    final status = JobStatusMapper.normalize(job.firestoreStatus);

    if (status == JobStatusValue.cancelled || status == JobStatusValue.disputed) {
      cancelRisk++;
    }

    if (status == JobStatusValue.paymentPending ||
        (status == JobStatusValue.offerAccepted &&
            job.paymentStatus != PaymentStatus.odemeAlindi &&
            job.paymentStatus != PaymentStatus.mockPaid)) {
      if (!test && snap != null) {
        pendingCollection += snap.customerTotal;
      }
    }

    // Tamamlanan (status == completed) ama hakedişi hâlâ ödenmemiş işler
    // BURADA görünmeli — ödeme çıkışının asıl gerekli olduğu an tam olarak
    // bu. Önceden "status != completed" şartı vardı, yani iş tamamlanır
    // tamamlanmaz bu listeden düşüyordu ve muhasebe ekranında hiç
    // görünmüyordu (2026-10-07, gerçek iki iş — KCxaamXMXlvgIyiwTG1H,
    // qDdX9KznKHvno9Met1Gu — ile doğrulandı).
    if (JobStatusMapper.isAcceptedOrLater(job.firestoreStatus, job: job) &&
        job.payoutStatus != 'payout_paid' &&
        job.payoutStatus != 'mock_completed') {
      if (!test && snap != null) {
        pendingPayout += snap.providerPayoutAmount;
        payoutPendingRows.add(
          CrmCompletedJobRow(
            job: job,
            snapshot: snap,
            completedAt: job.updatedAt ?? job.createdAt,
            customerName: customerNames[job.customerId] ?? job.customerId,
            providerName: providerNames[job.acceptedProviderId ?? ''] ?? '—',
            isTest: test,
          ),
        );
      }
    }

    if (status != JobStatusValue.completed) continue;

    final completedAt = job.workflow?.completedAt ?? job.updatedAt ?? job.createdAt;
    if (!inRange(completedAt)) continue;

    if (snap == null) continue;

    final row = CrmCompletedJobRow(
      job: job,
      snapshot: snap,
      completedAt: completedAt,
      customerName: customerNames[job.customerId] ?? job.customerId,
      providerName: providerNames[job.acceptedProviderId ?? ''] ?? '—',
      isTest: test,
    );

    if (test) {
      testRows.add(row);
      if (!filters.showTestData) continue;
    }

    completedCount++;
    completedRows.add(row);
    totalCustomer += snap.customerTotal;
    totalFeeNet += snap.platformFeeNet;
    totalFeeVat += snap.platformFeeVat;
    totalIyzico += snap.iyzicoFeeGross;
    totalPayout += snap.providerPayoutAmount;
  }

  final estimatedNet = totalFeeNet - totalIyzico;

  return CrmAccountingReport(
    totalCustomerCollection: totalCustomer,
    totalPlatformFeeNet: totalFeeNet,
    totalPlatformFeeVat: totalFeeVat,
    totalIyzicoFee: totalIyzico,
    totalProviderPayout: totalPayout,
    estimatedNetRevenue: estimatedNet,
    pendingCollection: pendingCollection,
    pendingProviderPayout: pendingPayout,
    completedCount: completedCount,
    cancelRiskCount: cancelRisk,
    completedRows: completedRows,
    testRows: testRows,
    payoutPendingRows: payoutPendingRows,
  );
}
