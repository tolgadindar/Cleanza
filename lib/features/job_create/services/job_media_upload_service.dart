import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';

import '../models/job_media_models.dart';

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
        userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
        debugDetail: 'FirebaseAuth.currentUser is null',
        code: 'unauthenticated',
      );
    }
    if (authUser.uid != customerId) {
      throw JobMediaUploadException(
        userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
        debugDetail: 'Auth uid=${authUser.uid} does not match customerId=$customerId',
        code: 'uid-mismatch',
      );
    }

    // Ensure a fresh ID token is attached to Storage requests (web-safe).
    try {
      await authUser.getIdToken(true);
    } catch (e, st) {
      _uploadLog('getIdToken failed: $e\n$st');
      throw JobMediaUploadException(
        userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
        debugDetail: 'getIdToken failed: $e',
        code: 'auth-token',
      );
    }

    final options = Firebase.app().options;
    _uploadLog(
      'start projectId=${options.projectId} storageBucket=${options.storageBucket} '
      'resolvedBucket=${_storage.bucket} authUid=${authUser.uid} jobId=$jobId '
      'mediaCount=${files.length}',
    );

    for (var i = 0; i < files.length; i++) {
      final file = files[i];
      _uploadLog(
        'selected[$i] name=${file.name} isVideo=${file.isVideo} '
        'hasBytes=${file.bytes != null} rawContentType=${file.contentType}',
      );
    }

    final results = <JobMedia>[];

    for (var i = 0; i < files.length; i++) {
      final file = files[i];
      try {
        final bytes = await file.readBytes();
        if (bytes.isEmpty) {
          throw JobMediaUploadException(
            userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
            debugDetail: 'Empty bytes for ${file.name}',
          );
        }

        final timestamp = DateTime.now().millisecondsSinceEpoch;
        final originalName = _originalFileName(file);
        final safeName = _safeFileName(originalName);
        final storagePath = 'job_media/$customerId/$jobId/${timestamp}_$safeName';
        final contentType = _resolveContentType(file, safeName, bytes);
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
            userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
            debugDetail: 'Upload task ended with state=${snapshot.state}',
          );
        }

        final url = await ref.getDownloadURL();
        if (!_isFirebaseStorageUrl(url)) {
          throw JobMediaUploadException(
            userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
            debugDetail: 'Invalid download URL: $url',
          );
        }

        results.add(
          JobMedia(
            type: file.isVideo ? 'video' : 'image',
            url: url,
            storagePath: storagePath,
            fileName: originalName,
            contentType: contentType,
          ),
        );

        _uploadLog('upload[$i] success url=$url');
      } on JobMediaUploadException {
        rethrow;
      } on FirebaseException catch (e, st) {
        _uploadLog(
          'FirebaseException code=${e.code} message=${e.message} plugin=${e.plugin}\n$st',
        );
        throw JobMediaUploadException(
          userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
          debugDetail: '${e.code}: ${e.message ?? 'unknown'}',
          code: e.code,
        );
      } catch (e, st) {
        _uploadLog('unexpected ${e.runtimeType}: $e\n$st');
        throw JobMediaUploadException(
          userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
          debugDetail: '${e.runtimeType}: $e',
        );
      }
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

  List<Map<String, dynamic>> withServerTimestamps(List<Map<String, dynamic>> media) {
    return media
        .map(
          (item) => {
            ...item,
            'uploadedAt': FieldValue.serverTimestamp(),
          },
        )
        .toList();
  }

  void _uploadLog(String message) {
    // Always visible in browser devtools, including --release web builds.
    debugPrint('[JobMediaUpload] $message');
    if (kDebugMode || kIsWeb) {
      print('[JobMediaUpload] $message');
    }
  }

  String _originalFileName(PendingJobMedia file) {
    if (file.name.trim().isNotEmpty) return file.name.trim();
    if (file.isVideo) return 'video_${DateTime.now().millisecondsSinceEpoch}.mp4';
    return 'photo_${DateTime.now().millisecondsSinceEpoch}.jpg';
  }

  String _safeFileName(String name) {
    final trimmed = name.trim().isEmpty ? 'media' : name.trim();
    return trimmed.replaceAll(RegExp(r'[^\w.\-]'), '_');
  }

  String _asciiMetadata(String value) {
    return value.replaceAll(RegExp(r'[^\x20-\x7E]'), '_');
  }

  /// Web pickers often return application/octet-stream — never send that to Storage rules.
  String _resolveContentType(PendingJobMedia file, String safeName, Uint8List bytes) {
    final fromBytes = _detectContentTypeFromBytes(bytes);
    if (fromBytes != null) return fromBytes;

    final raw = file.contentType?.trim();
    if (raw != null && raw.isNotEmpty) {
      if (raw.startsWith('image/') || raw.startsWith('video/')) {
        return raw;
      }
    }

    return file.isVideo ? _videoContentType(safeName) : _imageContentType(safeName);
  }

  String? _detectContentTypeFromBytes(Uint8List bytes) {
    if (bytes.length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF) {
      return 'image/jpeg';
    }
    if (bytes.length >= 8 &&
        bytes[0] == 0x89 &&
        bytes[1] == 0x50 &&
        bytes[2] == 0x4E &&
        bytes[3] == 0x47) {
      return 'image/png';
    }
    if (bytes.length >= 6 &&
        bytes[0] == 0x47 &&
        bytes[1] == 0x49 &&
        bytes[2] == 0x46 &&
        bytes[3] == 0x38) {
      return 'image/gif';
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
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.heic')) return 'image/heic';
    return 'image/jpeg';
  }

  String _videoContentType(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.mov')) return 'video/quicktime';
    if (lower.endsWith('.avi')) return 'video/x-msvideo';
    return 'video/mp4';
  }

  bool _isFirebaseStorageUrl(String url) {
    return url.startsWith('https://firebasestorage.googleapis.com/') ||
        url.startsWith('https://storage.googleapis.com/');
  }
}
