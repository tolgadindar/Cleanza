import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import 'job_media_display_item.dart';

typedef StorageDownloadUrlFetcher = Future<String> Function(String storagePath);

/// Resolves job media from Firestore fields into display-ready items with URLs.
class JobMediaResolver {
  JobMediaResolver._();

  static StorageDownloadUrlFetcher downloadUrlFetcher = _defaultDownloadUrlFetcher;

  static final Map<String, List<JobMediaDisplayItem>> _cache = {};
  static final Map<String, Future<List<JobMediaDisplayItem>>> _inflight = {};

  static FirebaseStorage _storage() {
    final bucket = Firebase.app().options.storageBucket;
    if (bucket == null || bucket.isEmpty) {
      return FirebaseStorage.instance;
    }
    return FirebaseStorage.instanceFor(app: Firebase.app(), bucket: bucket);
  }

  static Future<String> _defaultDownloadUrlFetcher(String storagePath) {
    return _storage().ref(storagePath).getDownloadURL();
  }

  static void invalidate(String jobId) {
    _cache.remove(jobId);
    _inflight.remove(jobId);
  }

  static Future<List<JobMediaDisplayItem>> resolve(JobCard job) {
    final cached = _cache[job.id];
    if (cached != null) {
      return Future.value(cached);
    }

    return _inflight.putIfAbsent(job.id, () async {
      try {
        final items = await resolveFromJob(job);
        _cache[job.id] = items;
        if (kDebugMode) {
          final firstImage = items.where((item) => item.isImage).map((e) => e.url).firstOrNull;
          debugPrint('[ProviderJobList] jobId=${job.id} resolvedMediaCount=${items.length} firstImageUrl=$firstImage');
        }
        return items;
      } finally {
        _inflight.remove(job.id);
      }
    });
  }

  static Future<List<JobMediaDisplayItem>> resolveFromJob(JobCard job) {
    return resolveFromMap(
      {
        'media': job.media,
        'imageUrls': job.imageUrls,
        'mediaUrls': null,
        'photos': null,
        'hasMedia': job.hasMedia,
        'mediaCount': job.mediaCount,
      },
      jobId: job.id,
    );
  }

  static Future<List<JobMediaDisplayItem>> resolveFromMap(
    Map<String, dynamic> jobDoc, {
    String? jobId,
  }) async {
    final rawEntries = collectRawEntries(jobDoc);
    final seen = <String>{};
    final resolved = <JobMediaDisplayItem>[];

    for (final raw in rawEntries) {
      if (kDebugMode) {
        debugPrint('[JobMediaResolver] jobId=${jobId ?? 'unknown'} raw=$raw');
      }

      final item = await _resolveEntry(raw, jobId: jobId);
      if (item == null) continue;

      final dedupeKey = item.storagePath ?? item.url;
      if (dedupeKey.isEmpty || seen.contains(dedupeKey)) continue;
      seen.add(dedupeKey);

      resolved.add(item);
      if (kDebugMode) {
        debugPrint('[JobMediaResolver] jobId=${jobId ?? 'unknown'} url=${item.url}');
        debugPrint('[JobMediaResolver] storagePath=${item.storagePath ?? 'null'}');
        debugPrint('[JobMediaResolver] contentType=${item.contentType ?? 'null'}');
        debugPrint('[JobMediaResolver] renderType=${item.renderType.name}');
      }
    }

    if (kDebugMode && jobId != null) {
      debugPrint('[ProviderJobDetail] jobId=$jobId resolvedMediaCount=${resolved.length}');
    }

    return resolved;
  }

  /// Collects raw media entries without dropping storagePath-only rows.
  static List<Map<String, dynamic>> collectRawEntries(Map<String, dynamic> jobDoc) {
    final entries = <Map<String, dynamic>>[];
    final seenFingerprints = <String>{};

    void addEntry(Map<String, dynamic> raw) {
      final fingerprint = _fingerprint(raw);
      if (fingerprint.isEmpty || seenFingerprints.contains(fingerprint)) return;
      seenFingerprints.add(fingerprint);
      entries.add(raw);
    }

    final media = jobDoc['media'];
    if (media is List) {
      for (final item in media) {
        if (item is Map) {
          addEntry(Map<String, dynamic>.from(item));
        }
      }
    }

    for (final key in ['imageUrls', 'mediaUrls', 'photos']) {
      final raw = jobDoc[key];
      if (raw is! List) continue;
      for (final item in raw) {
        if (item is String && item.trim().isNotEmpty) {
          addEntry({'url': item.trim()});
        } else if (item is Map) {
          addEntry(Map<String, dynamic>.from(item));
        }
      }
    }

    return entries;
  }

  static Future<JobMediaDisplayItem?> _resolveEntry(
    Map<String, dynamic> raw, {
    String? jobId,
  }) async {
    final base = JobMediaDisplayItem.fromMap(raw);
    final storagePath = base.storagePath ?? _readStoragePath(raw);
    var url = base.url;

    try {
      if (_isFirebaseStorageHttps(url)) {
        // Keep full URL including alt=media and token query params.
      } else if (storagePath != null && storagePath.isNotEmpty) {
        url = await downloadUrlFetcher(storagePath);
      } else if (url.startsWith('gs://')) {
        final path = url.replaceFirst(RegExp(r'^gs://[^/]+/'), '');
        url = await downloadUrlFetcher(path);
      } else if (url.isNotEmpty && !url.startsWith('http') && url.contains('/')) {
        url = await downloadUrlFetcher(url);
      }

      if (url.isEmpty) {
        if (kDebugMode) {
          debugPrint('[JobMediaResolver] failed url=empty jobId=${jobId ?? 'unknown'} storagePath=${storagePath ?? 'null'}');
        }
        return null;
      }

      return base.copyWith(url: url);
    } catch (error, stackTrace) {
      if (kDebugMode) {
        debugPrint('[JobMediaResolver] failed url=${base.url.isEmpty ? storagePath : base.url}');
        debugPrint('[JobMediaResolver] contentType=${base.contentType ?? 'null'}');
        debugPrint('[JobMediaResolver] renderType=${base.renderType.name}');
        debugPrint('[JobMediaResolver] error=$error');
        debugPrint('$stackTrace');
      }
      return null;
    }
  }

  static String? _readStoragePath(Map<String, dynamic> raw) {
    for (final key in ['storagePath', 'path', 'fullPath']) {
      final value = raw[key];
      if (value == null) continue;
      final text = value.toString().trim();
      if (text.isNotEmpty) return text;
    }
    return null;
  }

  static String _fingerprint(Map<String, dynamic> raw) {
    final url = JobMediaDisplayItem.extractUrl(raw);
    final storagePath = _readStoragePath(raw);
    if (url.isNotEmpty) return 'url:$url';
    if (storagePath != null && storagePath.isNotEmpty) return 'path:$storagePath';
    return '';
  }

  static bool _isFirebaseStorageHttps(String url) {
    return url.startsWith('https://firebasestorage.googleapis.com/');
  }
}

extension _FirstOrNull<E> on Iterable<E> {
  E? get firstOrNull {
    final iterator = this.iterator;
    if (!iterator.moveNext()) return null;
    return iterator.current;
  }
}
