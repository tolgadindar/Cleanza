/// Reusable quality-check model tied to service / work-package catalog keys.
class QualityCheckItem {
  const QualityCheckItem({
    required this.id,
    required this.labelTr,
    this.required = true,
  });

  final String id;
  final String labelTr;
  final bool required;
}

class WorkPackageQualityChecklistCatalog {
  WorkPackageQualityChecklistCatalog._();

  static List<QualityCheckItem> forService({
    String? serviceId,
    String? categoryId,
    String? packageTitle,
  }) {
    final hay = [
      serviceId,
      categoryId,
      packageTitle,
    ].whereType<String>().map((e) => e.toLowerCase()).join(' ');

    if (_matches(hay, const [
      'elektrik',
      'electrical',
      'electric',
      'aydınlatma',
    ])) {
      return const [
        QualityCheckItem(
          id: 'electrical_safety',
          labelTr: 'Elektrik güvenlik / izolasyon kontrolü',
        ),
        QualityCheckItem(
          id: 'electrical_function',
          labelTr: 'Fonksiyon / enerji testleri tamam',
        ),
        QualityCheckItem(
          id: 'panel_cover',
          labelTr: 'Pano / kapak / etiketleme uygun',
        ),
      ];
    }

    if (_matches(hay, const [
      'su',
      'tesisat',
      'plumbing',
      'sıhhi',
      'sihhi',
      'musluk',
    ])) {
      return const [
        QualityCheckItem(
          id: 'plumbing_leak',
          labelTr: 'Sızıntı kontrolü tamam',
        ),
        QualityCheckItem(
          id: 'plumbing_pressure',
          labelTr: 'Basınç / akış testi tamam',
        ),
        QualityCheckItem(
          id: 'fixture_secure',
          labelTr: 'Armatür / bağlantı sabitlemesi uygun',
        ),
      ];
    }

    if (_matches(hay, const [
      'su yalıtım',
      'yalıtım',
      'waterproof',
      'izolasyon',
    ])) {
      return const [
        QualityCheckItem(
          id: 'waterproof_continuity',
          labelTr: 'Yalıtım sürekliliği kontrol edildi',
        ),
        QualityCheckItem(
          id: 'waterproof_corners',
          labelTr: 'Köşe / birleşim detayları uygun',
        ),
      ];
    }

    if (_matches(hay, const ['fayans', 'seramik', 'tile', 'karo'])) {
      return const [
        QualityCheckItem(
          id: 'tile_alignment',
          labelTr: 'Hizalama / kot kontrolü uygun',
        ),
        QualityCheckItem(
          id: 'tile_joints',
          labelTr: 'Derz / kenar işçilikleri uygun',
        ),
      ];
    }

    if (_matches(hay, const [
      'marangoz',
      'dolap',
      'mobilya',
      'cabinet',
      'montaj',
      'installation',
    ])) {
      return const [
        QualityCheckItem(
          id: 'install_secure',
          labelTr: 'Montaj sabitlemesi güvenli',
        ),
        QualityCheckItem(
          id: 'install_function',
          labelTr: 'Kapak / ray / fonksiyon kontrolü tamam',
        ),
      ];
    }

    if (_matches(hay, const [
      'temizlik',
      'cleaning',
      'söküm sonrası',
      'inşaat sonrası',
    ])) {
      return const [
        QualityCheckItem(
          id: 'cleaning_surfaces',
          labelTr: 'Yüzey / zemin temizliği tamam',
        ),
        QualityCheckItem(
          id: 'cleaning_debris',
          labelTr: 'Moloz / atık uzaklaştırıldı',
        ),
        QualityCheckItem(
          id: 'cleaning_handover',
          labelTr: 'Teslim öncesi genel kontrol tamam',
        ),
      ];
    }

    // Generic fallback — still service-agnostic reusable checks.
    return const [
      QualityCheckItem(
        id: 'workmanship',
        labelTr: 'İşçilik kalitesi kabul edilebilir',
      ),
      QualityCheckItem(
        id: 'safety_clear',
        labelTr: 'Güvenlik riski bırakılmadı',
      ),
      QualityCheckItem(id: 'scope_complete', labelTr: 'Kapsam tamamlandı'),
    ];
  }

  static bool allRequiredPassed(
    List<QualityCheckItem> items,
    Map<String, bool> results,
  ) {
    for (final item in items) {
      if (!item.required) continue;
      if (results[item.id] != true) return false;
    }
    return true;
  }

  static bool _matches(String hay, List<String> needles) {
    for (final n in needles) {
      if (hay.contains(n)) return true;
    }
    return false;
  }
}
