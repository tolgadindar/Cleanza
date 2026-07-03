import '../models/job_media_models.dart';

/// Pre-upload limits for customer job media.
class JobMediaLimits {
  JobMediaLimits._();

  static const int maxFiles = 5;
  static const int maxImageBytes = 5 * 1024 * 1024;
  static const int maxVideoBytes = 30 * 1024 * 1024;
  static const int maxImageWidth = 1600;
  static const int imageQuality = 78;

  static const Set<String> acceptedImageContentTypes = {
    'image/jpeg',
    'image/png',
    'image/webp',
  };

  static const Set<String> acceptedVideoContentTypes = {
    'video/mp4',
    'video/quicktime',
    'video/webm',
  };

  static String formatBytes(int bytes) {
    if (bytes < 1024) return '$bytes B';
    if (bytes < 1024 * 1024) {
      return '${(bytes / 1024).toStringAsFixed(1)} KB';
    }
    return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
  }

  static String selectionSummary(List<PendingJobMedia> media) {
    final total = totalKnownBytes(media);
    if (media.isEmpty) return 'Henüz dosya seçilmedi';
    return '${media.length} dosya seçildi · Toplam ${formatBytes(total)}';
  }

  static int totalKnownBytes(List<PendingJobMedia> media) {
    return media.fold<int>(0, (sum, item) => sum + item.knownByteSize);
  }

  static bool exceedsFileCount(List<PendingJobMedia> media) =>
      media.length > maxFiles;

  static Future<JobMediaValidationResult> validateFiles(
    List<PendingJobMedia> files,
  ) async {
    if (files.isEmpty) {
      return JobMediaValidationResult.failure(
        'En az 1 fotoğraf veya video eklemelisin.',
      );
    }

    if (files.length > maxFiles) {
      return JobMediaValidationResult.failure(
        'En fazla $maxFiles fotoğraf veya video yükleyebilirsin.',
      );
    }

    for (var i = 0; i < files.length; i++) {
      final file = files[i];
      final bytes = await file.readBytes();
      file.knownByteSize = bytes.length;

      if (bytes.isEmpty) {
        return JobMediaValidationResult.failure(
          'Seçilen dosyalardan biri boş. Lütfen tekrar seç.',
        );
      }

      if (file.isVideo) {
        if (bytes.length > maxVideoBytes) {
          return JobMediaValidationResult.failure(
            'Video en fazla ${formatBytes(maxVideoBytes)} olabilir. '
            '"${file.name}" ${formatBytes(bytes.length)}.',
          );
        }
      } else if (bytes.length > maxImageBytes) {
        return JobMediaValidationResult.failure(
          'Fotoğraf en fazla ${formatBytes(maxImageBytes)} olabilir. '
          '"${file.name}" ${formatBytes(bytes.length)}.',
        );
      }
    }

    return JobMediaValidationResult.success();
  }
}

class JobMediaValidationResult {
  const JobMediaValidationResult._({
    required this.isValid,
    required this.message,
  });

  factory JobMediaValidationResult.success() {
    return const JobMediaValidationResult._(isValid: true, message: '');
  }

  factory JobMediaValidationResult.failure(String message) {
    return JobMediaValidationResult._(isValid: false, message: message);
  }

  final bool isValid;
  final String message;
}
