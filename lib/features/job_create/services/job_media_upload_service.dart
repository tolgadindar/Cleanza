import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';

import '../models/job_media_models.dart';
import 'job_media_limits.dart';
import 'job_media_storage_errors.dart';

class JobMediaUploadService {
  JobMediaUploadService({FirebaseStorage? storage})
    : _storage = storage ?? _productionStorage();

  final FirebaseStorage _storage;

  static FirebaseStorage _productionStorage() {
    final bucket = Firebase.app().options.storageBucket;
    if (bucket == null || bucket.isEmpty) {
      return FirebaseStorage.instance;
    }
    return FirebaseStorage.instanceFor(app: Firebase.app(), bucket: bucket);
  }

  Future<List<JobMedia>> uploadJobMedia({
    required String customerId,
    required String jobId,
    required List<PendingJobMedia> files,
    void Function(int index, double progress)? onItemProgress,
  }) async {
    if (files.isEmpty) {
      throw JobMediaUploadException(
        userMessage: 'En az 1 fotoğraf veya video eklemelisin.',
        debugDetail: 'No files selected',
      );
    }

    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null) {
      throw JobMediaUploadException(
        userMessage: JobMediaStorageErrors.userMessageForCode(
          'unauthenticated',
        ),
        debugDetail: 'FirebaseAuth.currentUser is null',
        code: 'unauthenticated',
      );
    }
    if (authUser.uid != customerId) {
      throw JobMediaUploadException(
        userMessage: JobMediaStorageErrors.userMessageForCode('unauthorized'),
        debugDetail:
            'Auth uid=${authUser.uid} does not match customerId=$customerId',
        code: 'unauthorized',
      );
    }

    try {
      await authUser.getIdToken(true);
    } catch (e, st) {
      _uploadLog('getIdToken failed: $e\n$st');
      throw JobMediaUploadException(
        userMessage: JobMediaStorageErrors.userMessageForCode(
          'unauthenticated',
        ),
        debugDetail: 'getIdToken failed: $e',
        code: 'unauthenticated',
      );
    }

    final validation = await JobMediaLimits.validateFiles(files);
    if (!validation.isValid) {
      throw JobMediaUploadException(
        userMessage: validation.message,
        debugDetail: validation.message,
        code: 'validation-failed',
      );
    }

    final options = Firebase.app().options;
    final bucket = options.storageBucket ?? _storage.bucket;
    final totalBytes = JobMediaLimits.totalKnownBytes(files);

    _uploadLog(
      'start projectId=${options.projectId} storageBucket=$bucket '
      'resolvedBucket=${_storage.bucket} authUid=${authUser.uid} jobId=$jobId '
      'mediaCount=${files.length} totalBytes=$totalBytes',
    );

    for (var i = 0; i < files.length; i++) {
      final file = files[i];
      _uploadLog(
        'selected[$i] name=${file.name} isVideo=${file.isVideo} '
        'size=${file.knownByteSize} rawContentType=${file.contentType}',
      );
    }

    final results = <JobMedia>[];
    final uploadedPaths = <String>[];

    try {
      for (var i = 0; i < files.length; i++) {
        final file = files[i];
        final bytes = await file.readBytes();
        file.knownByteSize = bytes.length;

        final originalName = _originalFileName(file);
        final safeName = _safeFileName(originalName);
        final timestamp = DateTime.now().millisecondsSinceEpoch;
        final storagePath =
            'job_media/$customerId/$jobId/${timestamp}_$safeName';
        final contentType = _resolveContentType(file, safeName, bytes);
        _assertAcceptedContentType(contentType, file.isVideo);

        final ref = _storage.ref().child(storagePath);
        _uploadLog(
          'upload[$i] path=$storagePath size=${bytes.length} contentType=$contentType',
        );

        final uploadTask = ref.putData(
          bytes,
          SettableMetadata(
            contentType: contentType,
            customMetadata: {
              'customerId': customerId,
              'jobId': jobId,
              'originalFileName': _asciiMetadata(originalName),
              if (file.capturedAt != null)
                'capturedAt': file.capturedAt!.toUtc().toIso8601String(),
              'workflowStage': file.workflowStage,
              'capturedByUserId': customerId,
            },
          ),
        );

        if (onItemProgress != null) {
          uploadTask.snapshotEvents.listen((snapshot) {
            final total = snapshot.totalBytes;
            if (total <= 0) return;
            onItemProgress(i, snapshot.bytesTransferred / total);
          });
        }

        final snapshot = await uploadTask;
        if (snapshot.state != TaskState.success) {
          throw JobMediaUploadException(
            userMessage: JobMediaStorageErrors.userMessageForCode('unknown'),
            debugDetail: 'Upload task ended with state=${snapshot.state}',
            code: 'unknown',
          );
        }

        final url = await ref.getDownloadURL();
        if (!_isFirebaseStorageUrl(url)) {
          throw JobMediaUploadException(
            userMessage: JobMediaStorageErrors.userMessageForCode('unknown'),
            debugDetail: 'Invalid download URL: $url',
            code: 'unknown',
          );
        }

        uploadedPaths.add(storagePath);
        results.add(
          JobMedia(
            type: file.isVideo ? 'video' : 'image',
            url: url,
            storagePath: storagePath,
            fileName: originalName,
            contentType: contentType,
            sizeBytes: bytes.length,
            capturedAt: file.capturedAt ?? DateTime.now(),
            capturedByUserId: customerId,
            workflowStage: file.workflowStage,
            relatedJobId: jobId,
          ),
        );

        _uploadLog('upload[$i] success url=$url');
      }
    } on JobMediaUploadException catch (error) {
      await _cleanupPartialUploads(uploadedPaths);
      rethrow;
    } on FirebaseException catch (error, st) {
      await _cleanupPartialUploads(uploadedPaths);
      _uploadLog(
        'FirebaseException code=${error.code} message=${error.message} plugin=${error.plugin}\n$st',
      );
      throw JobMediaStorageErrors.fromFirebaseException(
        error,
        bucket: bucket,
        customerId: customerId,
        jobId: jobId,
        mediaCount: files.length,
        totalBytes: totalBytes,
        storagePath: uploadedPaths.isEmpty ? null : uploadedPaths.last,
      );
    } catch (error, st) {
      await _cleanupPartialUploads(uploadedPaths);
      _uploadLog('unexpected ${error.runtimeType}: $error\n$st');
      throw JobMediaStorageErrors.fromGeneric(error);
    }

    _uploadLog('completed count=${results.length}');
    return results;
  }

  Future<List<Map<String, dynamic>>> uploadAll({
    required String customerId,
    required String jobId,
    required List<PendingJobMedia> files,
    void Function(int index, double progress)? onItemProgress,
  }) async {
    final uploaded = await uploadJobMedia(
      customerId: customerId,
      jobId: jobId,
      files: files,
      onItemProgress: onItemProgress,
    );
    return uploaded.map((item) => item.toFirestoreMap()).toList();
  }

  Future<void> deleteUploadedMedia(List<String> storagePaths) async {
    await _cleanupPartialUploads(storagePaths);
  }

  Future<void> _cleanupPartialUploads(List<String> storagePaths) async {
    if (storagePaths.isEmpty) return;
    _uploadLog('cleanup partial uploads count=${storagePaths.length}');
    for (final path in storagePaths) {
      try {
        await _storage.ref().child(path).delete();
        _uploadLog('cleanup deleted path=$path');
      } catch (e) {
        _uploadLog('cleanup failed path=$path error=$e');
      }
    }
  }

  void _assertAcceptedContentType(String contentType, bool isVideo) {
    final accepted = isVideo
        ? JobMediaLimits.acceptedVideoContentTypes
        : JobMediaLimits.acceptedImageContentTypes;
    if (!accepted.contains(contentType)) {
      throw JobMediaUploadException(
        userMessage: isVideo
            ? 'Desteklenmeyen video formatı. MP4, MOV veya WEBM kullan.'
            : 'Desteklenmeyen fotoğraf formatı. JPEG, PNG veya WEBP kullan.',
        debugDetail: 'Rejected contentType=$contentType',
        code: 'validation-failed',
      );
    }
  }

  void _uploadLog(String message) {
    debugPrint('[JobMediaUpload] $message');
  }

  String _originalFileName(PendingJobMedia file) {
    if (file.name.trim().isNotEmpty) return file.name.trim();
    if (file.isVideo)
      return 'video_${DateTime.now().millisecondsSinceEpoch}.mp4';
    return 'photo_${DateTime.now().millisecondsSinceEpoch}.jpg';
  }

  String _safeFileName(String name) {
    final trimmed = name.trim().isEmpty ? 'media' : name.trim();
    return trimmed.replaceAll(RegExp(r'[^\w.\-]'), '_');
  }

  String _asciiMetadata(String value) {
    return value.replaceAll(RegExp(r'[^\x20-\x7E]'), '_');
  }

  String _resolveContentType(
    PendingJobMedia file,
    String safeName,
    Uint8List bytes,
  ) {
    final fromBytes = _detectContentTypeFromBytes(bytes);
    if (fromBytes != null) return fromBytes;

    final raw = file.contentType?.trim();
    if (raw != null && raw.isNotEmpty) {
      if (raw.startsWith('image/') || raw.startsWith('video/')) {
        return raw;
      }
    }

    return file.isVideo
        ? _videoContentType(safeName)
        : _imageContentType(safeName);
  }

  String? _detectContentTypeFromBytes(Uint8List bytes) {
    if (bytes.length >= 3 &&
        bytes[0] == 0xFF &&
        bytes[1] == 0xD8 &&
        bytes[2] == 0xFF) {
      return 'image/jpeg';
    }
    if (bytes.length >= 8 &&
        bytes[0] == 0x89 &&
        bytes[1] == 0x50 &&
        bytes[2] == 0x4E &&
        bytes[3] == 0x47) {
      return 'image/png';
    }
    if (bytes.length >= 12 &&
        bytes[0] == 0x52 &&
        bytes[1] == 0x49 &&
        bytes[2] == 0x46 &&
        bytes[3] == 0x46 &&
        bytes[8] == 0x57 &&
        bytes[9] == 0x45 &&
        bytes[10] == 0x42 &&
        bytes[11] == 0x50) {
      return 'image/webp';
    }
    if (bytes.length >= 12 &&
        bytes[0] == 0x00 &&
        bytes[1] == 0x00 &&
        bytes[2] == 0x00 &&
        bytes[4] == 0x66 &&
        bytes[5] == 0x74 &&
        bytes[6] == 0x79 &&
        bytes[7] == 0x70) {
      return 'video/mp4';
    }
    if (bytes.length >= 4 &&
        bytes[0] == 0x1A &&
        bytes[1] == 0x45 &&
        bytes[2] == 0xDF &&
        bytes[3] == 0xA3) {
      return 'video/webm';
    }
    return null;
  }

  String _imageContentType(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    return 'image/jpeg';
  }

  String _videoContentType(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.mov')) return 'video/quicktime';
    return 'video/mp4';
  }

  bool _isFirebaseStorageUrl(String url) {
    return url.startsWith('https://firebasestorage.googleapis.com/') ||
        url.startsWith('https://storage.googleapis.com/');
  }
}
