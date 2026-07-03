import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../utils/turkish_cities.dart';

/// Prevents DropdownButton assertion failures from stale or aliased values.
class SafeDropdown {
  SafeDropdown._();

  static List<String> deduplicateValues(List<String> values) {
    final seen = <String>{};
    final result = <String>[];
    for (final value in values) {
      final trimmed = value.trim();
      if (trimmed.isEmpty || seen.contains(trimmed)) continue;
      seen.add(trimmed);
      result.add(trimmed);
    }
    return result;
  }

  /// Returns a value that appears exactly once in [itemValues], or a safe fallback.
  static String? resolveValue({
    required String dropdownName,
    required String? selectedValue,
    required List<String> itemValues,
    bool fallbackToFirstItem = false,
    bool normalizeAsCity = false,
    String? cityForDistrict,
  }) {
    final items = deduplicateValues(itemValues);

    if (items.isEmpty) {
      _log(
        dropdownName: dropdownName,
        selectedValue: selectedValue,
        itemValues: items,
        duplicateCount: 0,
        fallback: null,
        reason: 'empty-items',
      );
      return null;
    }

    if (selectedValue == null || selectedValue.trim().isEmpty) {
      return null;
    }

    final trimmed = selectedValue.trim();
    final exactMatches = items.where((item) => item == trimmed).length;
    if (exactMatches == 1) {
      return trimmed;
    }

    String? normalized;
    if (normalizeAsCity) {
      normalized = TurkishCities.normalizeCity(trimmed);
    } else if (cityForDistrict != null) {
      normalized = TurkishCities.normalizeDistrict(cityForDistrict, trimmed);
    } else {
      normalized = _matchByFold(trimmed, items);
    }

    if (normalized != null && items.contains(normalized)) {
      _log(
        dropdownName: dropdownName,
        selectedValue: selectedValue,
        itemValues: items,
        duplicateCount: exactMatches,
        fallback: normalized,
        reason: normalizeAsCity
            ? 'city-normalized'
            : (cityForDistrict != null ? 'district-normalized' : 'fold-match'),
      );
      return normalized;
    }

    final foldMatch = _matchByFold(trimmed, items);
    if (foldMatch != null) {
      _log(
        dropdownName: dropdownName,
        selectedValue: selectedValue,
        itemValues: items,
        duplicateCount: exactMatches,
        fallback: foldMatch,
        reason: 'fold-match',
      );
      return foldMatch;
    }

    final fallback = fallbackToFirstItem ? items.first : null;
    _log(
      dropdownName: dropdownName,
      selectedValue: selectedValue,
      itemValues: items,
      duplicateCount: exactMatches,
      fallback: fallback,
      reason: fallbackToFirstItem ? 'fallback-first-item' : 'invalid-stale-value',
    );
    return fallback;
  }

  static String? _matchByFold(String raw, List<String> items) {
    final folded = TurkishCities.foldForCompare(raw);
    for (final item in items) {
      if (TurkishCities.foldForCompare(item) == folded) {
        return item;
      }
    }
    return null;
  }

  static void _log({
    required String dropdownName,
    required String? selectedValue,
    required List<String> itemValues,
    required int duplicateCount,
    required String? fallback,
    required String reason,
  }) {
    if (!kDebugMode) return;
    final message =
        '[SafeDropdown] name=$dropdownName selected=${selectedValue ?? 'null'} '
        'items=${itemValues.length} duplicateMatches=$duplicateCount '
        'fallback=${fallback ?? 'null'} reason=$reason '
        'itemValues=$itemValues';
    debugPrint(message);
  }

  static List<DropdownMenuItem<String>> menuItems(
    List<String> values, {
    Widget Function(String value)? labelBuilder,
  }) {
    return deduplicateValues(values)
        .map(
          (value) => DropdownMenuItem<String>(
            value: value,
            child: labelBuilder?.call(value) ?? Text(value),
          ),
        )
        .toList();
  }
}

class SafeDropdownButtonFormField extends StatelessWidget {
  const SafeDropdownButtonFormField({
    super.key,
    required this.name,
    required this.value,
    required this.items,
    required this.onChanged,
    this.decoration,
    this.dropdownColor,
    this.style,
    this.fallbackToFirstItem = false,
    this.normalizeAsCity = false,
    this.cityForDistrict,
    this.hint,
  });

  final String name;
  final String? value;
  final List<String> items;
  final ValueChanged<String?>? onChanged;
  final InputDecoration? decoration;
  final Color? dropdownColor;
  final TextStyle? style;
  final bool fallbackToFirstItem;
  final bool normalizeAsCity;
  final String? cityForDistrict;
  final Widget? hint;

  @override
  Widget build(BuildContext context) {
    final safeValue = SafeDropdown.resolveValue(
      dropdownName: name,
      selectedValue: value,
      itemValues: items,
      fallbackToFirstItem: fallbackToFirstItem,
      normalizeAsCity: normalizeAsCity,
      cityForDistrict: cityForDistrict,
    );

    return DropdownButtonFormField<String>(
      value: safeValue,
      decoration: decoration,
      dropdownColor: dropdownColor,
      style: style,
      hint: hint,
      items: SafeDropdown.menuItems(items),
      onChanged: onChanged,
    );
  }
}
