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

  static String _capitalizeWord(String value) {
    if (value.isEmpty) return value;
    if (value.length == 1) return value.toUpperCase();
    return value[0].toUpperCase() + value.substring(1).toLowerCase();
  }
}
