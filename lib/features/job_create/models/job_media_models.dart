import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';

/// Local media picked in the wizard, uploaded on job submit.
class PendingJobMedia {
  PendingJobMedia({
    required this.id,
    required this.name,
    required this.isVideo,
    this.xFile,
    this.bytes,
    this.contentType,
    this.knownByteSize = 0,
    this.capturedAt,
    this.workflowStage = 'job_create',
  }) : assert(xFile != null || bytes != null);

  final String id;
  final String name;
  final bool isVideo;
  final XFile? xFile;
  final Uint8List? bytes;
  final String? contentType;
  int knownByteSize;
  final DateTime? capturedAt;
  final String workflowStage;

  Future<Uint8List> readBytes() async {
    if (bytes != null) return bytes!;
    return xFile!.readAsBytes();
  }
}

class JobMedia {
  const JobMedia({
    required this.type,
    required this.url,
    required this.storagePath,
    required this.fileName,
    required this.contentType,
    required this.sizeBytes,
    this.capturedAt,
    this.capturedByUserId,
    this.workflowStage = 'job_create',
    this.relatedJobId,
  });

  final String type;
  final String url;
  final String storagePath;
  final String fileName;
  final String contentType;
  final int sizeBytes;
  final DateTime? capturedAt;
  final String? capturedByUserId;
  final String workflowStage;
  final String? relatedJobId;

  /// Firestore-safe map for nested `media[]` items.
  /// Never use FieldValue.serverTimestamp() inside arrays.
  Map<String, dynamic> toFirestoreMap() => {
        'type': type,
        'url': url,
        'storagePath': storagePath,
        'fileName': fileName,
        'contentType': contentType,
        'sizeBytes': sizeBytes,
        'uploadedAt': Timestamp.now(),
        if (capturedAt != null) 'capturedAt': Timestamp.fromDate(capturedAt!),
        if (capturedByUserId != null) 'capturedByUserId': capturedByUserId,
        'workflowStage': workflowStage,
        if (relatedJobId != null) 'relatedJobId': relatedJobId,
      };

  factory JobMedia.fromMap(Map<String, dynamic> map) {
    return JobMedia(
      type: map['type'] as String? ?? 'image',
      url: map['url'] as String? ?? '',
      storagePath: map['storagePath'] as String? ?? '',
      fileName: map['fileName'] as String? ?? '',
      contentType: map['contentType'] as String? ?? 'image/jpeg',
      sizeBytes: (map['sizeBytes'] as num?)?.toInt() ?? 0,
    );
  }
}

/// Thrown when Firebase Storage upload fails.
class JobMediaUploadException implements Exception {
  JobMediaUploadException({
    required this.userMessage,
    required this.debugDetail,
    this.code,
  });

  final String userMessage;
  final String debugDetail;
  final String? code;

  bool get isQuotaExceeded => code == 'quota-exceeded';

  /// User-facing message only (no Firebase technical details).
  String get displayMessage => userMessage;

  @override
  String toString() {
    if (kDebugMode || kProfileMode) {
      final codePart = code != null ? ' ($code)' : '';
      return '$userMessage\nStorage error$codePart: $debugDetail';
    }
    return userMessage;
  }
}

/// Backward-compatible alias.
typedef JobMediaRecord = JobMedia;
