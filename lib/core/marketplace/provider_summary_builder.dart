import '../../models/user_model.dart';
import '../users/public_display_name.dart';
import 'provider_permission_resolver.dart';

/// Algorithmic Turkish provider summary for customer offer cards.
class ProviderSummaryBuilder {
  ProviderSummaryBuilder._();

  static String build(UserModel provider) {
    final name = _displayName(provider);
    final specialty = _specialty(provider);
    final experience = provider.experienceYears;
    final location = _locationPhrase(provider);
    final tierHint = _tierHint(provider);

    final buffer = StringBuffer();
    buffer.write(name);

    if (specialty != null) {
      if (experience != null && experience > 0) {
        buffer.write(', $specialty alanında uzman, $experience yıllık deneyime sahip');
        buffer.write(tierHint != null ? ' $tierHint' : '');
        buffer.write(' bir ustadır.');
      } else {
        buffer.write(', $specialty alanında hizmet veren');
        buffer.write(tierHint != null ? ' $tierHint' : ' onaylı');
        buffer.write(' bir ustadır.');
      }
    } else if (experience != null && experience > 0) {
      buffer.write(', $experience yıllık deneyime sahip');
      buffer.write(tierHint != null ? ' $tierHint' : ' onaylı');
      buffer.write(' bir ustadır.');
    } else {
      buffer.write(tierHint != null ? ', $tierHint bir ustadır.' : ', onaylı bir ustadır.');
    }

    if (location != null) {
      buffer.write(' $location bölgesinde hizmet vermektedir.');
    } else {
      buffer.write('.');
    }

    return buffer.toString().replaceAll('  ', ' ').trim();
  }

  static String specialtyTitle(UserModel provider) {
    final primary = provider.primaryCategory?.trim();
    if (primary != null && primary.isNotEmpty) return primary;

    final profession = provider.profession?.trim();
    if (profession != null && profession.isNotEmpty) return profession;

    final categories = provider.serviceCategories;
    if (categories != null && categories.isNotEmpty) {
      return categories.first.trim();
    }
    return 'Genel Hizmet';
  }

  static String? locationLine(UserModel provider) {
    return _locationPhrase(provider);
  }

  static String _displayName(UserModel provider) {
    final raw = PublicDisplayName.forProvider(provider);
    if (raw.toLowerCase().contains('usta')) return raw;
    return '$raw Usta';
  }

  static String? _specialty(UserModel provider) {
    final primary = provider.primaryCategory?.trim();
    if (primary != null && primary.isNotEmpty) return _lowerSpecialty(primary);

    final profession = provider.profession?.trim();
    if (profession != null && profession.isNotEmpty) return _lowerSpecialty(profession);

    final categories = provider.serviceCategories;
    if (categories != null && categories.isNotEmpty) {
      return _lowerSpecialty(categories.first.trim());
    }
    return null;
  }

  static String _lowerSpecialty(String value) {
    final trimmed = value.trim();
    if (trimmed.isEmpty) return trimmed;
    return trimmed[0].toLowerCase() + trimmed.substring(1);
  }

  static String? _tierHint(UserModel provider) {
    if (ProviderPermissionResolver.isBadged(provider)) return 'rozetli';
    if (provider.isApprovedProvider) return 'onaylı';
    final tier = provider.resolvedProviderTier;
    if (tier == ProviderTier.verified) return 'rozetli';
    if (tier == ProviderTier.discovery) return 'keşif';
    if (tier == ProviderTier.emergency) return 'acil durum';
    return null;
  }

  static String? _locationPhrase(UserModel provider) {
    final city = provider.serviceCity?.trim();
    final district = provider.serviceDistricts?.isNotEmpty == true
        ? provider.serviceDistricts!.first.trim()
        : null;
    final neighborhood = provider.serviceNeighborhoods?.isNotEmpty == true
        ? provider.serviceNeighborhoods!.first.trim()
        : null;

    final parts = <String>[];
    if (city != null && city.isNotEmpty) parts.add(city);
    if (district != null && district.isNotEmpty) parts.add(district);
    if (neighborhood != null && neighborhood.isNotEmpty) parts.add('$neighborhood Mahallesi');

    if (parts.isEmpty) return null;
    return parts.join(' ');
  }
}
