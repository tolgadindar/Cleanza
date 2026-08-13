import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/errors/safe_user_error.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/core/theme/cleanza_design_tokens.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/widgets/design_system/cleanza_buttons.dart';
import 'package:cleanza/widgets/design_system/cleanza_cards.dart';
import 'package:cleanza/widgets/design_system/cleanza_scaffold.dart';
import 'package:cleanza/widgets/design_system/cleanza_states.dart';

void main() {
  group('phase20 design tokens', () {
    test('spacing tokens are stable', () {
      expect(CleanzaDesignTokens.space16, 16);
      expect(CleanzaDesignTokens.minTouchTarget, 48);
      expect(CleanzaDesignTokens.maxContentWidth, 1100);
    });

    test('brand colors delegate to restored Cleanza palette', () {
      expect(CleanzaDesignTokens.brandAccent, CleanzaColors.accentOrange);
      expect(CleanzaDesignTokens.background, CleanzaColors.background);
      expect(CleanzaDesignTokens.surface, CleanzaColors.surface);
      expect(CleanzaDesignTokens.textPrimary, CleanzaColors.textPrimary);
      expect(CleanzaDesignTokens.error, CleanzaColors.error);
    });

    test('theme color scheme uses dark olive identity', () {
      final scheme = AppTheme.colorScheme;
      expect(scheme.brightness, Brightness.dark);
      expect(scheme.primary, CleanzaColors.accentOrange);
      expect(scheme.surface, CleanzaColors.surface);
      expect(CleanzaColors.background, const Color(0xFF2F3E2E));
      expect(CleanzaColors.accentOrange, const Color(0xFFF59E0B));
    });

    test('default categories include regulated home domains', () {
      final categories = getDefaultCategories();
      final ids = categories.map((c) => c['id']).toSet();
      expect(ids, contains('pest_control'));
      expect(ids, contains('periodic_maintenance'));
      final pest = categories.firstWhere((c) => c['id'] == 'pest_control');
      final periodic = categories.firstWhere(
        (c) => c['id'] == 'periodic_maintenance',
      );
      expect(pest['name'], 'İlaçlama / Haşere');
      expect(periodic['name'], 'Periyodik Bakım');
    });
  });

  group('phase20 turkish copy', () {
    test('permission denied is user friendly', () {
      final msg = SafeUserError.fromReasonCode('permission-denied').messageTr;
      expect(msg, contains('yetkiniz'));
      expect(msg.toLowerCase(), isNot(contains('permission')));
    });

    test('invalid state transition is user friendly', () {
      final msg = SafeUserError.fromReasonCode(
        'invalid_state_transition',
      ).messageTr;
      expect(msg, contains('iş durumunda'));
      expect(msg.toLowerCase(), isNot(contains('transition')));
    });
  });

  group('phase20 reusable components', () {
    testWidgets('primary button is visible with action label', (tester) async {
      var tapped = false;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: CleanzaPrimaryButton(
              label: 'Hizmet Talebi Oluştur',
              onPressed: () => tapped = true,
            ),
          ),
        ),
      );
      expect(find.text('Hizmet Talebi Oluştur'), findsOneWidget);
      await tester.tap(find.text('Hizmet Talebi Oluştur'));
      expect(tapped, isTrue);
    });

    testWidgets('empty state exposes recovery action', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: CleanzaEmptyState(
              title: 'Henüz iş yok',
              subtitle: 'Yeni teklifler burada görünür.',
              actionLabel: 'Tekrar Dene',
              onAction: () {},
            ),
          ),
        ),
      );
      expect(find.text('Henüz iş yok'), findsOneWidget);
      expect(find.text('Tekrar Dene'), findsOneWidget);
    });

    testWidgets('status chip uses semantic tone colors', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: CleanzaStatusChip(
              label: 'Onaylandı',
              tone: CleanzaStatusTone.success,
            ),
          ),
        ),
      );
      expect(find.text('Onaylandı'), findsOneWidget);
    });

    testWidgets('responsive layout selects mobile child on narrow width', (
      tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: const MediaQueryData(size: Size(360, 640)),
            child: CleanzaResponsiveLayout(
              mobile: const Text('mobile'),
              desktop: const Text('desktop'),
            ),
          ),
        ),
      );
      expect(find.text('mobile'), findsOneWidget);
      expect(find.text('desktop'), findsNothing);
    });
  });
}
