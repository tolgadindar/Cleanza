import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/widgets/assistant/cleanza_assistant_actions.dart';
import 'package:cleanza/widgets/assistant/cleanza_assistant_icon.dart';
import 'package:cleanza/widgets/assistant/cleanza_assistant_launcher.dart';
import 'package:cleanza/widgets/assistant/cleanza_assistant_role.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('phase20 assistant ux', () {
    test('default categories include İlaçlama and Periyodik Bakım', () {
      final categories = getDefaultCategories();
      final pest = categories.firstWhere((c) => c['id'] == 'pest_control');
      final periodic = categories.firstWhere(
        (c) => c['id'] == 'periodic_maintenance',
      );
      expect(pest['name'], 'İlaçlama / Haşere');
      expect(periodic['name'], 'Periyodik Bakım');
    });

    testWidgets('launcher is positioned bottom-right with custom icon', (
      tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: MediaQuery(
            data: const MediaQueryData(size: Size(390, 844)),
            child: Scaffold(
              body: CleanzaAssistantOverlay(
                role: CleanzaAssistantRole.customer,
                child: const Center(child: Text('İçerik')),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(CleanzaAssistantIcon), findsOneWidget);
      expect(find.byIcon(Icons.smart_toy_outlined), findsNothing);

      final positioned = tester.widget<Positioned>(
        find.byWidgetPredicate(
          (w) => w is Positioned && w.right != null && w.right! > 0,
        ),
      );
      expect(positioned.right, greaterThan(0));
      expect(positioned.left, isNull);
      expect(positioned.bottom, greaterThan(0));
    });

    testWidgets('launcher hides when keyboard is open', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: MediaQuery(
            data: const MediaQueryData(
              size: Size(390, 844),
              viewInsets: EdgeInsets.only(bottom: 300),
            ),
            child: Material(
              child: CleanzaAssistantOverlay(
                role: CleanzaAssistantRole.customer,
                child: const Center(child: Text('İçerik')),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byType(CleanzaAssistantIcon), findsNothing);
    });

    testWidgets('semantics identify Cleanza Rehber', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: CleanzaAssistantOverlay(
              role: CleanzaAssistantRole.customer,
              child: const SizedBox.expand(),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.bySemanticsLabel(CleanzaAssistantRole.customer.semanticsLabelTr),
        findsOneWidget,
      );
    });

    testWidgets('first-use label shows Cleanza Rehber', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: CleanzaAssistantOverlay(
              role: CleanzaAssistantRole.provider,
              child: const SizedBox.expand(),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Cleanza Rehber'), findsOneWidget);
      expect(find.text('Sor, yönlendireyim'), findsWidgets);
    });

    test('customer quick actions cover required flows', () {
      final labels = customerAssistantActions().map((a) => a.labelTr).toList();
      expect(labels, contains('Hizmetimi Belirle'));
      expect(labels, contains('Fiyat Aralığını Öğren'));
      expect(labels, contains('Talep Oluştur'));
      expect(labels, contains('Aktif İşimi Sor'));
      expect(labels, contains('Sorun Bildir'));
    });

    test('provider quick actions cover guidance flows', () {
      final labels = providerAssistantActions().map((a) => a.labelTr).toList();
      expect(labels, contains('Sıradaki Adımım'));
      expect(labels, contains('Eğitim ve Tavsiye'));
      expect(labels, contains('Kanıtları Kontrol Et'));
      expect(labels, contains('Müşteriye Mesaj Yaz'));
    });

    test('provider safety note forbids auto-send', () {
      expect(
        CleanzaAssistantRole.provider.safetyNoteTr.toLowerCase(),
        contains('otomatik'),
      );
    });

    test('crm safety note requires manual approval', () {
      expect(
        CleanzaAssistantRole.crm.safetyNoteTr.toLowerCase(),
        contains('manuel'),
      );
    });

    testWidgets('bottom inset clears bottom navigation on narrow screens', (
      tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: MediaQuery(
            data: const MediaQueryData(size: Size(390, 844)),
            child: Scaffold(
              body: CleanzaAssistantOverlay(
                role: CleanzaAssistantRole.customer,
                child: const SizedBox.expand(),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final inset = CleanzaAssistantLauncher.resolveBottomInset(
        tester.element(find.byType(Scaffold)),
      );
      expect(inset, greaterThanOrEqualTo(72));
    });
  });
}
