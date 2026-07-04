import 'package:flutter/foundation.dart';

enum JobMediaRenderType { image, video, file }

/// Normalized media item for job detail cards and galleries.
class JobMediaDisplayItem {
  const JobMediaDisplayItem({
    required this.url,
    required this.renderType,
    this.contentType,
    this.fileName,
    this.storagePath,
  });

  final String url;
  final JobMediaRenderType renderType;
  final String? contentType;
  final String? fileName;
  final String? storagePath;

  JobMediaDisplayItem copyWith({
    String? url,
    JobMediaRenderType? renderType,
    String? contentType,
    String? fileName,
    String? storagePath,
  }) {
    return JobMediaDisplayItem(
      url: url ?? this.url,
      renderType: renderType ?? this.renderType,
      contentType: contentType ?? this.contentType,
      fileName: fileName ?? this.fileName,
      storagePath: storagePath ?? this.storagePath,
    );
  }

  bool get isImage => renderType == JobMediaRenderType.image;
  bool get isVideo => renderType == JobMediaRenderType.video;
  bool get isFile => renderType == JobMediaRenderType.file;

  static List<JobMediaDisplayItem> fromSources({
    List<Map<String, dynamic>>? media,
    List<String>? imageUrls,
    List<Map<String, dynamic>>? fallbackItems,
  }) {
    final seen = <String>{};
    final items = <JobMediaDisplayItem>[];

    void addItem(JobMediaDisplayItem item) {
      if (item.url.isEmpty || seen.contains(item.url)) return;
      seen.add(item.url);
      items.add(item);
      if (kDebugMode) {
        debugPrint('[JobMedia] url=${item.url}');
        debugPrint('[JobMedia] contentType=${item.contentType ?? 'null'}');
        debugPrint('[JobMedia] renderType=${item.renderType.name}');
      }
    }

    if (media != null) {
      for (final raw in media) {
        addItem(JobMediaDisplayItem.fromMap(raw));
      }
    }

    for (final url in imageUrls ?? const <String>[]) {
      addItem(JobMediaDisplayItem.fromMap({'url': url}));
    }

    if (items.isEmpty && fallbackItems != null) {
      for (final raw in fallbackItems) {
        addItem(JobMediaDisplayItem.fromMap(raw));
      }
    }

    return items;
  }

  factory JobMediaDisplayItem.fromMap(Map<String, dynamic> map) {
    final url = extractUrl(map);
    final contentType = _readString(map['contentType']);
    final fileName = _readString(map['fileName']) ?? _readString(map['name']);
    final storagePath = _readString(map['storagePath']);
    final explicitType = _readString(map['type'])?.toLowerCase();

    final renderType = resolveRenderType(
      url: url,
      contentType: contentType,
      fileName: fileName,
      explicitType: explicitType,
    );

    return JobMediaDisplayItem(
      url: url,
      renderType: renderType,
      contentType: contentType,
      fileName: fileName,
      storagePath: storagePath,
    );
  }

  static String extractUrl(Map<String, dynamic> map) {
    for (final key in ['url', 'downloadUrl', 'downloadURL', 'mediaUrl']) {
      final value = _readString(map[key]);
      if (value != null && value.isNotEmpty) return value;
    }
    return '';
  }

  static JobMediaRenderType resolveRenderType({
    required String url,
    String? contentType,
    String? fileName,
    String? explicitType,
  }) {
    final normalizedContentType = contentType?.trim().toLowerCase();
    if (normalizedContentType != null && normalizedContentType.isNotEmpty) {
      if (normalizedContentType.startsWith('video/')) {
        return JobMediaRenderType.video;
      }
      if (normalizedContentType.startsWith('image/')) {
        return JobMediaRenderType.image;
      }
    }

    if (explicitType == 'video') return JobMediaRenderType.video;
    if (explicitType == 'image') {
      if (_looksLikeVideo(url, fileName: fileName)) {
        return JobMediaRenderType.video;
      }
      if (normalizedContentType != null && normalizedContentType.startsWith('video/')) {
        return JobMediaRenderType.video;
      }
      return JobMediaRenderType.image;
    }

    if (_looksLikeVideo(url, fileName: fileName)) {
      return JobMediaRenderType.video;
    }
    if (_looksLikeImage(url, fileName: fileName)) {
      return JobMediaRenderType.image;
    }
    return JobMediaRenderType.file;
  }

  static bool _looksLikeVideo(String url, {String? fileName}) {
    final ext = _extensionFrom(url, fileName);
    return ext == 'mp4' || ext == 'mov' || ext == 'webm' || ext == 'm4v';
  }

  static bool _looksLikeImage(String url, {String? fileName}) {
    final ext = _extensionFrom(url, fileName);
    return ext == 'jpg' ||
        ext == 'jpeg' ||
        ext == 'png' ||
        ext == 'webp' ||
        ext == 'gif' ||
        ext == 'heic' ||
        ext == 'heif';
  }

  static String? _extensionFrom(String url, String? fileName) {
    for (final source in [fileName, _objectPath(url), _pathBeforeQuery(url)]) {
      if (source == null || source.isEmpty) continue;
      final dot = source.lastIndexOf('.');
      if (dot <= 0 || dot >= source.length - 1) continue;
      final ext = source.substring(dot + 1).toLowerCase();
      if (ext.contains('/') || ext.contains('?')) continue;
      return ext;
    }
    return null;
  }

  static String? _pathBeforeQuery(String url) {
    final queryIndex = url.indexOf('?');
    final path = queryIndex >= 0 ? url.substring(0, queryIndex) : url;
    return path.isEmpty ? null : path;
  }

  static String? _objectPath(String url) {
    final uri = Uri.tryParse(url);
    if (uri == null) return null;
    final decoded = Uri.decodeComponent(uri.path);
    if (decoded.contains('/o/')) {
      return decoded.split('/o/').last;
    }
    return decoded;
  }

  static String? _decodedPath(String url) {
    return _objectPath(url);
  }

  static String? _readString(dynamic value) {
    if (value == null) return null;
    final text = value.toString().trim();
    return text.isEmpty ? null : text;
  }
}
