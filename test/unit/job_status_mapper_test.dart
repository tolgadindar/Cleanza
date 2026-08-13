import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/job_address_privacy.dart';
import 'package:cleanza/core/marketplace/job_kind.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/marketplace/provider_job_matcher.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

JobCard _job({
  required String status,
  PaymentStatus payment = PaymentStatus.odemeAlinmadi,
  DateTime? createdAt,
  JobUrgency urgency = JobUrgency.planli,
  String? acceptedProviderId,
  bool addressLocked = true,
}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: urgency == JobUrgency.hemen ? 'Acil: Elektrik' : 'Elektrik arızası',
    description: 'Açıklama',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    publicLocationText: 'Konak, İzmir',
    privateLocation: 'Atatürk Cad. No:12 Konak İzmir',
    createdAt: createdAt ?? DateTime.now(),
    firestoreStatus: status,
    paymentStatus: payment,
    urgency: urgency,
    addressLocked: addressLocked,
    acceptedProviderId: acceptedProviderId,
  );
}

UserModel _provider() {
  return UserModel(
    uid: 'provider-1',
    email: 'usta@test.com',
    displayName: 'Usta',
    userType: 'provider',
    createdAt: DateTime(2024),
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    canReceiveScheduledJobs: true,
    serviceCity: 'İzmir',
    serviceDistricts: const ['Konak'],
    serviceCategories: const ['Elektrik'],
  );
}

void main() {
  group('JobStatusMapper labels', () {
    test('each status maps to correct Turkish label', () {
      expect(JobStatusMapper.turkishLabel(JobStatusValue.draft), 'Taslak');
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.waitingOffers),
        'Ustalardan teklif bekleniyor',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.offerReceived),
        'Teklifleri incelemeniz gerekiyor',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.paymentPending),
        'Ödeme bekleniyor',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.offerAccepted),
        'Ustanız işe hazırlanıyor',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.providerOnTheWay),
        'Ustanız yola çıktı',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.workStarted),
        'Usta çalışıyor',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.workCompleted),
        'İş tamamlandı',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.otpPending),
        'Tamamlama kodu bekleniyor',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.completed),
        'Tamamlandı',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.cancelled),
        'İptal Edildi',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.expired),
        'Süresi Doldu',
      );
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.disputed),
        'İtiraz / İnceleme',
      );
    });

    test('invalid status falls back safely', () {
      expect(
        JobStatusMapper.turkishLabel('totally_unknown_status'),
        JobStatusValue.unknownLabel,
      );
    });
  });

  group('JobStatusMapper emergency', () {
    test('emergency job shows urgency label but keeps normal status', () {
      final job = _job(
        status: JobStatusValue.waitingOffers,
        urgency: JobUrgency.hemen,
      );
      expect(JobStatusMapper.urgencyLabel(job), contains('Acil İş'));
      expect(
        JobStatusMapper.turkishLabelForJob(job),
        'Ustalardan teklif bekleniyor',
      );
      expect(JobKind.isEmergency(job), isTrue);
    });
  });

  group('JobStatusMapper payment and address', () {
    test('address remains hidden before payment success', () {
      final job = _job(
        status: JobStatusValue.offerAccepted,
        acceptedProviderId: 'provider-1',
        addressLocked: true,
        payment: PaymentStatus.odemeAlinmadi,
      );
      expect(JobStatusMapper.resolveStatus(job), JobStatusValue.paymentPending);
      expect(
        JobAddressPrivacy.canViewFullAddress(job, viewerUid: 'provider-1'),
        isFalse,
      );
    });

    test('payment success moves job to offer_accepted', () {
      final unpaid = _job(
        status: JobStatusValue.paymentPending,
        payment: PaymentStatus.odemeAlinmadi,
      );
      expect(
        JobStatusMapper.resolveStatus(unpaid),
        JobStatusValue.paymentPending,
      );

      final paid = _job(
        status: JobStatusValue.paymentPending,
        payment: PaymentStatus.odemeAlindi,
        acceptedProviderId: 'provider-1',
        addressLocked: false,
      );
      expect(JobStatusMapper.resolveStatus(paid), JobStatusValue.offerAccepted);
      expect(
        JobAddressPrivacy.canViewFullAddress(paid, viewerUid: 'provider-1'),
        isTrue,
      );
    });
  });

  group('JobStatusMapper cancellation', () {
    test('provider_on_the_way cannot be customer-cancelled', () {
      final job = _job(status: JobStatusValue.providerOnTheWay);
      expect(
        JobStatusMapper.canCustomerCancel(job, actorUid: job.customerId),
        isFalse,
      );
    });

    test('offer_accepted before departure can be cancelled', () {
      final job = _job(status: JobStatusValue.offerAccepted);
      expect(
        JobStatusMapper.canCustomerCancel(job, actorUid: job.customerId),
        isTrue,
      );
    });
  });

  group('JobStatusMapper provider listings', () {
    test('cancelled jobs disappear from active provider listings', () {
      final job = _job(status: JobStatusValue.cancelled);
      expect(JobStatusMapper.isVisibleInActiveProviderListings(job), isFalse);
      expect(ProviderJobMatcher.filterRecentOpenJobs([job]), isEmpty);
    });

    test('expired jobs disappear from active provider listings', () {
      final job = _job(status: JobStatusValue.expired);
      expect(JobStatusMapper.isVisibleInActiveProviderListings(job), isFalse);
      expect(ProviderJobMatcher.filterRecentOpenJobs([job]), isEmpty);
    });

    test('jobs older than 7 days move out of active listing', () {
      final oldJob = _job(
        status: JobStatusValue.waitingOffers,
        createdAt: DateTime.now().subtract(const Duration(days: 8)),
      );
      final now = DateTime.now();
      expect(JobStatusMapper.isWithinListingWindow(oldJob, now: now), isFalse);
      expect(
        JobStatusMapper.isVisibleInActiveProviderListings(oldJob, now: now),
        isFalse,
      );
      expect(
        ProviderJobMatcher.filterRecentOpenJobs([oldJob], now: now),
        isEmpty,
      );
    });

    test('recent open jobs remain visible to matching provider', () {
      final job = _job(status: JobStatusValue.waitingOffers);
      final provider = _provider();
      expect(JobStatusMapper.isVisibleInActiveProviderListings(job), isTrue);
      expect(
        ProviderJobMatcher.filterVisibleJobs(
          provider: provider,
          rawJobs: [job],
        ),
        isNotEmpty,
      );
    });
  });
}
