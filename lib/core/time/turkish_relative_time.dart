/// Shared Turkish relative-time formatter for lists, cards, and notifications.
class TurkishRelativeTime {
  TurkishRelativeTime._();

  static DateTime? resolveJobSortTime({
    DateTime? createdAt,
    DateTime? publishedAt,
    DateTime? updatedAt,
  }) {
    return createdAt ?? publishedAt ?? updatedAt;
  }

  static String format(DateTime? dateTime, {DateTime? now}) {
    if (dateTime == null) return '—';
    final reference = now ?? DateTime.now();
    final difference = reference.difference(dateTime);
    if (difference.isNegative || difference.inSeconds < 45) {
      return 'Az önce';
    }
    if (difference.inMinutes < 60) {
      return '${difference.inMinutes} dk önce';
    }
    if (difference.inHours < 24) {
      return '${difference.inHours} saat önce';
    }
    if (difference.inDays == 1) {
      return '1 gün önce';
    }
    return '${difference.inDays} gün önce';
  }
}
