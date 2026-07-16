import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/customer_job_matcher.dart';
import 'package:cleanza/core/marketplace/emergency_job_ux.dart';
import 'package:cleanza/core/marketplace/emergency_request_builder.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

JobCard _emergencyJob({
  String id = 'job-emergency-1',
  String status = JobLifecycleStatus.waitingOffers,
  DateTime? createdAt,
}) {
  return JobCard(
    id: id,
    customerId: 'customer-1',
    title: 'Acil: Elektrik',
    description: 'Acil arıza var.',
    category: 'Elektrik',
    location: 'Konak, İzmir',
    createdAt: createdAt ?? DateTime.now(),
    firestoreStatus: status,
    urgency: JobUrgency.hemen,
  );
}

void main() {
  group('EmergencyJobUx', () {
    test('search animation lasts 2 seconds', () {
      expect(EmergencyJobUx.searchAnimationDuration, const Duration(seconds: 2));
    });

    test('waiting screen uses required Turkish copy', () {
      expect(EmergencyJobUx.waitingTitle, 'Acil Talebiniz Oluşturuldu');
      expect(EmergencyJobUx.waitingStatusLabel, 'Teklif Bekliyor');
      expect(
        EmergencyJobUx.waitingPrimaryText,
        contains('Ustalar teklif verdikçe burada görebilirsiniz'),
      );
      expect(
        EmergencyJobUx.waitingSecondaryText,
        'Bu ekranı kapatsanız bile talebiniz aktif kalır.',
      );
      expect(
        EmergencyJobUx.noOffersYetText,
        'Henüz teklif gelmedi. Uygun ustalar bilgilendirildi.',
      );
      expect(EmergencyJobUx.cancelButtonLabel, 'İşi Kapat / İptal Et');
      expect(EmergencyJobUx.cancelDialogTitle, 'İş iptal edilsin mi?');
      expect(EmergencyJobUx.cancelDialogConfirm, 'Evet, İptal Et');
    });

    test('search messages avoid misleading provider-found copy', () {
      for (final message in EmergencyJobUx.searchStatusMessages) {
        expect(message.toLowerCase(), isNot(contains('uygun usta bulundu')));
      }
      expect(
        EmergencyJobUx.searchStatusMessages.last,
        'Talebiniz uygun ustalara iletiliyor...',
      );
    });

    test('isActiveEmergencyJob tracks open emergency offers', () {
      expect(
        EmergencyJobUx.isActiveEmergencyJob(
          _emergencyJob(status: JobLifecycleStatus.waitingOffers),
        ),
        isTrue,
      );
      expect(
        EmergencyJobUx.isActiveEmergencyJob(
          _emergencyJob(status: JobLifecycleStatus.cancelled),
        ),
        isFalse,
      );
      expect(
        EmergencyJobUx.isActiveEmergencyJob(
          _emergencyJob(status: JobLifecycleStatus.waitingOffers)
              .copyWith(title: 'Normal iş', urgency: JobUrgency.planli),
        ),
        isFalse,
      );
    });

    test('active emergency jobs stay in customer active jobs list', () {
      final jobs = CustomerJobMatcher.filterActiveJobs([
        _emergencyJob(),
        _emergencyJob(id: 'old-job', createdAt: DateTime.now().subtract(const Duration(days: 8))),
      ]);

      expect(jobs.length, 1);
      expect(jobs.first.id, 'job-emergency-1');
    });

    test('emergency payload starts in waiting_offers status', () {
      final payload = EmergencyRequestBuilder.buildFirestorePayload(
        jobId: 'job-1',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        category: 'Elektrik',
        description: 'Acil elektrik arızası var.',
        location: EmergencyRequestBuilder.resolveLocation(
          user: UserModel(
            uid: 'customer-1',
            email: 'c@test.com',
            userType: 'customer',
            city: 'İzmir',
            district: 'Konak',
            createdAt: DateTime(2024),
          ),
        ),
      );

      expect(payload['status'], JobLifecycleStatus.waitingOffers);
      expect(payload['urgency'], 'emergency');
    });
  });
}
