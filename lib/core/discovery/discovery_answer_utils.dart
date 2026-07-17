import 'discovery_field.dart';

/// Canonical answer helpers — tek kaynak doğrulama.
class DiscoveryAnswerUtils {
  DiscoveryAnswerUtils._();

  static bool? parseBool(dynamic value) {
    if (value == null) return null;
    if (value is bool) return value;
    final s = value.toString().trim().toLowerCase();
    if (s == 'true' || s == 'yes' || s == 'evet' || s == '1') return true;
    if (s == 'false' || s == 'no' || s == 'hayır' || s == 'hayir' || s == '0') {
      return false;
    }
    return null;
  }

  static num? parseNumber(dynamic value) {
    if (value == null) return null;
    if (value is num) return value;
    final raw = value.toString().trim().replaceAll(',', '.');
    if (raw.isEmpty) return null;
    return num.tryParse(raw);
  }

  /// Zorunlu alan dolu mu? false/Hayır geçerli cevaptır.
  static bool isAnswered(DiscoveryField field, dynamic value) {
    if (value == null) return false;

    switch (field.type) {
      case DiscoveryFieldType.boolean:
        return parseBool(value) != null;
      case DiscoveryFieldType.number:
        final n = parseNumber(value);
        if (n == null) return false;
        return field.measurementRequired || field.required ? n > 0 : true;
      case DiscoveryFieldType.text:
      case DiscoveryFieldType.textarea:
        return value.toString().trim().isNotEmpty;
      case DiscoveryFieldType.singleSelect:
        return value.toString().trim().isNotEmpty;
      case DiscoveryFieldType.multiSelect:
        if (value is List) return value.isNotEmpty;
        if (value is String) return value.trim().isNotEmpty;
        return false;
    }
  }

  /// Draft/Firestore'dan gelen cevapları kanonik tipe çevir.
  static Map<String, dynamic> normalizeAnswers(
    Map<String, dynamic> answers,
    Iterable<DiscoveryField> fields,
  ) {
    final out = Map<String, dynamic>.from(answers);
    for (final field in fields) {
      if (!out.containsKey(field.id)) continue;
      final value = out[field.id];
      switch (field.type) {
        case DiscoveryFieldType.boolean:
          final b = parseBool(value);
          if (b != null) {
            out[field.id] = b;
          } else if (value != null) {
            out.remove(field.id);
          }
          break;
        case DiscoveryFieldType.number:
          final n = parseNumber(value);
          if (n != null) {
            out[field.id] = n;
          }
          break;
        default:
          break;
      }
    }
    return out;
  }
}
