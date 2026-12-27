import 'dart:io';

import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/screens/customer_categories_screen.dart';
import 'package:cleanza/widgets/customer/category_subtitle_tile.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// Real glyph widths under the family name the app theme asks for. The default
/// test font makes every letter a square, so it wraps labels that fit in the
/// app.
Future<void> _loadThemeFont() async {
  final root = Platform.environment['FLUTTER_ROOT'];
  expect(root, isNotNull);
  final bytes = File(
    '$root/bin/cache/artifacts/material_fonts/Roboto-Regular.ttf',
  ).readAsBytesSync();
  final loader = FontLoader('Lato_regular')
    ..addFont(Future.value(ByteData.sublistView(bytes)));
  await loader.load();
}

Future<void> _pumpScreen(
  WidgetTester tester, {
  required double width,
  required double textScale,
  double height = 900,
}) async {
  tester.view.physicalSize = Size(width, height);
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        categoriesProvider.overrideWith(
          (ref) => Stream.value(getDefaultCategories()),
        ),
      ],
      child: MaterialApp(
        theme: AppTheme.lightTheme,
        home: Scaffold(
          body: CustomerCategoriesScreen(onCategoryTap: (_, __) {}),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

/// The whole label is painted: nothing ellipsized, no word split in two, and
/// the text stays inside the tile's frame and the visible strip.
void _expectLabelFullyVisible(WidgetTester tester, Finder tile) {
  final label = tester.widget<CategorySubtitleTile>(tile).label;
  final text = find.descendant(of: tile, matching: find.text(label));
  final paragraph = tester.renderObject<RenderParagraph>(
    find.descendant(of: text, matching: find.byType(RichText)),
  );
  final textRect = tester.getRect(text);
  final frame = tester.getRect(tile).deflate(2); // selected border width
  final strip = tester.getRect(
    find.ancestor(of: tile, matching: find.byType(Scrollable)).first,
  );

  expect(paragraph.didExceedMaxLines, isFalse, reason: '"$label" ellipsized');
  expect(
    paragraph.getMinIntrinsicWidth(double.infinity),
    lessThanOrEqualTo(paragraph.size.width + 0.01),
    reason: '"$label" splits a word',
  );
  expect(
    textRect.bottom,
    lessThanOrEqualTo(frame.bottom),
    reason: '"$label" runs under its frame',
  );
  expect(
    textRect.bottom,
    lessThanOrEqualTo(strip.bottom),
    reason: '"$label" is cut by the strip',
  );
}

void main() {
  setUpAll(_loadThemeFont);

  for (final width in [360.0, 800.0]) {
    for (final textScale in [1.0, 1.3, 2.0]) {
      final at = '${width.toInt()}dp, text scale $textScale';

      testWidgets('searching "priz" shows the selected label whole ($at)', (
        tester,
      ) async {
        await _pumpScreen(tester, width: width, textScale: textScale);
        await tester.enterText(find.byType(TextField), 'priz');
        await tester.pumpAndSettle();

        final selected = find.byWidgetPredicate(
          (w) => w is CategorySubtitleTile && w.label == 'Priz / Anahtar',
        );
        await tester.scrollUntilVisible(
          selected,
          80,
          scrollable: find
              .descendant(
                of: find.byType(CustomerCategoriesScreen),
                matching: find.byWidgetPredicate(
                  (w) =>
                      w is Scrollable && w.axisDirection == AxisDirection.right,
                ),
              )
              .last,
        );
        await tester.pumpAndSettle();

        expect(
          tester.widget<CategorySubtitleTile>(selected).highlighted,
          isTrue,
        );
        _expectLabelFullyVisible(tester, selected);
      });

      testWidgets('every category shows its labels whole ($at)', (
        tester,
      ) async {
        // Tall enough to keep every category mounted while all are open.
        await _pumpScreen(
          tester,
          width: width,
          textScale: textScale,
          height: 14000,
        );
        for (final category in getDefaultCategories()) {
          await tester.tap(find.text('${category['name']}'));
        }
        await tester.pumpAndSettle();

        final tiles = find.byType(CategorySubtitleTile);
        expect(tiles, findsAtLeastNWidgets(getDefaultCategories().length));
        for (var i = 0; i < tiles.evaluate().length; i++) {
          _expectLabelFullyVisible(tester, tiles.at(i));
        }
      });
    }
  }
}
