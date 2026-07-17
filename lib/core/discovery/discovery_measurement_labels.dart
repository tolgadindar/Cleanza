/// Keşif ölçü alanları — müşteri UI için Türkçe etiket ve birim.
class DiscoveryMeasurementLabels {
  DiscoveryMeasurementLabels._();

  static const Map<String, String> labels = {
    'bathroomSqm': 'Banyo alanı',
    'bathroom_sqm': 'Banyo alanı',
    'roomCount': 'Oda / alan sayısı',
    'room_count': 'Oda / alan sayısı',
    'affected_room_count': 'Oda / alan sayısı',
    'kitchenSqm': 'Mutfak alanı',
    'kitchen_sqm': 'Mutfak alanı',
    'facadeSqm': 'Cephe alanı',
    'facade_sqm': 'Cephe alanı',
    'approxSqm': 'Yaklaşık toplam alan',
    'approx_sqm': 'Yaklaşık toplam alan',
    'width': 'Genişlik',
    'length': 'Uzunluk',
    'height': 'Yükseklik',
    'quantity': 'Adet',
    'pointCount': 'Nokta sayısı',
    'point_count': 'Nokta sayısı',
  };

  static bool _isEmpty(dynamic value) {
    if (value == null) return true;
    if (value is String && value.trim().isEmpty) return true;
    if (value is String && value.trim().toLowerCase() == 'null') return true;
    return false;
  }

  static String? _unitFor(String key) {
    final k = key.trim();
    if (k.toLowerCase().contains('sqm') || k.endsWith('_sqm')) return 'm²';
    if (k == 'width' || k == 'length' || k == 'height') return 'metre';
    if (k == 'quantity' ||
        k == 'pointCount' ||
        k == 'point_count' ||
        k == 'roomCount' ||
        k == 'room_count' ||
        k == 'affected_room_count') {
      return 'adet';
    }
    return null;
  }

  static String? labelFor(String key) => labels[key] ?? labels[key.trim()];

  /// Tek satır: "Yaklaşık toplam alan: 30 m²"
  static String? formatEntry(String key, dynamic value) {
    if (_isEmpty(value)) return null;
    final label = labelFor(key);
    if (label == null) return null; // bilinmeyen anahtarları müşteriye gösterme
    final unit = _unitFor(key);
    final raw = value.toString().trim();
    if (unit == null) return '$label: $raw';
    if (raw.endsWith(unit) || raw.endsWith('m2') || raw.endsWith('m²')) {
      return '$label: $raw';
    }
    return '$label: $raw $unit';
  }

  /// Ölçü map'inden müşteri satırları (null/boş hariç, Türkçe).
  static List<String> formatRows(dynamic measurements) {
    if (measurements == null) return const [];
    if (measurements is String) {
      final t = measurements.trim();
      if (t.isEmpty || t == 'null' || t.startsWith('{') || t.startsWith('[')) {
        // Ham Map.toString() veya boş — gösterme.
        if (t.startsWith('{') || t.startsWith('[')) return const [];
        return t.isEmpty ? const [] : [t];
      }
      return [t];
    }
    if (measurements is! Map) return const [];
    final rows = <String>[];
    // Tercih edilen sıra
    const preferred = [
      'approxSqm',
      'approx_sqm',
      'kitchenSqm',
      'kitchen_sqm',
      'bathroomSqm',
      'bathroom_sqm',
      'facadeSqm',
      'facade_sqm',
      'roomCount',
      'room_count',
      'affected_room_count',
      'width',
      'length',
      'height',
      'quantity',
      'pointCount',
      'point_count',
    ];
    final map = Map<String, dynamic>.from(measurements);
    final seen = <String>{};
    for (final key in preferred) {
      if (!map.containsKey(key)) continue;
      final line = formatEntry(key, map[key]);
      if (line == null) continue;
      final label = labelFor(key)!;
      if (seen.contains(label)) continue;
      seen.add(label);
      rows.add(line);
    }
    for (final entry in map.entries) {
      if (preferred.contains(entry.key)) continue;
      final line = formatEntry(entry.key, entry.value);
      if (line == null) continue;
      final label = labelFor(entry.key);
      if (label != null && seen.contains(label)) continue;
      if (label != null) seen.add(label);
      rows.add(line);
    }
    return rows;
  }
}
