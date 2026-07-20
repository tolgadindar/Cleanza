import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/corporate/recurrence_schedule.dart';
import 'package:cleanza/core/orchestration/regulated_current_action.dart';

void main() {
  group('OccurrenceIdempotency', () {
    test('deterministic id', () {
      expect(
        OccurrenceIdempotency.occurrenceId(
          planId: 'plan_1',
          localDateKey: '2026-07-19',
        ),
        'plan_1_2026-07-19',
      );
    });

    test('work package id nests under occurrence', () {
      expect(
        OccurrenceIdempotency.workPackageId(
          occurrenceId: 'plan_1_2026-07-19',
          categoryId: 'elektrik',
        ),
        'plan_1_2026-07-19__elektrik',
      );
    });
  });

  group('RegulatedCurrentAction domain labels', () {
    test('pest domain', () {
      expect(
        RegulatedCurrentAction.domainLabelTr({'category': 'pest_control'}),
        contains('İlaçlama'),
      );
    });

    test('preventive vs official', () {
      expect(
        RegulatedCurrentAction.domainLabelTr({
          'category': 'periodic_maintenance',
          'kind': 'preventive_maintenance',
        }),
        contains('Önleyici'),
      );
      expect(
        RegulatedCurrentAction.domainLabelTr({
          'category': 'periodic_maintenance',
          'kind': 'authorized_periodic_inspection',
        }),
        contains('Yetkili resmi'),
      );
    });
  });

  group('RegulatedCurrentAction primary CTA', () {
    test('provider offer then travel sequence shows one action', () {
      final offer = RegulatedCurrentAction.forProvider(
        actorKey: 'supertest:provider_pest_control',
        job: {
          'jobId': 'j1',
          'category': 'pest_control',
          'status': 'waiting_offers',
        },
      );
      expect(offer?.labelTr, 'Teklif Ver');

      final travel = RegulatedCurrentAction.forProvider(
        actorKey: 'supertest:provider_pest_control',
        job: {
          'jobId': 'j1',
          'category': 'pest_control',
          'status': 'assigned',
          'acceptedProviderId': 'p1',
        },
      );
      expect(travel?.labelTr, 'Yola Çık');
      expect(
        travel?.currentPrimaryActionKey,
        isNot(offer?.currentPrimaryActionKey),
      );
    });

    test('customer report review', () {
      final r = RegulatedCurrentAction.forCustomer(
        actorKey: 'supertest:customer',
        job: {
          'jobId': 'j1',
          'category': 'pest_control',
          'status': 'customer_review',
        },
      );
      expect(r?.labelTr, 'Raporu İncele');
    });

    test('plan generate occurrence', () {
      final r = RegulatedCurrentAction.forPlan(
        actorKey: 'supertest:corporate_requester',
        plan: {
          'planId': 'pl1',
          'status': 'active',
          'kind': 'preventive_maintenance',
        },
      );
      expect(r.labelTr, 'Ziyareti Oluştur');
    });
  });
}
