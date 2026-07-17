import 'turkish_relative_time.dart';

/// Exact Turkish timestamps for job cards (never relative-only).
class JobTimestampFormatter {
  JobTimestampFormatter._();

  static String pad2(int n) => n.toString().padLeft(2, '0');

  static String exact(DateTime? dt) {
    if (dt == null) return '—';
    final local = dt.toLocal();
    return '${pad2(local.day)}.${pad2(local.month)}.${local.year} '
        '${pad2(local.hour)}:${pad2(local.minute)}:${pad2(local.second)}';
  }

  static String createdLine(DateTime? createdAt) =>
      'Oluşturulma: ${exact(createdAt)}';

  static String publishedLine(DateTime? publishedAt) =>
      'Yayına açılma: ${exact(publishedAt)}';

  static String updatedLine(DateTime? updatedAt) =>
      'Son güncelleme: ${exact(updatedAt)}';

  /// Primary exact lines + optional secondary relative hint.
  static List<String> cardLines({
    required DateTime? createdAt,
    DateTime? publishedAt,
    DateTime? updatedAt,
    bool includeRelative = true,
  }) {
    final lines = <String>[createdLine(createdAt)];
    if (publishedAt != null) {
      lines.add(publishedLine(publishedAt));
    }
    if (updatedAt != null) {
      lines.add(updatedLine(updatedAt));
    }
    if (includeRelative && createdAt != null) {
      lines.add(TurkishRelativeTime.format(createdAt));
    }
    return lines;
  }

  static String compactPrimary({
    required DateTime? createdAt,
    DateTime? publishedAt,
  }) {
    final primary = publishedAt ?? createdAt;
    final label = publishedAt != null ? 'Yayın' : 'Oluşturulma';
    return '$label: ${exact(primary)}';
  }
}
