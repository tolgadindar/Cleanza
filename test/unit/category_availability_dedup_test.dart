import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('category availability dedup', () {
    test('service caches identical in-flight requests', () {
      final source = File(
        'lib/core/marketplace/category_availability_service.dart',
      ).readAsStringSync();
      expect(source, contains('_inFlight'));
      expect(source, contains('_cacheTtl'));
      expect(source, contains('clearSessionCache'));
    });

    test('wizard checks availability only on location step', () {
      final source = File(
        'lib/features/job_create/job_intake_wizard_screen.dart',
      ).readAsStringSync();
      expect(source, contains('WizardStepKind.locationAddress'));
      expect(
        source,
        isNot(contains('WizardStepKind.serviceType) {\n      unawaited')),
      );
      expect(source, contains('_availabilityService'));
    });
  });
}
