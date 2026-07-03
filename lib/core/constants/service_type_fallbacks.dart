import '../../features/discovery/models/discovery_form_model.dart';

/// Default service-type options when discovery question options are missing.
class ServiceTypeFallbacks {
  ServiceTypeFallbacks._();

  static List<QuestionOption> resolveOptions(
    String categoryName,
    List<QuestionOption>? existing,
  ) {
    if (existing != null && existing.isNotEmpty) return existing;
    return forCategory(categoryName);
  }

  static List<QuestionOption> forCategory(String categoryName) {
    final key = categoryName.toLowerCase().trim();

    if (key.contains('elektrik')) return List<QuestionOption>.from(_elektrik);
    if (key.contains('su tesis') ||
        key.contains('tesisat') ||
        key.contains('sıhhi') ||
        key.contains('sihhi')) {
      return List<QuestionOption>.from(_plumbing);
    }
    if (key.contains('boya') || key.contains('badana')) {
      return List<QuestionOption>.from(_painting);
    }

    return List<QuestionOption>.from(_generic);
  }

  static final List<QuestionOption> _elektrik = [
    QuestionOption(id: 'ariza', label: 'Arıza'),
    QuestionOption(id: 'onarim', label: 'Onarım'),
    QuestionOption(id: 'montaj', label: 'Montaj'),
    QuestionOption(id: 'pano', label: 'Pano Yenileme / Güç Artışı'),
    QuestionOption(id: 'komple', label: 'Komple Tesisat Yenileme'),
    QuestionOption(id: 'aydinlatma', label: 'Aydınlatma'),
    QuestionOption(id: 'priz_anahtar', label: 'Priz / Anahtar'),
    QuestionOption(id: 'sigorta_kacak', label: 'Sigorta / Kaçak Akım'),
    QuestionOption(id: 'diger', label: 'Diğer'),
  ];

  static final List<QuestionOption> _plumbing = [
    QuestionOption(id: 'ariza', label: 'Arıza'),
    QuestionOption(id: 'onarim', label: 'Onarım'),
    QuestionOption(id: 'montaj', label: 'Montaj'),
    QuestionOption(id: 'tikaniklik', label: 'Tıkanıklık'),
    QuestionOption(id: 'kacak', label: 'Su Kaçağı'),
    QuestionOption(id: 'batarya', label: 'Batarya / Musluk'),
    QuestionOption(id: 'klozet', label: 'Klozet / Sifon'),
    QuestionOption(id: 'diger', label: 'Diğer'),
  ];

  static final List<QuestionOption> _painting = [
    QuestionOption(id: 'boya', label: 'Boya'),
    QuestionOption(id: 'badana', label: 'Badana'),
    QuestionOption(id: 'astar', label: 'Astar / Macun'),
    QuestionOption(id: 'duvar', label: 'Duvar Onarımı'),
    QuestionOption(id: 'tavan', label: 'Tavan Boyası'),
    QuestionOption(id: 'dis_cephe', label: 'Dış Cephe'),
    QuestionOption(id: 'diger', label: 'Diğer'),
  ];

  static final List<QuestionOption> _generic = [
    QuestionOption(id: 'ariza', label: 'Arıza'),
    QuestionOption(id: 'onarim', label: 'Onarım'),
    QuestionOption(id: 'montaj', label: 'Montaj'),
    QuestionOption(id: 'diger', label: 'Diğer'),
  ];
}
