import 'dart:convert';
import 'dart:typed_data';

import 'package:cleanza/core/users/contact_text.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_models.dart';
import 'package:cleanza/features/fixed_prices/fixed_price_service.dart';
import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/features/products/product_marketplace_service.dart';
import 'package:cleanza/features/provider_profile/add_portfolio_item_screen.dart';
import 'package:cleanza/features/provider_profile/portfolio_photos.dart';
import 'package:cleanza/features/provider_profile/portfolio_service.dart';
import 'package:cleanza/models/review_model.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/pro_profile_screen.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _Prices implements FixedPriceService {
  _Prices({this.open = true});
  final bool open;

  @override
  Future<PublicProviderPrices> publicPrices(String providerId) async {
    if (!open) throw FirebaseFunctionsException(code: 'not-found', message: 'yok');
    return PublicProviderPrices.fromMap({
      'services': [
        {
          'name': 'Su Tesisatı',
          'jobs': [
            {'id': 'sifon', 'title': 'Sifon değişimi', 'includes': 'Değişim.', 'excludes': 'Sifon.'},
          ],
        },
      ],
      'city': 'İzmir',
      'totals': {
        'Bornova': {'sifon': 1003},
        'Buca': {'sifon': 708},
      },
    });
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Products implements ProductMarketplaceService {
  @override
  Stream<List<ProductListing>> watchActiveListings({required bool testAccount, String? providerId}) =>
      Stream.value(const []);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

final _png = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
);

class _Portfolio implements PortfolioService {
  final added = <(String, bool)>[];

  @override
  Future<Uint8List?> pickPhoto() async => _png;

  @override
  Future<void> add({
    required Uint8List photo,
    Uint8List? before,
    required String title,
    required String description,
  }) async =>
      added.add((title, before != null));

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

ReviewModel _review(int rating, String comment) => ReviewModel(
      id: comment,
      providerId: 'u',
      customerId: 'c',
      jobId: 'j',
      customerName: 'Ayşe Yılmaz',
      rating: rating,
      comment: comment,
      createdAt: DateTime(2026, 12, 20),
    );

Future<void> _pumpProfile(
  WidgetTester tester, {
  List<ReviewModel> reviews = const [],
  List<Map<String, dynamic>> portfolio = const [],
  bool pricesOpen = true,
  double width = 390,
}) async {
  tester.view.physicalSize = Size(width, 900);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        userByIdProvider('u').overrideWith(
          (ref) async => UserModel.fromMap({
            'uid': 'u',
            'displayName': 'Mehmet Kaya',
            'phoneNumber': '05321234567',
            'serviceCity': 'İzmir',
            'serviceCategories': ['su_tesisati'],
            'bio': 'Beni 0532 123 45 67 numarasından arayın.',
            'rating': 5,
          }),
        ),
        currentUserModelProvider.overrideWith(
          (ref) => Stream.value(UserModel.fromMap({'uid': 'c', 'city': 'İzmir', 'district': 'Buca'})),
        ),
        providerReviewsProvider('u').overrideWith((ref) => Stream.value(reviews)),
        providerPortfolioProvider('u').overrideWith((ref) => Stream.value(portfolio)),
        fixedPriceServiceProvider.overrideWithValue(_Prices(open: pricesOpen)),
        productMarketplaceServiceProvider.overrideWithValue(_Products()),
      ],
      child: const MaterialApp(home: ProProfileScreen(providerId: 'u')),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  test('contact details are found, ordinary numbers are not', () {
    for (final text in [
      '0532 123 45 67',
      '+90 (532) 123-45-67',
      '05321234567',
      'usta@ornek.com',
      'www.ornek.com',
      'wa.me/905321234567',
    ]) {
      expect(ContactText.isIn(text), isTrue, reason: text);
    }
    for (final text in ['3+1 ev, 120 m²', '2026 yılında 15 daire', '1.500 TL', 'Bornova. Temiz iş.']) {
      expect(ContactText.isIn(text), isFalse, reason: text);
    }
    expect(ContactText.hide('Ara: 0532 123 45 67.'), 'Ara: •••.');
  });

  testWidgets('all four tabs are in sight on a narrow phone', (tester) async {
    await _pumpProfile(tester, width: 320);
    for (final tab in ProProfileTab.values) {
      final box = tester.getRect(find.text(tab.label));
      expect(box.left >= 0 && box.right <= 320, isTrue, reason: tab.label);
    }
    expect(tester.takeException(), isNull);
  });

  testWidgets('the header hides surname and phone and averages the reviews', (tester) async {
    await _pumpProfile(tester, reviews: [_review(5, 'a'), _review(4, 'b')]);
    expect(find.text('Mehmet K.'), findsOneWidget);
    expect(find.text('4,5 puan · 2 yorum'), findsOneWidget);
    expect(find.textContaining('0532'), findsNothing);
    await tester.tap(find.text('Yorumlar'));
    await tester.pumpAndSettle();
    expect(find.text('Ayşe Y.'), findsNWidgets(2));
    expect(find.textContaining('Yılmaz'), findsNothing);
  });

  testWidgets('a stored rating without reviews is not shown', (tester) async {
    await _pumpProfile(tester);
    expect(find.textContaining('Yeni usta'), findsOneWidget);
    expect(find.textContaining('5,0'), findsNothing);
  });

  testWidgets('single photos and pairs go to their own tabs', (tester) async {
    await _pumpProfile(tester, portfolio: [
      {'id': '1', 'imageUrl': '', 'title': 'Batarya'},
      {'id': '2', 'imageUrl': '', 'beforeImageUrl': 'https://ornek.test/a.jpg', 'title': 'Banyo'},
    ]);
    expect(find.text('Batarya'), findsOneWidget);
    expect(find.text('Banyo'), findsNothing);
    await tester.tap(find.text('Öncesi / Sonrası'));
    await tester.pumpAndSettle();
    expect(find.text('Banyo'), findsOneWidget);
    expect(find.text('Öncesi'), findsOneWidget);
    expect(find.text('Sonrası'), findsOneWidget);
    await tester.tap(find.byType(PortfolioCard));
    await tester.pumpAndSettle();
    expect(find.byType(PortfolioViewer), findsOneWidget);
  });

  testWidgets('prices start in the customer district', (tester) async {
    await _pumpProfile(tester);
    await tester.tap(find.text('Fiyatlar'));
    await tester.pumpAndSettle();
    expect(find.textContaining('708'), findsOneWidget);
    await tester.tap(find.text('Buca'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Bornova').last);
    await tester.pumpAndSettle();
    expect(find.textContaining('1.003'), findsOneWidget);
  });

  testWidgets('closed prices point the customer to an offer', (tester) async {
    await _pumpProfile(tester, pricesOpen: false);
    await tester.tap(find.text('Fiyatlar'));
    await tester.pumpAndSettle();
    expect(find.textContaining('henüz sabit fiyat yayınlamadı'), findsOneWidget);
  });

  testWidgets('a pair needs both photos and no phone number', (tester) async {
    tester.view.physicalSize = const Size(390, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final service = _Portfolio();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          portfolioServiceProvider.overrideWithValue(service),
          currentUserModelProvider.overrideWith((ref) => Stream.value(null)),
        ],
        child: const MaterialApp(home: AddPortfolioItemScreen()),
      ),
    );
    Future<void> save() async {
      await tester.tap(find.text('Profilime ekle'));
      await tester.pumpAndSettle(const Duration(seconds: 5));
    }

    await tester.tap(find.text('Öncesi ve sonrası'));
    await tester.pump();
    await tester.tap(find.text('Öncesi'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'Banyo');
    await save();
    expect(service.added, isEmpty);
    await tester.tap(find.text('Sonrası'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).last, 'Ara 0532 123 45 67');
    await save();
    expect(service.added, isEmpty);
    await tester.enterText(find.byType(TextField).last, 'Batarya ve dolap');
    await save();
    expect(service.added, [('Banyo', true)]);
  });
}
