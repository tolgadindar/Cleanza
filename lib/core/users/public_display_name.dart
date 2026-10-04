import '../../models/user_model.dart';
import 'real_name_validation.dart';

/// Builds abbreviated public names like "Tolga D." / "Onur D." for cross-party UI.
class PublicDisplayName {
  PublicDisplayName._();

  static const customerFallback = 'Müşteri';
  static const providerFallback = 'Usta';

  static String build({
    required String firstName,
    required String lastName,
  }) {
    final first = _capitalizeWord(firstName.trim());
    final last = lastName.trim();
    if (first.isEmpty) return customerFallback;
    if (last.isEmpty) return first;
    final initial = _capitalizeWord(last[0]);
    return '$first $initial.';
  }

  static String forUser(
    UserModel? user, {
    String fallback = customerFallback,
  }) {
    if (user == null) return fallback;
    final stored = user.publicDisplayName?.trim();
    if (stored != null && stored.isNotEmpty) return stored;

    if (RealNameValidation.isProfileComplete(
      firstName: user.firstName,
      lastName: user.lastName,
      profileCompleted: user.profileCompleted,
    )) {
      return build(
        firstName: user.firstName!,
        lastName: user.lastName!,
      );
    }

    return fromLegacyDisplayName(user.displayName, fallback: fallback);
  }

  static String forProvider(UserModel? provider) {
    return forUser(provider, fallback: providerFallback);
  }

  static String fromLegacyDisplayName(String? displayName, {String fallback = customerFallback}) {
    final raw = displayName?.trim() ?? '';
    if (raw.isEmpty) return fallback;
    final parts = raw.split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.length >= 2) {
      return build(firstName: parts.first, lastName: parts.last);
    }
    return _capitalizeWord(raw);
  }

  static String fullLegalName(UserModel? user, {String fallback = ''}) {
    if (user == null) return fallback;
    final first = user.firstName?.trim() ?? '';
    final last = user.lastName?.trim() ?? '';
    if (first.isNotEmpty && last.isNotEmpty) return '$first $last';
    return user.displayName?.trim() ?? fallback;
  }

  /// Same as [fullLegalName] but for a raw Firestore map — `legalFullName`
  /// is never an actual stored field (it's a UserModel-only getter), so
  /// `map['legalFullName']` is always null and silently falls through to
  /// whatever's next in a `??` chain. Use this instead of reading that key
  /// directly off a raw `doc.data()` map.
  static String fullLegalNameFromMap(
    Map<String, dynamic> map, {
    String fallback = '',
  }) {
    final first = (map['firstName'] as String?)?.trim() ?? '';
    final last = (map['lastName'] as String?)?.trim() ?? '';
    if (first.isNotEmpty && last.isNotEmpty) return '$first $last';
    final display = (map['displayName'] as String?)?.trim();
    if (display != null && display.isNotEmpty) return display;
    return fallback;
  }

  static String _capitalizeWord(String value) {
    if (value.isEmpty) return value;
    if (value.length == 1) return value.toUpperCase();
    return value[0].toUpperCase() + value.substring(1).toLowerCase();
  }
}
