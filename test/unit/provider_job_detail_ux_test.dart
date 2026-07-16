import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/jobs/job_display_formatter.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/provider_job_detail_ux.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/core/marketplace/provider_job_matcher.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

JobCard _emergencyJob() {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: 'Acil: Elektrik',
    description: 'Sigorta atıyor',
    category: 'Elektrik',
    serviceType: 'Elektrik',
    city: 'İzmir',
    district: 'Konak',
    location: 'Konak, İzmir',
    createdAt: DateTime.now(),
    firestoreStatus: JobLifecycleStatus.waitingOffers,
    urgency: JobUrgency.hemen,
  );
}

JobCard _normalJob() {
  return JobCard(
    id: 'job-2',
    customerId: 'customer-1',
    title: 'Elektrik arızası',
    description: 'Priz çalışmıyor',
    category: 'Elektrik',
    serviceType: 'Elektrik',
    city: 'İzmir',
    district: 'Konak',
    location: 'Konak, İzmir',
    createdAt: DateTime.now(),
    firestoreStatus: JobLifecycleStatus.waitingOffers,
  );
}

UserModel _regularProvider() {
  return UserModel(
    uid: 'provider-1',
    email: 'p@test.com',
    userType: 'provider',
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    serviceCategories: const ['Elektrik'],
    serviceCity: 'İzmir',
    serviceDistricts: const ['Konak'],
    providerDocuments: const {
      'documentsUploaded': true,
      'documentsApproved': true,
    },
    createdAt: DateTime(2024),
  );
}

void main() {
  group('ProviderJobDetailUx', () {
    test('emergency detail title uses category and service type', () {
      expect(ProviderJobDetailUx.detailTitle(_emergencyJob()), 'Elektrik - Elektrik');
    });

    test('emergency job shows 1-3 hour urgency text', () {
      expect(
        JobDisplayFormatter.formatUrgencyLabel(_emergencyJob()),
        contains('1-3 saat'),
      );
      expect(ProviderJobDetailUx.emergencyInfoBox, contains('1-3 saat'));
    });

    test('normal job shows planned urgency label', () {
      expect(JobDisplayFormatter.formatUrgencyLabel(_normalJob()), 'Planlı İş');
    });

    test('does not use misleading acil yetki wording', () {
      expect(ProviderJobDetailUx.emergencyInfoBox.toLowerCase(), isNot(contains('acil yetki')));
      expect(
        ProviderJobDetailUx.offerBlockedMessage(_regularProvider(), _emergencyJob()).toLowerCase(),
        isNot(contains('acil yetki')),
      );
    });

    test('provider without emergency permission sees offer blocked message', () {
      expect(
        ProviderJobDetailUx.offerBlockedMessage(_regularProvider(), _emergencyJob()),
        'Bu işe teklif verme yetkiniz bulunmuyor.',
      );
    });

    test('status chip uses Turkish lifecycle label', () {
      expect(
        ProviderJobDetailUx.statusChipLabel(_emergencyJob()),
        'Ustalardan teklif bekleniyor',
      );
    });

    test('detail rows include category service city district urgency', () {
      final rows = JobDisplayFormatter.formatJobDetailRows(_emergencyJob());
      final labels = rows.map((row) => row.label).toList();
      expect(labels, containsAll(['Kategori', 'Hizmet Türü', 'İl', 'İlçe', 'Aciliyet']));
    });
    test('cancelled job disappears from active provider listings', () {
      final cancelled = JobCard(
        id: 'job-cancelled',
        customerId: 'customer-1',
        title: 'Acil: Elektrik',
        description: 'Açıklama',
        category: 'Elektrik',
        location: 'Konak, İzmir',
        createdAt: DateTime.now(),
        firestoreStatus: JobLifecycleStatus.cancelled,
      );
      final visible = ProviderJobMatcher.filterRecentOpenJobs([cancelled]);
      expect(visible, isEmpty);
    });
  });
}
