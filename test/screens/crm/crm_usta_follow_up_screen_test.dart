import 'package:cleanza/features/usta_follow_up/usta_follow_up.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_usta_follow_up_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, Object?> _row(String id, {bool due = true, Map<String, Object?> extra = const {}}) => {
      'providerId': id,
      'name': 'Usta $id',
      'phone': '+905321112233',
      'email': '',
      'city': 'Van',
      'step': 'documents',
      'missing': ['Kimlik Belgesi'],
      'rejected': false,
      'contactCount': 0,
      'lastContactAtMs': null,
      'lastResult': null,
      'due': due,
      'nextContactAtMs': DateTime(2027, 2, 3).millisecondsSinceEpoch,
      'unreachable': false,
      'sameNameApproved': false,
      'message': 'Merhaba',
      ...extra,
    };

class _FakeService implements UstaFollowUpService {
  final recorded = <String>[];

  @override
  Future<List<UstaFollowUp>> list() async => [
        _row('A', extra: {'rejected': true, 'sameNameApproved': true}),
        _row('B', extra: {'phone': '', 'email': 'b@ornek.com'}),
        _row('C', due: false, extra: {
          'contactCount': 3,
          'lastContactAtMs': DateTime(2027, 1, 30).millisecondsSinceEpoch,
          'lastResult': 'no_answer',
          'unreachable': true,
        }),
      ].where((r) => !recorded.any((done) => done.startsWith('${r['providerId']}:'))).map(UstaFollowUp.fromMap).toList();

  @override
  Future<void> record(String providerId, UstaFollowUpResult result) async =>
      recorded.add('$providerId:${result.wireName}');
}

void main() {
  Future<_FakeService> pump(WidgetTester tester) async {
    tester.view.physicalSize = const Size(400, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final service = _FakeService();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [ustaFollowUpServiceProvider.overrideWithValue(service)],
        child: const MaterialApp(
          home: CrmUstaFollowUpScreen(
            staff: StaffModel(
              uid: 's1',
              email: 's@ornek.com',
              role: 'agent',
              isActive: true,
              permissions: StaffPermissions(),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return service;
  }

  Finder inRow(String id, String text) =>
      find.descendant(of: find.byKey(ValueKey('usta-follow-up-$id')), matching: find.text(text));

  testWidgets('today shows only who is due, with the reason and warnings', (tester) async {
    await pump(tester);
    expect(find.text('Bugün (2)'), findsOneWidget);
    expect(inRow('A', 'Reddedilen ya da eksik belge: Kimlik Belgesi'), findsOneWidget);
    expect(inRow('A', 'Aynı adla onaylı bir hesap var. Önce kaydı kontrol edin.'), findsOneWidget);
    expect(inRow('B', "WhatsApp'ta yaz"), findsNothing);
    expect(inRow('B', 'Telefon yok, e-posta: b@ornek.com'), findsOneWidget);
    expect(find.text('Usta C • Van'), findsNothing);

    await tester.tap(find.text('Ulaşılamayan (1)'));
    await tester.pumpAndSettle();
    expect(inRow('C', '3 kez denendi, son: 30.01.2027 telefonu açmadı'), findsOneWidget);
    expect(inRow('C', 'Sıradaki gün: 03.02.2027'), findsOneWidget);
  });

  testWidgets('marking a result saves it and refreshes the list', (tester) async {
    final service = await pump(tester);
    await tester.tap(inRow('A', 'Yazdım'));
    await tester.pumpAndSettle();
    expect(service.recorded, ['A:written']);
    expect(find.text('Bugün (1)'), findsOneWidget);
  });

  testWidgets('"Yazmayın dedi" asks first', (tester) async {
    final service = await pump(tester);
    await tester.tap(inRow('A', 'Yazmayın dedi'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Vazgeç'));
    await tester.pumpAndSettle();
    expect(service.recorded, isEmpty);
    await tester.tap(inRow('A', 'Yazmayın dedi'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Evet, yazılmasın'));
    await tester.pumpAndSettle();
    expect(service.recorded, ['A:stop']);
  });
}
