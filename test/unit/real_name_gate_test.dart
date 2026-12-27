import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/auth/real_name_gate.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

UserModel _user(String uid, String? name, {bool usta = false}) => UserModel(
  uid: uid,
  email: '$uid@gmail.com',
  displayName: name,
  userType: usta ? 'provider' : 'customer',
  isProvider: usta,
  createdAt: DateTime(2026),
);

Future<void> _pump(
  WidgetTester tester,
  UserModel user, {
  Future<void> Function(String, String)? save,
}) => tester.pumpWidget(
  ProviderScope(
    child: MaterialApp(
      home: RealNameGate(
        user: user,
        save: save ?? (_, _) async {},
        child: const Text('ana sayfa'),
      ),
    ),
  ),
);

void main() {
  testWidgets('a real name goes straight in', (tester) async {
    await _pump(tester, _user('a', 'Tolga Dindar', usta: true));
    expect(find.text('ana sayfa'), findsOneWidget);
  });

  testWidgets('a customer without a name is not asked here', (tester) async {
    await _pump(tester, _user('b', null));
    expect(find.text('ana sayfa'), findsOneWidget);
  });

  testWidgets('a customer may answer later', (tester) async {
    await _pump(tester, _user('c', 'tolga35'));
    await tester.tap(find.text('Sonra yazarım'));
    await tester.pump();
    expect(find.text('ana sayfa'), findsOneWidget);
  });

  testWidgets('an usta gives a real name before going on', (tester) async {
    String? saved;
    await _pump(
      tester,
      _user('d', 'P P', usta: true),
      save: (first, last) async => saved = '$first $last',
    );
    expect(find.text('Sonra yazarım'), findsNothing);
    await tester.enterText(find.byType(TextField).first, 'asdf');
    await tester.enterText(find.byType(TextField).last, 'qwer');
    await tester.tap(find.text('Kaydet'));
    await tester.pump();
    expect(saved, isNull);
    expect(find.text('Lütfen gerçek adınızı girin.'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'Ayşe');
    await tester.enterText(find.byType(TextField).last, 'Kaya');
    await tester.tap(find.text('Kaydet'));
    await tester.pumpAndSettle();
    expect(saved, 'Ayşe Kaya');
    expect(find.text('ana sayfa'), findsOneWidget);
  });

  testWidgets('a failing save does not keep an usta out', (tester) async {
    await _pump(
      tester,
      _user('e', 'P P', usta: true),
      save: (_, _) async => throw StateError('offline'),
    );
    await tester.enterText(find.byType(TextField).first, 'Ayşe');
    await tester.enterText(find.byType(TextField).last, 'Kaya');
    await tester.tap(find.text('Kaydet'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sonra yazarım'));
    await tester.pump();
    expect(find.text('ana sayfa'), findsOneWidget);
  });
}
