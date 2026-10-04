import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/services/job_draft_storage_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  JobIntakeState buildState() =>
      JobIntakeState(categoryConfig: JobIntakeConfig.resolveCategory('Elektrik'));

  group('JobIntakeState draft round-trip', () {
    test('toDraftJson/applyDraftJson preserves every scalar field', () {
      final original = buildState()
        ..selectedServiceType = 'Priz/Anahtar'
        ..stepIndex = 2
        ..answers['some_question'] = 'answer'
        ..city = 'İzmir'
        ..district = 'Konak'
        ..neighborhood = 'Alsancak'
        ..fullAddress = 'Test Sk. No:1'
        ..addressNote = 'Zil çalışmıyor'
        ..urgency = 'planli'
        ..preferredDateType = 'pick_date'
        ..preferredDate = DateTime(2026, 10, 5)
        ..preferredTimeRange = 'morning'
        ..floor = '3'
        ..elevatorAvailable = 'yes'
        ..parkingAvailable = 'front'
        ..description = 'Test description that is long enough to pass validation checks.'
        ..budgetMin = 100
        ..budgetMax = 500;

      final json = original.toDraftJson();

      final restored = buildState();
      restored.applyDraftJson(json);

      expect(restored.selectedServiceType, 'Priz/Anahtar');
      expect(restored.answers['some_question'], 'answer');
      expect(restored.city, 'İzmir');
      expect(restored.district, 'Konak');
      expect(restored.neighborhood, 'Alsancak');
      expect(restored.fullAddress, 'Test Sk. No:1');
      expect(restored.addressNote, 'Zil çalışmıyor');
      expect(restored.urgency, 'planli');
      expect(restored.preferredDateType, 'pick_date');
      expect(restored.preferredDate, DateTime(2026, 10, 5));
      expect(restored.preferredTimeRange, 'morning');
      expect(restored.floor, '3');
      expect(restored.elevatorAvailable, 'yes');
      expect(restored.parkingAvailable, 'front');
      expect(
        restored.description,
        'Test description that is long enough to pass validation checks.',
      );
      expect(restored.budgetMin, 100);
      expect(restored.budgetMax, 500);
    });

    test('toDraftJson stores categoryName for later match-checking', () {
      final json = buildState().toDraftJson();
      expect(json['categoryName'], 'Elektrik');
    });
  });

  group('JobDraftStorageService', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('save then read returns the same draft for a matching category', () async {
      final json = buildState().toDraftJson();
      await JobDraftStorageService.save(json);

      final read = await JobDraftStorageService.read(categoryName: 'Elektrik');
      expect(read, isNotNull);
      expect(read!['categoryName'], 'Elektrik');
    });

    test('read returns null for a non-matching category', () async {
      final json = buildState().toDraftJson();
      await JobDraftStorageService.save(json);

      final read = await JobDraftStorageService.read(categoryName: 'Temizlik');
      expect(read, isNull);
    });

    test('read returns null once cleared', () async {
      final json = buildState().toDraftJson();
      await JobDraftStorageService.save(json);
      await JobDraftStorageService.clear();

      final read = await JobDraftStorageService.read(categoryName: 'Elektrik');
      expect(read, isNull);
    });

    test('read returns null for an expired draft', () async {
      final json = buildState().toDraftJson();
      json['savedAt'] = DateTime.now()
          .subtract(JobDraftStorageService.maxAge + const Duration(hours: 1))
          .toIso8601String();
      await JobDraftStorageService.save(json);

      final read = await JobDraftStorageService.read(categoryName: 'Elektrik');
      expect(read, isNull);
    });

    test('peekAny returns the draft regardless of category', () async {
      final json = buildState().toDraftJson();
      await JobDraftStorageService.save(json);

      final peeked = await JobDraftStorageService.peekAny();
      expect(peeked, isNotNull);
      expect(peeked!['categoryName'], 'Elektrik');
    });

    test('peekAny returns null when nothing was ever saved', () async {
      final peeked = await JobDraftStorageService.peekAny();
      expect(peeked, isNull);
    });
  });
}
