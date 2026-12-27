import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/features/products/product_marketplace_service.dart';
import 'package:cleanza/features/products/screens/product_cart_screen.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _Service implements ProductMarketplaceService {
  bool separate = true;

  @override
  Future<Map<String, dynamic>> quote({
    required String sellerId,
    required List<Map<String, dynamic>> items,
    required String district,
  }) async =>
      {
        'itemCount': 1,
        'customerTotal': 1534,
        'multiItemDiscount': 0,
        'seller': {'title': 'Örnek Ltd.', 'address': 'Örnek Sokak 1'},
        'installation': separate
            ? {
                'productTotal': 1180,
                'installTotal': 354,
                'consentVersion': '2026-12-27',
                'consent': 'Montaj onay metni',
                'defect': 'Ayıp metni',
                'pickup': 'Kendiniz teslim alırsınız.',
              }
            : null,
      };

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _open(WidgetTester tester, _Service service) async {
  tester.view.physicalSize = const Size(900, 3000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final cart = ProductCart.instance
    ..clear(notify: false)
    ..add(ProductListing(
      id: 'l1',
      providerId: 's1',
      providerName: 'Örnek Usta',
      title: 'Avize',
      description: '',
      productType: 'avize',
      subType: 'modern',
      dimensions: '',
      images: const [],
      inStock: true,
      status: 'active',
      customerBasePrice: 1180,
      salesCount: 0,
      ratingSum: 0,
      ratingCount: 0,
      isTestData: false,
    ))
    ..setDistrict('Bornova');
  await tester.pumpWidget(ProviderScope(
    overrides: [
      currentUserModelProvider.overrideWith((ref) => Stream.value(UserModel.fromMap({'uid': 'c'}))),
      productMarketplaceServiceProvider.overrideWithValue(service),
    ],
    child: const MaterialApp(home: Scaffold(body: ProductCartScreen(embedded: true))),
  ));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 400));
  await tester.pumpAndSettle();
}

void main() {
  // One test: the cart is a singleton that its provider disposes at the end.
  testWidgets('installation is offered apart, or the one price stays as it was', (tester) async {
    final service = _Service();
    await _open(tester, service);
    expect(find.text('Montaj hizmeti'), findsOneWidget);
    expect(find.byIcon(Icons.radio_button_checked), findsNothing);
    expect(find.byKey(const Key('product_cart_install_consent')), findsNothing);

    await tester.tap(find.byKey(const Key('product_cart_install_separate')));
    await tester.pump();
    final consent = tester.widget<CheckboxListTile>(find.byKey(const Key('product_cart_install_consent')));
    expect(consent.value, isFalse);
    expect(find.text(formatTry(1534)), findsOneWidget);

    await tester.tap(find.byKey(const Key('product_cart_install_none')));
    await tester.pump();
    expect(find.byKey(const Key('product_cart_install_consent')), findsNothing);
    expect(find.text(formatTry(1180)), findsOneWidget);
    expect(find.text('Fatura adresi'), findsOneWidget);

    service.separate = false;
    ProductCart.instance.setDistrict('Buca');
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(find.text('Montaj hizmeti'), findsNothing);
    expect(find.text('1 ürün · montaj dahil'), findsOneWidget);
  });

  test('an order says how its installation was sold; older orders are included', () {
    ProductOrderView order(Map<String, dynamic> productOrder) => ProductOrderView(
          jobId: 'j',
          title: 'Avize',
          customerId: 'c',
          sellerId: 's',
          district: 'Konak',
          stage: ProductOrderStage.installed,
          status: 'open',
          items: const [],
          providerAmount: 1,
          isTestData: false,
          isPaid: true,
          raw: {'productOrder': productOrder},
        );
    expect(order(const {}).installationMode, 'included');
    expect(order(const {'installation': {'mode': 'separate'}}).installationMode, 'separate');
    expect(order(const {'installation': {'mode': 'none'}}).isPickup, isTrue);
  });
}
