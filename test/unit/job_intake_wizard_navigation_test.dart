import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';

void main() {
  group('JobIntakeState wizard stability', () {
    late JobIntakeState state;

    setUp(() {
      state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('Temizlik'),
      );
    });

    test('step index advances and retreats exactly one step', () {
      expect(state.stepIndex, 0);
      state.stepIndex += 1;
      expect(state.stepIndex, 1);
      state.stepIndex -= 1;
      expect(state.stepIndex, 0);
    });

    test('rebuildSteps clamps index when step list shrinks', () {
      final initialLength = state.totalSteps;
      state.stepIndex = initialLength - 1;
      state.setCategory(JobIntakeConfig.resolveCategory('Elektrik'));
      expect(state.stepIndex, lessThan(state.totalSteps));
    });

    test('selected service persists across step changes', () {
      state.selectedServiceType = 'Ev Temizliği';
      state.stepIndex = 3;
      expect(state.selectedServiceType, 'Ev Temizliği');
      state.stepIndex = 1;
      expect(state.selectedServiceType, 'Ev Temizliği');
    });

    test('answers persist when navigating back from later step', () {
      state.answers['rooms_to_clean'] = ['living', 'kitchen'];
      state.stepIndex = 5;
      state.stepIndex = 2;
      expect(state.answers['rooms_to_clean'], ['living', 'kitchen']);
    });

    test('scheduling selections persist', () {
      state.urgency = 'planli';
      state.preferredDateType = 'asap';
      state.preferredTimeRange = 'morning';
      state.stepIndex = 6;
      state.stepIndex = 4;
      expect(state.urgency, 'planli');
      expect(state.preferredTimeRange, 'morning');
    });

    test('media list persists when returning to prior step', () {
      state.pendingMedia = [];
      state.stepIndex = 7;
      state.stepIndex = 3;
      expect(state.pendingMedia, isEmpty);
    });

    test('summary uses latest location fields', () {
      state.city = 'İzmir';
      state.district = 'Konak';
      state.neighborhood = 'Alsancak';
      state.selectedServiceType = 'Ev Temizliği';
      state.description = 'Otuz karakterden uzun bir açıklama metni burada.';
      state.urgency = 'planli';
      state.preferredTimeRange = 'morning';
      final items = state.buildSummaryItems(phoneVerified: true);
      final location = items.firstWhere((i) => i.label == 'Konum');
      expect(location.value, contains('Alsancak'));
      expect(location.value, contains('Konak'));
    });
  });
}
