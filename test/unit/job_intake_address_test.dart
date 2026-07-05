import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/locality/locality_service.dart';
import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/job_private_data.dart';
import 'package:cleanza/core/marketplace/safe_job_mapper.dart';
import 'package:cleanza/core/trust/trust_validation.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/widgets/marketplace/structured_address_fields.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    LocalityService.resetForTest();
    await LocalityService.ensureLoaded();
  });

  JobIntakeState buildState() =>
      JobIntakeState(categoryConfig: JobIntakeConfig.resolveCategory('Elektrik'));

  WizardStepDefinition addressStep(JobIntakeState state) =>
      state.steps.firstWhere((step) => step.kind == WizardStepKind.locationAddress);

  group('StructuredAddressFields normal job form', () {
    testWidgets('1 shows Mahalle dropdown', (tester) async {
      LocalityService.resetForTest();
      LocalityService.seedForTest({
        'İzmir': {
          'Konak': ['Murat', 'Alsancak'],
        },
      });

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StructuredAddressFields(onChanged: (_) {}),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Mahalle'), findsOneWidget);
      expect(find.text('İl'), findsOneWidget);
      expect(find.text('İlçe'), findsOneWidget);
      expect(find.text('Açık Adres'), findsOneWidget);
    });

    testWidgets('2 selecting İl loads İlçeler', (tester) async {
      LocalityService.resetForTest();
      LocalityService.seedForTest({
        'İzmir': {
          'Konak': ['Murat'],
          'Bornova': ['Evka 3'],
        },
        'Ankara': {
          'Çankaya': ['Kızılay'],
        },
      });

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StructuredAddressFields(onChanged: (_) {}),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byType(DropdownButtonFormField<String>).first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Ankara').last);
      await tester.pumpAndSettle();

      await tester.tap(find.byType(DropdownButtonFormField<String>).at(1));
      await tester.pumpAndSettle();
      expect(find.text('Çankaya'), findsWidgets);
    });

    testWidgets('3 selecting İlçe loads Mahalleler', (tester) async {
      LocalityService.resetForTest();
      LocalityService.seedForTest({
        'İzmir': {
          'Konak': ['Murat', 'Alsancak'],
        },
      });

      StructuredAddressSelection? latest;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StructuredAddressFields(
              initialCity: 'İzmir',
              onChanged: (selection) => latest = selection,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byType(DropdownButtonFormField<String>).at(1));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Konak').last);
      await tester.pumpAndSettle();

      await tester.tap(find.byType(DropdownButtonFormField<String>).at(2));
      await tester.pumpAndSettle();
      expect(find.text('Murat'), findsWidgets);
      expect(find.text('Alsancak'), findsWidgets);

      await tester.tap(find.text('Murat').last);
      await tester.pumpAndSettle();
      expect(latest?.neighborhood, 'Murat');
    });
  });

  group('Normal job intake address validation', () {
    test('4 cannot submit without Mahalle', () {
      final state = buildState();
      state.city = 'İzmir';
      state.district = 'Konak';
      state.fullAddress = '2510 Sokak No 4 daire 8';

      expect(state.validateStep(addressStep(state)), 'Lütfen mahalle seçin.');
      expect(
        TrustValidation.validateDetailedJobCreatePayload(
          customerId: 'customer-1',
          category: 'Elektrik',
          serviceType: 'Elektrik',
          city: state.city,
          district: state.district,
          fullAddress: state.fullAddress,
          description: 'Açıklama en az otuz karakter olmalıdır test.',
          mediaCount: 1,
        ),
        'Lütfen mahalle seçin.',
      );
    });

    test('5 submits successfully with İl/İlçe/Mahalle/Açık adres payload', () {
      final state = buildState();
      state.selectedServiceType = 'Elektrik';
      state.city = 'İzmir';
      state.district = 'Konak';
      state.neighborhood = 'Murat';
      state.fullAddress = '2510 SK no 4 daire 8';
      state.description = 'Açıklama en az otuz karakter olmalıdır test.';

      expect(state.validateStep(addressStep(state)), isNull);
      expect(
        TrustValidation.validateDetailedJobCreatePayload(
          customerId: 'customer-1',
          category: 'Elektrik',
          serviceType: 'Elektrik',
          city: state.city,
          district: state.district,
          neighborhood: state.neighborhood,
          fullAddress: state.fullAddress,
          description: state.description,
          mediaCount: 1,
        ),
        isNull,
      );

      final job = state.toJobCard(
        jobId: 'job-normal-1',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        customerPhone: '+905551112233',
      );

      expect(job.city, 'İzmir');
      expect(job.district, 'Konak');
      expect(job.neighborhood, 'Murat');
      expect(job.location, 'Murat, Konak, İzmir');
      expect(job.publicLocationText, 'Murat, Konak, İzmir');
      expect(job.fullAddress, '2510 SK no 4 daire 8');

      final public = JobPrivateData.buildPublicWritePayload(
        {
          ...job.toMap(),
          'id': job.id,
          'status': 'waiting_offers',
          'paymentStatus': 'not_paid',
        },
        customerId: 'customer-1',
      );
      expect(public['publicLocationText'], 'Murat, Konak, İzmir');
      expect(public.containsKey('fullAddress'), isFalse);
    });

    test('missing city returns Lütfen il seçin.', () {
      final state = buildState();
      state.district = 'Konak';
      state.neighborhood = 'Murat';
      state.fullAddress = '2510 SK no 4 daire 8';
      expect(state.validateStep(addressStep(state)), 'Lütfen il seçin.');
    });

    test('missing district returns Lütfen ilçe seçin.', () {
      final state = buildState();
      state.city = 'İzmir';
      state.neighborhood = 'Murat';
      state.fullAddress = '2510 SK no 4 daire 8';
      expect(state.validateStep(addressStep(state)), 'Lütfen ilçe seçin.');
    });

    test('6 provider before acceptance sees only Mahalle, İlçe, İl', () {
      final state = buildState();
      state.selectedServiceType = 'Elektrik';
      state.city = 'İzmir';
      state.district = 'Konak';
      state.neighborhood = 'Murat';
      state.fullAddress = '2510 SK no 4';
      state.description = 'Açıklama en az otuz karakter olmalıdır test.';

      final job = state.toJobCard(
        jobId: 'job-normal-1',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        customerPhone: '+905551112233',
      );
      final safe = SafeJobMapper.forViewer(job, viewerUid: 'provider-1');

      expect(
        AddressVisibilityPolicy.providerLocationChipLabel(safe),
        'Murat, Konak, İzmir',
      );
    });

    test('7 provider before acceptance does not see Açık adres', () {
      final state = buildState();
      state.selectedServiceType = 'Elektrik';
      state.city = 'İzmir';
      state.district = 'Konak';
      state.neighborhood = 'Murat';
      state.fullAddress = '2510 SK no 4';
      state.description = 'Açıklama en az otuz karakter olmalıdır test.';

      final job = state.toJobCard(
        jobId: 'job-normal-1',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        customerPhone: '+905551112233',
      );
      final public = JobPrivateData.buildPublicWritePayload(
        {
          ...job.toMap(),
          'id': job.id,
          'status': 'waiting_offers',
          'paymentStatus': 'not_paid',
        },
        customerId: 'customer-1',
      );
      final safe = SafeJobMapper.fromRawMapForViewer(
        public,
        viewerUid: 'provider-1',
      );

      expect(safe.fullAddress, isNull);
      expect(safe.location, isNot(contains('2510')));
      expect(safe.location, 'Murat, Konak, İzmir');
      expect(
        AddressVisibilityPolicy.canViewFullAddress(safe, viewerUid: 'provider-1'),
        isFalse,
      );
    });
  });
}
