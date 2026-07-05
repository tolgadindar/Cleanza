/// Emergency-only service categories for the acil request flow.
class EmergencyJobCategories {
  EmergencyJobCategories._();

  static const explanation =
      'Acil işler, 1-3 saat içinde müdahale gerektiren işlerdir. '
      'Ambulans mantığı değildir; uygun ustalara hızlı bildirim gönderilir.';

  static const allowed = [
    'Elektrik',
    'Su Tesisatı',
    'Kombi / Klima',
    'Çilingir',
    'Gider / Tıkanıklık',
    'Cam / Kapı',
    'Acil Temizlik',
  ];

  static bool isAllowed(String? category) {
    if (category == null || category.trim().isEmpty) return false;
    final normalized = category.trim().toLowerCase();
    return allowed.any((value) => value.toLowerCase() == normalized);
  }

  static String? validationError(String? category) {
    if (isAllowed(category)) return null;
    return 'Lütfen acil iş için uygun bir kategori seçin.';
  }
}
