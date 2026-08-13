import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/category_availability_service.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';

final categoryAvailabilityServiceProvider =
    Provider<CategoryAvailabilityService>(
      (ref) => CategoryAvailabilityService(),
    );

final customerCategoryAvailabilityProvider =
    FutureProvider<Map<String, CategoryAvailabilityInfo>>((ref) async {
      final user = ref.watch(currentUserModelProvider).value;
      final categories =
          ref.watch(categoriesProvider).value ?? getDefaultCategories();
      final service = ref.read(categoryAvailabilityServiceProvider);

      return service.checkCategoriesForLocation(
        categories: categories,
        city: user?.city,
        district: user?.district,
        neighborhood: null,
      );
    });
