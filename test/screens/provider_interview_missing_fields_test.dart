import 'dart:async';

import 'package:cleanza/core/auth/app_mode.dart';
import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/routing/post_login_route_resolver.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/provider_interview_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

const _categoryError = 'Ana Uzmanlık seçimi zorunludur.';
const _districtError = 'En az 1 hizmet ilçesi seçmelisin.';
const _neighborhoodError = 'En az 1 mahalle veya hizmet bölgesi girmelisin.';
const _ackError = 'Devam etmek için onay kutusunu işaretlemelisin.';

UserModel _user({
  String? category,
  String? city = 'İzmir',
  List<String>? districts,
  List<String>? neighborhoods,
}) => UserModel(
  uid: 'usta1',
  email: 'usta@example.com',
  userType: 'provider',
  createdAt: DateTime(2026, 12, 10),
  primaryCategory: category,
  serviceCity: city,
  serviceDistricts: districts,
  serviceNeighborhoods: neighborhoods,
);

Future<void> _pump(
  WidgetTester tester,
  UserModel user, {
  Stream<List<Map<String, dynamic>>>? serviceTypes,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        serviceTypesProvider.overrideWith(
          (ref) => serviceTypes ?? Stream.value(const []),
        ),
        currentUserModelProvider.overrideWith((ref) => Stream.value(null)),
        currentUserProvider.overrideWith((ref) => Stream.value(null)),
      ],
      child: ScreenUtilInit(
        designSize: const Size(390, 844),
        child: MaterialApp(
          home: ProviderInterviewScreen(user: user, checkStaffRedirect: false),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> _tap(WidgetTester tester, String label) async {
  await tester.tap(find.text(label));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('an empty step does not advance and names what is missing', (
    tester,
  ) async {
    await _pump(tester, _user(city: null));
    expect(find.text(_categoryError), findsNothing);

    await _tap(tester, 'Devam Et');

    expect(find.text('Adım 1/2'), findsOneWidget);
    expect(find.text('1. adımda eksik: Ana uzmanlık, İl, İlçe, Mahalle'), findsOne);
    // Under the field itself (the first one is also in the snackbar).
    expect(find.text(_categoryError), findsWidgets);
    expect(find.text(_districtError), findsOneWidget);
    expect(find.text(_neighborhoodError), findsOneWidget);
  });

  testWidgets('only the missing field is marked, and filling it clears it', (
    tester,
  ) async {
    await _pump(
      tester,
      _user(category: 'Elektrik', districts: const ['Konak']),
    );
    await _tap(tester, 'Devam Et');

    expect(find.text('1. adımda eksik: Mahalle'), findsOneWidget);
    expect(find.text(_districtError), findsNothing);

    await tester.enterText(find.byType(TextField).last, 'Alsancak');
    await tester.pumpAndSettle();
    expect(find.textContaining('adımda eksik'), findsNothing);

    await _tap(tester, 'Devam Et');
    expect(find.text('Adım 2/2'), findsOneWidget);
  });

  testWidgets('no province is preselected, and İstanbul and Ankara work', (
    tester,
  ) async {
    await _pump(tester, _user(category: 'Elektrik', city: null));
    expect(find.text('Konak'), findsNothing);

    Future<void> pick(String from, String to) async {
      final field = find.ancestor(
        of: find.text(from),
        matching: find.byType(DropdownButtonFormField<String>),
      );
      await tester.ensureVisible(field.last);
      await tester.pumpAndSettle();
      await tester.tap(field.last);
      await tester.pumpAndSettle();
      await tester.tap(find.text(to).last);
      await tester.pumpAndSettle();
    }

    await pick('Hizmet ili *', 'İstanbul');
    expect(find.text('Başakşehir'), findsOneWidget);
    expect(find.text('Konak'), findsNothing);
    await tester.ensureVisible(find.text('Kadıköy'));
    await _tap(tester, 'Kadıköy');
    expect(find.text('1/5 ilçe seçildi'), findsOneWidget);

    // A district of the old province does not stay selected.
    await pick('İstanbul', 'Ankara');
    expect(find.text('0/5 ilçe seçildi'), findsOneWidget);
    await tester.ensureVisible(find.text('Çankaya'));
    await _tap(tester, 'Çankaya');
    await tester.enterText(find.byType(TextField).last, 'Kızılay');
    await tester.pumpAndSettle();

    await _tap(tester, 'Devam Et');
    expect(find.text('Adım 2/2'), findsOneWidget);
    expect(find.text('Ankara'), findsOneWidget);
  });

  testWidgets('an usta from the far end of the province list can finish step 1', (
    tester,
  ) async {
    await _pump(tester, _user(category: 'Elektrik', city: null));
    final field = find.ancestor(
      of: find.text('Hizmet ili *'),
      matching: find.byType(DropdownButtonFormField<String>),
    );
    await tester.ensureVisible(field.last);
    await tester.pumpAndSettle();
    await tester.tap(field.last);
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Zonguldak'),
      300,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.tap(find.text('Zonguldak').last);
    await tester.pumpAndSettle();
    expect(find.textContaining('fiyatını yazan onaylı usta olunca'), findsOneWidget);
    await tester.ensureVisible(find.text('Merkez'));
    await _tap(tester, 'Merkez');
    expect(find.text('1/5 ilçe seçildi'), findsOneWidget);
    await tester.enterText(find.byType(TextField).last, 'Çarşı');
    await tester.pumpAndSettle();
    await _tap(tester, 'Devam Et');
    expect(find.text('Adım 2/2'), findsOneWidget);
  });

  testWidgets('submit marks the unchecked confirmation', (tester) async {
    await _pump(
      tester,
      _user(
        category: 'Elektrik',
        districts: const ['Konak'],
        neighborhoods: const ['Alsancak'],
      ),
    );
    await _tap(tester, 'Devam Et');
    await _tap(tester, 'Başvuruyu Ön İncelemeye Gönder');

    expect(find.text('2. adımda eksik: Onay kutusu'), findsOneWidget);
    expect(find.text(_ackError), findsWidgets);
  });

  testWidgets('submit goes back to the first step that is missing something', (
    tester,
  ) async {
    final types = StreamController<List<Map<String, dynamic>>>();
    addTearDown(types.close);
    types.add(const []);
    await _pump(
      tester,
      _user(
        category: 'Elektrik',
        districts: const ['Konak'],
        neighborhoods: const ['Alsancak'],
      ),
      serviceTypes: types.stream,
    );
    await _tap(tester, 'Devam Et');
    expect(find.text('Adım 2/2'), findsOneWidget);
    // The category list loads late and no longer offers the saved one.
    types.add(const [
      {'name': 'Temizlik'},
    ]);
    await tester.pumpAndSettle();

    await _tap(tester, 'Başvuruyu Ön İncelemeye Gönder');

    expect(find.text('Adım 1/2'), findsOneWidget);
    expect(find.text(_categoryError), findsWidgets);
    expect(find.text('1. adımda eksik: Ana uzmanlık'), findsOneWidget);
  });

  test('the usta home does not open past an unfinished application', () {
    final decision = PostLoginRouteResolver.applyRequestedRoute(
      PostLoginRouteDecision(
        route: AppRoutes.providerInterviewRoute,
        reason: 'provider interview incomplete',
        userModel: _user(),
        selectedMode: AppUserMode.provider,
      ),
      requestedRoute: AppRoutes.providerHomeRoute,
    );
    expect(decision.route, AppRoutes.providerInterviewRoute);
  });
}
