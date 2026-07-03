import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/features/job_create/models/job_media_models.dart';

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
        code: 'storage/unauthorized',
      );
      expect(error.toString(), contains('storage/unauthorized'));
    });
  });
}
