import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/crm/crm_inbox.dart';
import 'package:cleanza/screens/crm/crm_providers_section.dart';
import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// 30 Dec 2026: staff got "Yeni bir usta kaydoldu" but found the usta in no
/// list, because e-mail and Google sign-ups carry no providerStatus yet.
UserModel _user(Map<String, dynamic> extra) => UserModel.fromMap({
  'uid': 'u1',
  'email': 'usta@ornek.com',
  'displayName': 'Deneme Usta',
  'phoneNumber': '+905550000000',
  'userType': 'provider',
  'roles': ['provider'],
  'createdAt': DateTime(2026, 12, 30, 13, 54),
  ...extra,
});

Future<void> _pump(
  WidgetTester tester, {
  required List<UserModel> unfinished,
  List<Map<String, dynamic>> leads = const [],
}) async {
  tester.view.physicalSize = const Size(1200, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        unfinishedProviderSignupsProvider.overrideWith(
          (ref) => Stream.value(unfinished),
        ),
        providerQuickLeadsProvider.overrideWith((ref) => Stream.value(leads)),
        pendingProviderApplicationsProvider.overrideWith(
          (ref) => Stream.value(const <UserModel>[]),
        ),
        adminLiveProvidersProvider.overrideWith(
          (ref) => const <UserModel>[],
        ),
      ],
      child: const MaterialApp(
        home: Scaffold(
          body: CrmProvidersSection(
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
    ),
  );
  await tester.pump();
  await tester.pump();
}

void main() {
  test('unfinished = usta account with no providerStatus yet', () {
    expect(_user({}).isUnfinishedProviderSignup, isTrue);
    expect(_user({'providerStatus': ' '}).isUnfinishedProviderSignup, isTrue);
    for (final status in [
      'pending_review',
      'approved',
      'rejected',
      'suspended',
      'closed',
    ]) {
      expect(
        _user({'providerStatus': status}).isUnfinishedProviderSignup,
        isFalse,
        reason: status,
      );
    }
    for (final other in [
      {'userType': 'customer', 'roles': ['customer']},
      {'isProviderApproved': true},
      {'isTestAccount': true},
      {'isTestData': true},
    ]) {
      expect(
        _user(other).isUnfinishedProviderSignup,
        isFalse,
        reason: '$other',
      );
    }
  });

  test('Gelen Kutusu row says what is missing and opens Ustalar', () {
    final item = crmInboxUnfinishedProviders([_user({})]).single;
    expect(item.title, 'Deneme Usta');
    expect(item.kind.label, 'Kaydını bitirmedi');
    expect(item.kind.group, CrmInboxGroup.provider);
    expect(item.kind.section, CrmSection.providers);
    expect(item.createdAt, DateTime(2026, 12, 30, 13, 54));
  });

  testWidgets('Ustalar shows them first, and nothing when there are none', (
    tester,
  ) async {
    await _pump(tester, unfinished: [_user({})]);
    expect(find.text('Kaydını bitirmeyen ustalar (1)'), findsOneWidget);
    expect(find.text('Kaydını bitirmedi'), findsOneWidget);
    expect(
      tester.getTopLeft(find.text('Deneme Usta')).dy,
      lessThan(tester.getTopLeft(find.text('Hızlı Başvurular (Reklam)')).dy),
    );

    await tester.pumpWidget(const SizedBox());
    await _pump(tester, unfinished: const []);
    expect(find.textContaining('Kaydını bitirmeyen'), findsNothing);
  });

  testWidgets('the text of a quick lead is not a hidden "Arandı" button', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    await _pump(
      tester,
      unfinished: const [],
      leads: [
        {'id': 'a', 'status': 'new', 'fullName': 'Reklam Kişi', 'phone': '1'},
      ],
    );
    final row = tester.getSemantics(find.text('Reklam Kişi'));
    expect(row.getSemanticsData().hasAction(SemanticsAction.tap), isFalse);
    final chip = tester.getSemantics(find.text('Beklemede'));
    expect(chip.getSemanticsData().hasAction(SemanticsAction.tap), isTrue);
    handle.dispose();
  });

  testWidgets('people beyond the first 20 are announced and can be opened', (tester) async {
    await _pump(tester, unfinished: [
      for (var i = 0; i < 23; i++) _user({'uid': 'u$i', 'displayName': 'Usta $i'}),
    ]);
    Finder row(int i) => find.byKey(ValueKey('unfinished_provider_u$i'), skipOffstage: false);
    expect(row(19), findsOneWidget);
    expect(row(22), findsNothing);
    final more = find.text('Kalan 3 kaydı göster', skipOffstage: false);
    await tester.ensureVisible(more);
    await tester.pump();
    await tester.tap(more);
    await tester.pump();
    expect(row(22), findsOneWidget);
  });
}
