import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/screens/crm/crm_providers_section.dart';
import 'package:cleanza/screens/crm/widgets/crm_halletsin_leads_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// The owner phones ad leads himself (2026-12-24): each row dials, and the
/// "Arandı" mark is what keeps Elif, the backup caller, away.
void main() {
  group('called mark', () {
    test('calledAt or the older contacted status; registered alone is not', () {
      expect(isQuickLeadCalled({'status': 'new'}), isFalse);
      expect(isQuickLeadCalled({'status': 'registered'}), isFalse);
      expect(isQuickLeadCalled({'status': 'contacted'}), isTrue);
      expect(
        isQuickLeadCalled({'status': 'registered', 'calledAt': 1}),
        isTrue,
      );
    });

    test('a new lead flips status and time stamp together', () {
      expect(quickLeadCalledUpdate({'status': 'new'})['status'], 'contacted');
      expect(quickLeadCalledUpdate({'status': 'new'}).keys, contains('calledAt'));
      expect(quickLeadCalledUpdate({'status': 'contacted'})['status'], 'new');
    });

    test('a registered lead keeps its server status', () {
      final update = quickLeadCalledUpdate({'status': 'registered'});
      expect(update.keys, ['calledAt']);
    });
  });

  group('Halletsin row', () {
    final launched = <String>[];
    const channel = MethodChannel('plugins.flutter.io/url_launcher');

    Future<void> pump(WidgetTester tester, Size size) async {
      launched.clear();
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(channel, (
        call,
      ) async {
        if (call.method == 'launch') {
          launched.add((call.arguments as Map)['url'] as String);
        }
        return true;
      });
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            customerQuickLeadsProvider.overrideWith(
              (ref) => Stream.value([
                {
                  'id': 'a',
                  'status': 'new',
                  'category': 'Boya/Badana',
                  'fullName': 'Deneme Kişi',
                  'phone': '+905551112233',
                },
              ]),
            ),
          ],
          child: const MaterialApp(
            home: Scaffold(body: CrmHalletsinLeadsCard()),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    for (final size in const [Size(360, 740), Size(1200, 800)]) {
      testWidgets('dials the lead at ${size.width.toInt()} px', (tester) async {
        await pump(tester, size);
        expect(tester.takeException(), isNull);
        // The name and number stay readable next to the buttons.
        expect(
          tester.getSize(find.textContaining('+905551112233')).width,
          greaterThan(120),
        );
        expect(find.byTooltip('WhatsApp\'tan yaz'), findsOneWidget);
        await tester.tap(find.byTooltip('Ara'));
        await tester.pump();
        expect(launched, ['tel:+905551112233']);
      });
    }
  });
}
