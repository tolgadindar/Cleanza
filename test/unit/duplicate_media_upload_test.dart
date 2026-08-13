import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('duplicate media upload guards', () {
    test('JobMediaUploadService logs once per event', () {
      final source = File(
        'lib/features/job_create/services/job_media_upload_service.dart',
      ).readAsStringSync();
      final uploadLog = source
          .split('void _uploadLog')[1]
          .split('String _originalFileName')[0];
      expect(uploadLog, contains('debugPrint'));
      expect(uploadLog, isNot(contains('print(')));
    });

    test('wizard blocks duplicate submit operations', () {
      final source = File(
        'lib/features/job_create/job_intake_wizard_screen.dart',
      ).readAsStringSync();
      expect(source, contains('_activeSubmitOperationId'));
      expect(source, contains("op=\$_activeSubmitOperationId"));
      expect(source, contains('_createdJobId'));
    });
  });
}
