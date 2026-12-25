import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/screens/crm/crm_products_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

ProductListing _listing({required bool featured}) => ProductListing(
  id: 'ilan1',
  providerId: 'usta1',
  providerName: 'Deneme Usta',
  title: 'Kristal avize',
  description: '',
  productType: 'avize',
  subType: '',
  dimensions: '',
  images: const [],
  inStock: true,
  status: 'active',
  customerBasePrice: 1000,
  salesCount: 0,
  ratingSum: 0,
  ratingCount: 0,
  isTestData: false,
  featured: featured,
);

void main() {
  Future<List<(String, bool)>> pump(WidgetTester tester, {required bool featured}) async {
    final calls = <(String, bool)>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ShowcaseFeatureAction(
            listing: _listing(featured: featured),
            onChange: (id, value) async => calls.add((id, value)),
          ),
        ),
      ),
    );
    return calls;
  }

  testWidgets('a live product can be put at the front of the shop window', (tester) async {
    final calls = await pump(tester, featured: false);
    expect(find.textContaining('en başta görünür'), findsOneWidget);
    await tester.tap(find.byKey(const Key('showcase_feature')));
    await tester.pump();
    expect(calls, [('ilan1', true)]);
  });

  testWidgets('a featured product can be taken back', (tester) async {
    final calls = await pump(tester, featured: true);
    expect(find.byKey(const Key('showcase_feature')), findsNothing);
    await tester.tap(find.byKey(const Key('showcase_unfeature')));
    await tester.pump();
    expect(calls, [('ilan1', false)]);
  });

  test('the listing model reads the featured flag only when it is true', () {
    expect(_listing(featured: true).featured, isTrue);
    expect(_listing(featured: false).featured, isFalse);
  });
}
