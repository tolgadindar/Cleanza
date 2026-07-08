import 'package:flutter/foundation.dart';

class WorkflowMediaPolicy {
  WorkflowMediaPolicy._();

  static const imageMaxBytes = 15 * 1024 * 1024;
  static const videoMaxBytes = 150 * 1024 * 1024;

  static const allowedImageTypes = {
    'image/jpeg',
    'image/png',
    'image/webp',
  };

  static const allowedVideoTypes = {
    'video/mp4',
    'video/quicktime',
    'video/webm',
  };

  static String stepForStage(String stageValue) {
    switch (stageValue) {
      case 'before_start':
      case 'before':
        return 'before';
      case 'after_completion':
      case 'after':
        return 'after';
      case 'during':
        return 'during';
      default:
        return 'during';
    }
  }

  static String buildStoragePath({
    required String jobId,
    required String step,
    required String providerId,
    required String fileName,
  }) {
    final safeName = fileName.replaceAll(RegExp(r'[^\w.\-]+'), '_');
    final stamp = DateTime.now().toUtc().toIso8601String().replaceAll(RegExp(r'[:.]'), '-');
    return 'jobs/$jobId/workflow/$step/$providerId/${stamp}_$safeName';
  }

  static String? detectContentType({
    required String fileName,
    required bool isVideo,
  }) {
    final lower = fileName.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.mov')) return 'video/quicktime';
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.mp4')) return 'video/mp4';
    return isVideo ? 'video/mp4' : 'image/jpeg';
  }

  static String extensionForContentType(String contentType) {
    switch (contentType) {
      case 'image/png':
        return 'png';
      case 'image/webp':
        return 'webp';
      case 'video/quicktime':
        return 'mov';
      case 'video/webm':
        return 'webm';
      case 'video/mp4':
        return 'mp4';
      default:
        return 'jpg';
    }
  }

  static void log(String message) {
    debugPrint(message);
    if (kDebugMode || kIsWeb) {
      print(message);
    }
  }

  static String? validateUpload({
    required int sizeBytes,
    required String contentType,
    required bool isVideo,
  }) {
    if (isVideo) {
      if (!allowedVideoTypes.contains(contentType)) {
        return 'Desteklenmeyen video formatı.';
      }
      if (sizeBytes > videoMaxBytes) {
        return 'Video en fazla 150 MB olabilir.';
      }
      return null;
    }

    if (!allowedImageTypes.contains(contentType)) {
      return 'Desteklenmeyen görsel formatı.';
    }
    if (sizeBytes > imageMaxBytes) {
      return 'Fotoğraf en fazla 15 MB olabilir.';
    }
    return null;
  }
}

class WorkflowMediaUploadException implements Exception {
  WorkflowMediaUploadException({
    required this.userMessage,
    required this.debugDetail,
    this.code,
    required this.jobId,
    required this.providerId,
    required this.mediaType,
    required this.step,
    this.storagePath,
  });

  final String userMessage;
  final String debugDetail;
  final String? code;
  final String jobId;
  final String providerId;
  final String mediaType;
  final String step;
  final String? storagePath;

  @override
  String toString() => '$userMessage ($debugDetail)';
}
