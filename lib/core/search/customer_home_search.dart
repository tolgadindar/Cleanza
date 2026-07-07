import '../../models/user_model.dart';
import '../users/public_display_name.dart';
import 'turkish_search.dart';

class CustomerHomeSearchFilter {
  const CustomerHomeSearchFilter(this.query);

  final String query;

  bool get isActive => query.trim().isNotEmpty;

  bool matchesCategory(Map<String, dynamic> category) {
    final name = category['name']?.toString() ?? '';
    return TurkishSearch.matches(query, name);
  }

  bool matchesProvider(UserModel provider) {
    if (!provider.isApprovedProvider) return false;

    final searchable = <String>[
      PublicDisplayName.forProvider(provider),
      provider.displayName ?? '',
      provider.firstName ?? '',
      provider.lastName ?? '',
      provider.profession ?? '',
      provider.primaryCategory ?? '',
      provider.serviceCity ?? '',
      ...(provider.serviceCategories ?? const []),
      ...(provider.serviceDistricts ?? const []),
    ];

    return searchable.any((value) => value.trim().isNotEmpty && TurkishSearch.matches(query, value));
  }

  List<Map<String, dynamic>> filterCategories(List<Map<String, dynamic>> categories) {
    if (!isActive) return categories;
    return categories.where(matchesCategory).toList();
  }

  List<UserModel> filterProviders(List<UserModel> providers) {
    if (!isActive) return providers.where((p) => p.isApprovedProvider).toList();
    return providers.where(matchesProvider).toList();
  }
}
