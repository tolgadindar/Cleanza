import 'dart:io';

import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/widgets/provider/provider_empty_state_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

String _src(String path) => File(path).readAsStringSync().replaceAll('\r\n', '\n');

Future<void> _pumpCard(WidgetTester tester, Size size) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  // Start from an empty tree: the app remounts every screen when the theme or
  // the window changes, a const card pumped twice would not be rebuilt.
  await tester.pumpWidget(const SizedBox.shrink());
  // The app's own scaling set-up (lib/main.dart): 375 wide design.
  await tester.pumpWidget(
    ScreenUtilInit(
      designSize: const Size(375, 812),
      minTextAdapt: true,
      splitScreenMode: true,
      builder: (_, __) => const MaterialApp(
        home: Scaffold(
          body: Center(child: ProviderEmptyStateCard(message: 'Şu anda hizmet alanınıza uygun açık ilan bulunmuyor.')),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  group('Usta İlanlar ekranı geniş tarayıcıda dev yazı göstermez', () {
    testWidgets('"ilan yok" kartı 1920 genişlikte de telefondaki ölçüde kalır', (tester) async {
      for (final size in const [Size(1920, 855), Size(375, 812)]) {
        await _pumpCard(tester, size);
        final text = tester.widget<Text>(find.textContaining('açık ilan bulunmuyor'));
        expect(text.style!.fontSize, 14, reason: 'genişlik ${size.width}');
        final icon = tester.widget<Icon>(find.byIcon(Icons.work_off_outlined));
        expect(icon.size, 42, reason: 'genişlik ${size.width}');
      }
    });

    testWidgets('kart zemini temadan gelir: gündüz temasında koyu zemine koyu yazı düşmez', (tester) async {
      final before = AppThemeMode.brightness.value;
      addTearDown(() => AppThemeMode.brightness.value = before);
      for (final mode in Brightness.values) {
        AppThemeMode.brightness.value = mode;
        await _pumpCard(tester, const Size(1920, 855));
        final box = tester.widget<Container>(
          find.ancestor(of: find.byIcon(Icons.work_off_outlined), matching: find.byType(Container)).first,
        );
        final bg = (box.decoration! as BoxDecoration).color!;
        final fg = tester.widget<Text>(find.textContaining('açık ilan bulunmuyor')).style!.color!;
        expect(bg, AppTheme.surfaceOlive, reason: '$mode');
        expect(
          (bg.computeLuminance() - fg.computeLuminance()).abs(),
          greaterThan(0.4),
          reason: '$mode: yazı zeminden ayrışmalı',
        );
      }
    });

    test('başlık ve filtreler ekran genişliğiyle çarpılan ölçü kullanmaz', () {
      final src = _src('lib/screens/provider_home_screen.dart');
      final start = src.indexOf('// Sabit ölçüler: `.sp/.w/.h` ekran genişliğiyle çarpıldığı için');
      final end = src.indexOf('if (visibleJobs.isEmpty)');
      expect(start, greaterThan(0));
      expect(end, greaterThan(start));
      final header = src.substring(start, end);
      expect(header, contains("'Sıradaki işler'"));
      // Full width with the cards' own side padding: the header lines up with
      // the card under it instead of floating in the middle.
      expect(
        header,
        contains("key: const Key('provider_feed_header'),\n"
            '                    width: double.infinity,\n'
            '                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),'),
      );
      expect(src, contains('padding: const EdgeInsets.all(20),\n                      child: ProviderEmptyStateCard('));
      expect(RegExp(r'\d\.(sp|w|h)\b').hasMatch(header), isFalse);
      final chip = src.substring(src.indexOf('Widget _filterChip(String label)'), src.indexOf('Widget _buildApprovalTab'));
      expect(RegExp(r'\d\.(sp|w|h)\b').hasMatch(chip), isFalse);
      expect(RegExp(r'\d\.(sp|w|h)\b').hasMatch(_src('lib/widgets/provider/provider_empty_state_card.dart')), isFalse);
    });
  });
}
