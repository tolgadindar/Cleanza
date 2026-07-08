/// Turkish offer-count badge text for job cards.
class OfferCountLabel {
  OfferCountLabel._();

  static String format(int count) {
    if (count <= 0) return '0 teklif';
    return '$count teklif';
  }
}
