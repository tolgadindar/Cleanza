import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';

import '../models/job_media_models.dart';

class JobMediaUploadService {
  JobMediaUploadService({FirebaseStorage? storage})
      : _storage = storage ?? FirebaseStorage.instance;

  final FirebaseStorage _storage;

  Future<List<Map<String, dynamic>>> uploadAll({
    required String customerId,
    required String jobId,
    required List<PendingJobMedia> files,
    void Function(int index, double progress)? onItemProgress,
  }) async {
    final results = <Map<String, dynamic>>[];

    for (var i = 0; i < files.length; i++) {
      final file = files[i];
      try {
        final bytes = await file.readBytes();
        final timestamp = DateTime.now().millisecondsSinceEpoch;
        final safeName = _safeFileName(file.name);
        final storagePath = 'job_media/$customerId/$jobId/${timestamp}_$safeName';
        final ref = _storage.ref().child(storagePath);
        final contentType = file.isVideo ? _videoContentType(safeName) : _imageContentType(safeName);

        final uploadTask = ref.putData(
          bytes,
          SettableMetadata(contentType: contentType),
        );

        if (onItemProgress != null) {
          uploadTask.snapshotEvents.listen((snapshot) {
            final total = snapshot.totalBytes;
            if (total <= 0) return;
            onItemProgress(i, snapshot.bytesTransferred / total);
          });
        }

        await uploadTask;
        final url = await ref.getDownloadURL();
        results.add({
          'type': file.isVideo ? 'video' : 'image',
          'url': url,
          'storagePath': storagePath,
          'fileName': safeName,
        });
      } catch (e) {
        debugPrint('Job media upload failed: $e');
        rethrow;
      }
    }

    return results;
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

  String _safeFileName(String name) {
    final trimmed = name.trim().isEmpty ? 'media' : name.trim();
    return trimmed.replaceAll(RegExp(r'[^\w.\-]'), '_');
  }

  String _imageContentType(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.gif')) return 'image/gif';
    return 'image/jpeg';
  }

  String _videoContentType(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.mov')) return 'video/quicktime';
    return 'video/mp4';
  }
}
