/// Keşif alan tipleri ve metadata modeli.
enum DiscoveryFieldType {
  text,
  textarea,
  number,
  boolean,
  singleSelect,
  multiSelect,
}

/// Tek bir keşif form alanı.
class DiscoveryField {
  const DiscoveryField({
    required this.id,
    required this.label,
    required this.type,
    this.required = false,
    this.stepIndex = 0,
    this.category,
    this.subCategory,
    this.helpText,
    this.dependsOn,
    this.mediaRequired = false,
    this.measurementRequired = false,
    this.outputKey,
    this.options = const [],
    this.minPhotos = 0,
    this.mediaGroup,
  });

  final String id;
  final String label;
  final DiscoveryFieldType type;
  final bool required;
  final int stepIndex;
  final String? category;
  final String? subCategory;
  final String? helpText;
  final Map<String, dynamic>? dependsOn;
  final bool mediaRequired;
  final bool measurementRequired;
  final String? outputKey;
  final List<String> options;
  final int minPhotos;
  final String? mediaGroup;

  String get requiredLabel => required ? 'Zorunlu' : 'Opsiyonel';

  bool isVisible(Map<String, dynamic> answers) {
    if (dependsOn == null || dependsOn!.isEmpty) return true;
    for (final entry in dependsOn!.entries) {
      final actual = answers[entry.key];
      final expected = entry.value;
      if (expected is bool) {
        if (actual != expected) return false;
      } else if (expected is String) {
        if (actual?.toString() != expected) return false;
      } else if (expected is List) {
        if (!expected.contains(actual?.toString())) return false;
      }
    }
    return true;
  }

  Map<String, dynamic> toMap() => {
        'id': id,
        'label': label,
        'type': type.name,
        'required': required,
        'stepIndex': stepIndex,
        if (category != null) 'category': category,
        if (outputKey != null) 'outputKey': outputKey,
      };
}
