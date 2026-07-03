import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

import 'job_media_limits.dart';
import '../models/job_media_models.dart';

/// Maps Firebase Storage failures to user-safe upload errors.
class JobMediaStorageErrors {
  JobMediaStorageErrors._();

  static String normalizeCode(String? code) {
    if (code == null || code.isEmpty) return 'unknown';
    if (code.startsWith('storage/')) {
      return code.substring('storage/'.length);
    }
    return code;
  }

  static JobMediaUploadException fromFirebaseException(
    FirebaseException error, {
    required String bucket,
    required String customerId,
    required String jobId,
    required int mediaCount,
    required int totalBytes,
    String? storagePath,
  }) {
    final code = normalizeCode(error.code);
    final userMessage = userMessageForCode(code);
    final debugDetail = '${error.code}: ${error.message ?? 'unknown'}';

    if (code == 'quota-exceeded') {
      _logQuotaExceeded(
        bucket: bucket,
        customerId: customerId,
        jobId: jobId,
        storagePath: storagePath,
        mediaCount: mediaCount,
        totalBytes: totalBytes,
        firebaseMessage: error.message,
      );
    }

    return JobMediaUploadException(
      userMessage: userMessage,
      debugDetail: debugDetail,
      code: code,
    );
  }

  static JobMediaUploadException fromGeneric(
    Object error, {
    String? code,
  }) {
    final normalized = normalizeCode(code);
    return JobMediaUploadException(
      userMessage: userMessageForCode(normalized),
      debugDetail: '${error.runtimeType}: $error',
      code: normalized,
    );
  }

  static String userMessageForCode(String code) {
    switch (normalizeCode(code)) {
      case 'quota-exceeded':
        return 'Fotoğraf/video yüklenemedi. Depolama kotası dolmuş. '
            'Lütfen daha sonra tekrar deneyin veya destek ile iletişime geçin.';
      case 'unauthorized':
      case 'unauthenticated':
        return 'Fotoğraf/video yüklenemedi. Oturum doğrulanamadı. Lütfen tekrar giriş yap.';
      case 'canceled':
        return 'Yükleme iptal edildi.';
      case 'retry-limit-exceeded':
        return 'Fotoğraf/video yüklenemedi. Bağlantı sorunu nedeniyle deneme sınırı aşıldı. '
            'Lütfen biraz sonra tekrar dene.';
      case 'unknown':
      default:
        return 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.';
    }
  }

  static String quotaDebugMessage(String bucket) {
    return 'Storage quota exceeded for bucket: $bucket';
  }

  static void _logQuotaExceeded({
    required String bucket,
    required String customerId,
    required String jobId,
    required int mediaCount,
    required int totalBytes,
    String? storagePath,
    String? firebaseMessage,
  }) {
    final message =
        '[JobMediaUpload][quota-exceeded] bucket=$bucket customerId=$customerId '
        'jobId=$jobId storagePath=${storagePath ?? 'n/a'} '
        'selectedMediaCount=$mediaCount totalBytes=$totalBytes '
        'totalSize=${JobMediaLimits.formatBytes(totalBytes)} '
        'firebaseMessage=${firebaseMessage ?? 'n/a'}';
    debugPrint(message);
    if (kDebugMode || kIsWeb) {
      print(message);
      print(quotaDebugMessage(bucket));
    }
  }
}
