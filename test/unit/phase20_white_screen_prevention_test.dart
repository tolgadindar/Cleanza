import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/widgets/design_system/cleanza_dialogs.dart';

void main() {
  testWidgets('render error fallback avoids white screen', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: CleanzaRenderErrorFallback()),
    );
    expect(find.text('Ekran yüklenemedi'), findsOneWidget);
    expect(find.textContaining('güvenli modda'), findsOneWidget);
  });
}
