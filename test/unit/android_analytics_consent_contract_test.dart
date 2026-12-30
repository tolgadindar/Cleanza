import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Android measures nothing before the person accepts it', () {
    final manifest = File(
      'android/app/src/main/AndroidManifest.xml',
    ).readAsStringSync();

    expect(
      manifest,
      matches(
        RegExp(
          r'firebase_analytics_collection_enabled"\s+android:value="false"',
        ),
      ),
    );
    // "deactivated" would be permanent: accepting could no longer turn it on.
    expect(
      manifest,
      isNot(contains('firebase_analytics_collection_deactivated')),
    );
    expect(
      File('lib/services/analytics_service.dart').readAsStringSync(),
      contains('setAnalyticsCollectionEnabled(enabled)'),
    );
  });
}
