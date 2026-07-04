import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/widgets/location/safe_location_map_preview.dart';

void main() {
  testWidgets('placeholder shows Turkish retry message', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SafeLocationMapPlaceholder(
            height: 160,
            message: 'Konum alınamadı',
            onRetry: () {},
          ),
        ),
      ),
    );

    expect(find.text('Konum alınamadı'), findsOneWidget);
    expect(find.text('Tekrar Dene'), findsOneWidget);
  });

  testWidgets('safe preview builds without throwing', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SafeLocationMapPreview(
            latitude: 38.4192,
            longitude: 27.1287,
            height: 180,
            locationLabel: 'İzmir Konak',
          ),
        ),
      ),
    );

    expect(tester.takeException(), isNull);
    expect(find.byType(SafeLocationMapPreview), findsOneWidget);
  });
}
