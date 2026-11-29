import 'dart:io';

import 'package:cleanza/core/presentation/subcategory_image_assets.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('every customer intake service has a packaged storefront image', () {
    var checked = 0;

    for (final category in JobIntakeConfig.all) {
      for (final service in category.serviceTypes) {
        if (service.trim().toLowerCase() == 'diğer') continue;

        final asset = SubcategoryImageAssets.resolve(category.label, service);
        expect(
          asset,
          isNotNull,
          reason: '${category.label} / $service görsel eşleşmesi eksik',
        );
        expect(
          File(asset!).existsSync(),
          isTrue,
          reason: '${category.label} / $service dosyası bulunamadı: $asset',
        );
        checked++;
      }
    }

    expect(checked, 117);
  });
}
