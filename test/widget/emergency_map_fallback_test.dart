import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/emergency_request_builder.dart';
import 'package:cleanza/widgets/location/safe_location_map_preview.dart';

void main() {
  testWidgets('map unavailable placeholder shows Turkish fallback message', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SafeLocationMapPlaceholder(
            height: 120,
            message: EmergencyRequestBuilder.mapUnavailableUserMessage,
          ),
        ),
      ),
    );

    expect(
      find.text(EmergencyRequestBuilder.mapUnavailableUserMessage),
      findsOneWidget,
    );
  });
}
