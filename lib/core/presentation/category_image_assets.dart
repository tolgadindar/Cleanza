/// Presentation-only image resolver for category cards.
///
/// Canonical workflow/category decisions continue to live in the catalog and
/// marketplace services. This class only maps existing IDs and display labels
/// to bundled visual assets.
class CategoryImageAssets {
  CategoryImageAssets._();

  static String? resolve(Map<String, dynamic> category) {
    final id = _normalize(category['id']?.toString());
    final name = _normalize(category['name']?.toString());
    return _resolveValue(id) ?? _resolveValue(name);
  }

  static String? _resolveValue(String value) {
    if (value.isEmpty) return null;

    const exact = <String, String>{
      'temizlik': 'assets/images/category-temizlik.jpg',
      'cleaning': 'assets/images/category-temizlik.jpg',
      'tesisat': 'assets/images/category-su-tesisati.jpg',
      'su_tesisati': 'assets/images/category-su-tesisati.jpg',
      'plumbing': 'assets/images/category-su-tesisati.jpg',
      'elektrik': 'assets/images/category-elektrik.jpg',
      'electric': 'assets/images/category-elektrik.jpg',
      'boya': 'assets/images/category-boya-badana.jpg',
      'boya_badana': 'assets/images/category-boya-badana.jpg',
      'painting': 'assets/images/category-boya-badana.jpg',
      'fayans': 'assets/images/category-fayans-seramik.jpg',
      'fayans_seramik': 'assets/images/category-fayans-seramik.jpg',
      'montaj': 'assets/images/category-montaj.jpg',
      'montaj_kurulum': 'assets/images/category-montaj.jpg',
      'installation': 'assets/images/category-montaj.jpg',
      'tadilat': 'assets/images/category-kucuk-tadilat.jpg',
      'renovation': 'assets/images/category-kucuk-tadilat.jpg',
      'pest_control': 'assets/images/category-ilaclama.jpg',
      'ilaclama': 'assets/images/category-ilaclama.jpg',
      'periodic_maintenance': 'assets/images/category-periyodik-bakim.jpg',
      'periyodik_bakim': 'assets/images/category-periyodik-bakim.jpg',
      'white_goods': 'assets/images/category-beyaz-esya.jpg',
      'beyaz_esya': 'assets/images/category-beyaz-esya.jpg',
      'boiler_ac': 'assets/images/category-kombi-klima.jpg',
      'klima': 'assets/images/category-kombi-klima.jpg',
      'klima_havalandirma': 'assets/images/category-kombi-klima.jpg',
      'garden_outdoor': 'assets/images/category-bahce-dis-alan.jpg',
      'peyzaj': 'assets/images/category-bahce-dis-alan.jpg',
      'bahce_dis': 'assets/images/category-bahce-dis-alan.jpg',
      'lock_door_window': 'assets/images/category-cilingir-kapi-pencere.jpg',
      'kapi_pencere': 'assets/images/category-cilingir-kapi-pencere.jpg',
      'door_window': 'assets/images/category-cilingir-kapi-pencere.jpg',
      'ironwork': 'assets/images/category-demir-dograma.jpg',
      'demir_dograma': 'assets/images/category-demir-dograma.jpg',
      'water_purification': 'assets/images/category-su-aritma.jpg',
      'su_aritma': 'assets/images/category-su-aritma.jpg',
    };

    final direct = exact[value];
    if (direct != null) return direct;
    if (value.contains('fayans') || value.contains('seramik')) {
      return 'assets/images/category-fayans-seramik.jpg';
    }
    if (value.contains('kucuk_tadilat')) {
      return 'assets/images/category-kucuk-tadilat.jpg';
    }
    if (value.contains('kombi') || value.contains('klima')) {
      return 'assets/images/category-kombi-klima.jpg';
    }
    if (value.contains('cilingir') ||
        value.contains('kapi') ||
        value.contains('pencere')) {
      return 'assets/images/category-cilingir-kapi-pencere.jpg';
    }
    if (value.contains('ilaclama') ||
        value.contains('hasere') ||
        value.contains('pest')) {
      return 'assets/images/category-ilaclama.jpg';
    }
    return null;
  }

  static String _normalize(String? value) {
    return (value ?? '')
        .trim()
        .toLowerCase()
        .replaceAll('ç', 'c')
        .replaceAll('ğ', 'g')
        .replaceAll('ı', 'i')
        .replaceAll('ö', 'o')
        .replaceAll('ş', 's')
        .replaceAll('ü', 'u')
        .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
        .replaceAll(RegExp(r'^_+|_+$'), '');
  }
}
