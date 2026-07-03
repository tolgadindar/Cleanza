import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';

import '../models/job_media_models.dart';

class JobMediaUploadService {
  JobMediaUploadService({FirebaseStorage? storage})
      : _storage = storage ?? FirebaseStorage.instance;

  final FirebaseStorage _storage;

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

    _logUploadStart(customerId: customerId, jobId: jobId, files: files);

    final bucket = _storage.bucket;
    final projectId = Firebase.app().options.projectId;
    debugPrint(
      '[JobMediaUpload] bucket=$bucket projectId=$projectId customerId=$customerId jobId=$jobId',
    );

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
        final contentType = _resolveContentType(file, safeName);
        final ref = _storage.ref().child(storagePath);

        debugPrint(
          '[JobMediaUpload] file[$i] name=$originalName size=${bytes.length} '
          'type=${file.isVideo ? 'video' : 'image'} contentType=$contentType path=$storagePath',
        );

        final uploadTask = ref.putData(
          bytes,
          SettableMetadata(
            contentType: contentType,
            customMetadata: {
              'customerId': customerId,
              'jobId': jobId,
              'originalFileName': originalName,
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

        debugPrint('[JobMediaUpload] file[$i] uploaded url=$url');
      } on JobMediaUploadException {
        rethrow;
      } on FirebaseException catch (e) {
        debugPrint(
          '[JobMediaUpload] FirebaseException code=${e.code} message=${e.message} plugin=${e.plugin}',
        );
        throw JobMediaUploadException(
          userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
          debugDetail: '${e.code}: ${e.message ?? 'unknown'}',
          code: e.code,
        );
      } catch (e, st) {
        debugPrint('[JobMediaUpload] unexpected error: $e\n$st');
        throw JobMediaUploadException(
          userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
          debugDetail: e.toString(),
        );
      }
    }

    debugPrint('[JobMediaUpload] completed count=${results.length}');
    return results;
  }

  /// Backward-compatible wrapper.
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

  void _logUploadStart({
    required String customerId,
    required String jobId,
    required List<PendingJobMedia> files,
  }) {
    debugPrint(
      '[JobMediaUpload] start count=${files.length} customerId=$customerId jobId=$jobId',
    );
    for (var i = 0; i < files.length; i++) {
      final file = files[i];
      debugPrint(
        '[JobMediaUpload] selected[$i] name=${file.name} isVideo=${file.isVideo} '
        'hasBytes=${file.bytes != null} contentType=${file.contentType}',
      );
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

  String _resolveContentType(PendingJobMedia file, String safeName) {
    if (file.contentType != null && file.contentType!.isNotEmpty) {
      return file.contentType!;
    }
    return file.isVideo ? _videoContentType(safeName) : _imageContentType(safeName);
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
