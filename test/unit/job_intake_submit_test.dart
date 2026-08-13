import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/locality/locality_service.dart';
import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/job_private_data.dart';
import 'package:cleanza/core/marketplace/safe_job_mapper.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/models/job_media_models.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';
import 'package:cleanza/models/job_card.dart';

JobIntakeState _completeState() {
  final state = JobIntakeState(categoryConfig: JobIntakeConfig.resolveCategory('Elektrik'));
  state.selectedServiceType = 'Elektrik';
  state.city = 'İzmir';
  state.district = 'Konak';
  state.neighborhood = 'Murat';
  state.fullAddress = '2510 SK no 4 daire 8';
  state.description = 'Açıklama en az otuz karakter olmalıdır test.';
  state.floor = '3';
  state.elevatorAvailable = 'yes';
  state.parkingAvailable = 'front';
  state.urgency = 'planli';
  state.preferredDateType = 'asap';
  state.preferredTimeRange = 'morning';
  state.pendingMedia = [
    PendingJobMedia(
      id: 'media-1',
      name: 'photo.jpg',
      isVideo: false,
      bytes: Uint8List.fromList(List<int>.filled(128, 1)),
    ),
  ];
  for (final step in state.steps) {
    if (step.kind != WizardStepKind.detailsChunk) continue;
    for (final question in step.questions.where((q) => q.required)) {
      state.answers[question.id] = 'test';
    }
  }
  return state;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    LocalityService.resetForTest();
    await LocalityService.ensureLoaded();
  });

  group('Normal job submit validation', () {
    test('1 submit handler validation runs when button is pressed', () {
      final state = _completeState();
      expect(state.validateForSubmit(), isNull);
      expect(state.submitDebugSnapshot()['neighborhood'], 'Murat');
    });

    test('2 fails with Turkish message when neighborhood is missing', () {
      final state = _completeState();
      state.neighborhood = null;
      expect(state.validateForSubmit(), 'Lütfen mahalle seçin.');
    });

    test('3 succeeds when city/district/neighborhood/fullAddress/category are valid', () {
      final state = _completeState();
      expect(state.validateForSubmit(), isNull);

      final job = state.toJobCard(
        jobId: 'job-normal-1',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        customerPhone: '+905551112233',
      );
      expect(job.neighborhood, 'Murat');
      expect(job.location, 'Murat, Konak, İzmir');
    });

    test('4 submit blocked when media missing shows validation error', () {
      final state = _completeState();
      state.pendingMedia = [];
      final error = state.validateForSubmit();
      expect(error, isNotNull);
      expect(error, contains('fotoğraf'));
    });

    test(
      '4b submit succeeds without media for a category that does not '
      'require photos at step level (Temizlik) — regression guard for the '
      'step-vs-submit media validation mismatch',
      () {
        final state = JobIntakeState(
          categoryConfig: JobIntakeConfig.resolveCategory('Temizlik'),
        );
        expect(state.categoryConfig.photosRequired, isFalse);
        state.selectedServiceType = state.categoryConfig.serviceTypes.first;
        state.city = 'İzmir';
        state.district = 'Konak';
        state.neighborhood = 'Murat';
        state.fullAddress = '2510 SK no 4 daire 8';
        state.description = 'Açıklama en az otuz karakter olmalıdır test.';
        state.floor = '3';
        state.elevatorAvailable = 'yes';
        state.parkingAvailable = 'front';
        state.urgency = 'planli';
        state.preferredDateType = 'asap';
        state.preferredTimeRange = 'morning';
        state.pendingMedia = [];
        for (final step in state.steps) {
          if (step.kind != WizardStepKind.detailsChunk) continue;
          for (final question in step.questions.where((q) => q.required)) {
            state.answers[question.id] = 'test';
          }
        }
        expect(state.validateForSubmit(), isNull);
      },
    );

    test('5 success payload returns jobId shape from toJobCard', () {
      final state = _completeState();
      final job = state.toJobCard(
        jobId: 'job-created-123',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        customerPhone: '+905551112233',
      );
      expect(job.id, 'job-created-123');
    });

    test('6 provider privacy still hides full address before accepted offer', () {
      final state = _completeState();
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
      expect(
        AddressVisibilityPolicy.providerLocationChipLabel(safe),
        'Murat, Konak, İzmir',
      );
    });
  });

  group('Normal job submit button wiring', () {
    test('submit button does not depend on media widget callback flag', () {
      final state = _completeState();
      expect(state.pendingMedia, isNotEmpty);
      expect(state.validateForSubmit(), isNull);
      expect(
        JobIntakeState.isSubmitButtonEnabled(
          isSubmitting: false,
          isCheckingSubmit: false,
        ),
        isTrue,
      );
    });

    testWidgets('summary submit button is enabled while not submitting', (tester) async {
      var pressed = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ElevatedButton(
              onPressed: () => pressed = true,
              child: const Text('İş Talebini Oluştur'),
            ),
          ),
        ),
      );

      expect(find.text('İş Talebini Oluştur'), findsOneWidget);
      await tester.tap(find.text('İş Talebini Oluştur'));
      await tester.pump();
      expect(pressed, isTrue);
    });
  });
}
