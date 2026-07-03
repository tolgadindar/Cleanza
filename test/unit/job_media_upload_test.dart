import 'dart:typed_data';

import 'package:firebase_core/firebase_core.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/features/job_create/models/job_media_models.dart';
import 'package:cleanza/features/job_create/services/job_media_limits.dart';
import 'package:cleanza/features/job_create/services/job_media_storage_errors.dart';

void main() {
  group('PendingJobMedia content type handling', () {
    test('bytes-only media can be created for web upload', () {
      final media = PendingJobMedia(
        id: '1',
        name: 'photo.jpg',
        isVideo: false,
        bytes: Uint8List.fromList([0xFF, 0xD8, 0xFF, 0x00]),
      );
      expect(media.bytes, isNotNull);
    });
  });

  group('JobMediaUploadException', () {
    test('includes debug detail in profile/debug string', () {
      final error = JobMediaUploadException(
        userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
        debugDetail: 'storage/unauthorized: User does not have permission',
        code: 'unauthorized',
      );
      expect(error.toString(), contains('unauthorized'));
    });

    test('displayMessage hides technical details', () {
      final error = JobMediaUploadException(
        userMessage: JobMediaStorageErrors.userMessageForCode('quota-exceeded'),
        debugDetail: 'storage/quota-exceeded: Quota exceeded',
        code: 'quota-exceeded',
      );
      expect(error.displayMessage, contains('Depolama kotası dolmuş'));
      expect(error.isQuotaExceeded, isTrue);
    });
  });

  group('JobMediaLimits', () {
    test('rejects more than max files', () async {
      final files = List.generate(
        JobMediaLimits.maxFiles + 1,
        (index) => PendingJobMedia(
          id: '$index',
          name: 'photo$index.jpg',
          isVideo: false,
          bytes: Uint8List.fromList([0xFF, 0xD8, 0xFF, 0x00]),
          knownByteSize: 4,
        ),
      );

      final result = await JobMediaLimits.validateFiles(files);
      expect(result.isValid, isFalse);
    });

    test('rejects oversized image before upload', () async {
      final media = PendingJobMedia(
        id: '1',
        name: 'large.jpg',
        isVideo: false,
        bytes: Uint8List(JobMediaLimits.maxImageBytes + 1),
      );

      final result = await JobMediaLimits.validateFiles([media]);
      expect(result.isValid, isFalse);
      expect(result.message, contains('5.0 MB'));
    });
  });

  group('JobMediaStorageErrors', () {
    test('maps quota-exceeded to Turkish user message', () {
      final error = JobMediaStorageErrors.fromFirebaseException(
        FirebaseException(
          plugin: 'firebase_storage',
          code: 'storage/quota-exceeded',
          message: "Quota for bucket 'cleanza-d4662.firebasestorage.app' exceeded",
        ),
        bucket: 'cleanza-d4662.firebasestorage.app',
        customerId: 'cust1',
        jobId: 'job1',
        mediaCount: 2,
        totalBytes: 1024,
      );

      expect(error.code, 'quota-exceeded');
      expect(error.userMessage, contains('Depolama kotası dolmuş'));
    });
  });
}
