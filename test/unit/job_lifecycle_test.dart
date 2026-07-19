import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/models/job_card.dart';

void main() {
  group('JobLifecycle', () {
    test('returns Turkish labels', () {
      expect(
        JobLifecycle.turkishLabel(JobLifecycleStatus.waitingOffers),
        'Ustalardan teklif bekleniyor',
      );
      expect(
        JobLifecycle.turkishLabel(JobLifecycleStatus.offerSubmitted),
        'Teklifleri incelemeniz gerekiyor',
      );
      expect(
        JobLifecycle.turkishLabel(JobLifecycleStatus.providerOnTheWay),
        'Ustanız yola çıktı',
      );
      expect(
        JobLifecycle.turkishLabel(JobLifecycleStatus.workStarted),
        'Usta çalışıyor',
      );
      expect(
        JobLifecycle.turkishLabel(JobLifecycleStatus.workCompletedWaitingOtp),
        'Tamamlama kodu bekleniyor',
      );
      expect(
        JobLifecycle.turkishLabel(JobLifecycleStatus.completed),
        'Tamamlandı',
      );
      expect(
        JobLifecycle.turkishLabel(JobLifecycleStatus.cancelled),
        'İptal Edildi',
      );
    });

    test('offer accepted shows payment pending before payment', () {
      final job = JobCard(
        id: 'job-1',
        customerId: 'customer-1',
        title: 'Test',
        description: 'Test',
        category: 'Elektrik',
        location: 'Konak, İzmir',
        createdAt: DateTime.now(),
        firestoreStatus: JobLifecycleStatus.offerAccepted,
        paymentStatus: PaymentStatus.odemeAlinmadi,
      );
      expect(
        JobLifecycle.turkishLabel(JobLifecycleStatus.offerAccepted, job: job),
        'Ödeme bekleniyor',
      );
    });

    test('allows valid provider transitions', () {
      expect(
        JobLifecycle.canTransition(
          JobLifecycleStatus.offerAccepted,
          JobLifecycleStatus.providerOnTheWay,
        ),
        isTrue,
      );
      expect(
        JobLifecycle.canTransition(
          JobLifecycleStatus.providerOnTheWay,
          JobStatusValue.providerArrived,
        ),
        isTrue,
      );
      expect(
        JobLifecycle.canTransition(
          JobStatusValue.providerArrived,
          JobLifecycleStatus.workStarted,
        ),
        isTrue,
      );
      expect(
        JobLifecycle.canTransition(
          JobLifecycleStatus.workStarted,
          JobStatusValue.workCompleted,
        ),
        isTrue,
      );
    });

    test('rejects invalid provider transitions', () {
      expect(
        JobLifecycle.canTransition(
          JobLifecycleStatus.offerAccepted,
          JobLifecycleStatus.workStarted,
        ),
        isFalse,
      );
      expect(
        JobLifecycle.canTransition(
          JobLifecycleStatus.providerOnTheWay,
          JobLifecycleStatus.workStarted,
        ),
        isFalse,
      );
      expect(
        JobLifecycle.canTransition(
          JobLifecycleStatus.waitingOffers,
          JobLifecycleStatus.workStarted,
        ),
        isFalse,
      );
    });

    test('provider action labels are Turkish', () {
      expect(
        JobLifecycle.providerActionButtonLabel(
          JobLifecycleStatus.offerAccepted,
        ),
        'Yola Çık',
      );
      expect(
        JobLifecycle.providerActionButtonLabel(
          JobLifecycleStatus.providerOnTheWay,
        ),
        'Ulaştım',
      );
      expect(
        JobLifecycle.providerActionButtonLabel(JobStatusValue.providerArrived),
        'Başladım',
      );
      expect(
        JobLifecycle.providerActionButtonLabel(JobLifecycleStatus.workStarted),
        'İşi Bitirdim',
      );
    });
  });
}
