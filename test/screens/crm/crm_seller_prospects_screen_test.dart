import 'dart:io';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:cleanza/screens/crm/crm_seller_prospects_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// CRM "Satıcı Adayları" (owner, 2026-12-12): the sales caller's work list.
StaffModel _staff(String role, {Map<String, bool> scopes = const {}}) =>
    StaffModel.fromMap('staff-1', {
      'email': 'agent@test.cleanza.com.tr',
      'roleTemplate': role,
      'employmentStatus': 'active',
      'isActive': true,
      'canAccessCrm': true,
      'permissions': {
        for (final scope in StaffPermissionCatalog.scopes) scope: false,
        ...scopes,
      },
    });

final _caller = _staff(
  'seller_outreach_agent',
  scopes: {'crm.access': true, 'seller_prospects.work': true},
);

Map<String, dynamic> _row(String id, String bucket, {Map<String, dynamic> extra = const {}}) => {
  'id': id,
  'bucket': bucket,
  'name': 'Firma $id',
  'category': 'mobilya',
  'categoryLabel': 'Mobilya',
  'district': 'Bornova',
  'usedGoods': false,
  'phone': '+905321234567',
  'mobile': true,
  'web': '',
  'source': '',
  'note': '',
  'state': 'new',
  'contactName': '',
  'callbackWhen': '',
  'recallAtMs': 0,
  'aiCalls': 0,
  'humanCalls': 0,
  'lastHumanOutcome': '',
  'lastHumanNote': '',
  'lastTouchMs': 0,
  ...extra,
};

Map<String, dynamic> _queue() => {
  'ok': true,
  'rows': [
    _row(
      'hot1',
      'hot',
      extra: {
        'state': 'callback',
        'usedGoods': true,
        'contactName': 'Ahmet Bey',
        'callbackWhen': 'öğleden sonra',
        'aiCalls': 1,
        'note': 'spotçu',
      },
    ),
    _row(
      'rec1',
      'recall',
      extra: {
        'state': 'recall',
        'mobile': false,
        'phone': '+902321234567',
        // 2026-12-14 11:00 UTC = 14:00 in Türkiye.
        'recallAtMs': DateTime.utc(2026, 12, 14, 11).millisecondsSinceEpoch,
        'lastHumanOutcome': 'recall',
        'lastHumanNote': 'patron yok',
        'humanCalls': 1,
      },
    ),
    _row('cold1', 'cold', extra: {'province': 'İstanbul', 'district': 'Kadıköy'}),
  ],
  'totals': {'hot': 1, 'recall': 1, 'warm': 0, 'cold': 57},
  'upcomingRecalls': 3,
  'humanCallsToday': 12,
  'funnel': {'found': 80, 'aiCalled': 40, 'hot': 9, 'linkSent': 4, 'applied': 2, 'closed': 11},
};

void main() {
  test('only the seller_prospects.work scope (or a super_admin) opens the section', () {
    expect(CrmPermissionGuard.canWorkSellerProspects(_caller), isTrue);
    expect(CrmPermissionGuard.sectionAllowed(_caller, CrmSection.sellerProspects.name), isTrue);
    // The role sees the two seller pages and nothing else in the CRM.
    const sellerPages = {CrmSection.sellerProspects, CrmSection.sellerApplications};
    expect(CrmPermissionGuard.sectionAllowed(_caller, CrmSection.sellerApplications.name), isTrue);
    for (final section in CrmSection.values.where((s) => !sellerPages.contains(s))) {
      expect(CrmPermissionGuard.sectionAllowed(_caller, section.name), isFalse, reason: section.name);
    }
    final support = _staff('customer_support_agent', scopes: {'crm.access': true, 'cases.read': true});
    expect(CrmPermissionGuard.canWorkSellerProspects(support), isFalse);
    expect(CrmPermissionGuard.sectionAllowed(support, 'sellerProspects'), isFalse);
    // A super_admin whose stored permission map predates the scope still gets in, as on the server.
    expect(CrmPermissionGuard.canWorkSellerProspects(_staff('super_admin')), isTrue);
    expect(CrmPermissionGuard.canWorkSellerProspects(_staff('admin')), isFalse);
  });

  test('the client catalog mirrors the server scope and role', () {
    expect(StaffPermissionCatalog.scopes, contains('seller_prospects.work'));
    expect(StaffPermissionCatalog.permissionLabels['seller_prospects.work'], 'Satıcı adaylarını arama');
    expect(StaffPermissionCatalog.roleTemplates, contains('seller_outreach_agent'));
    expect(StaffPermissionCatalog.roleLabels['seller_outreach_agent'], 'Satıcı arama temsilcisi');
    final server = File('functions/src/admin/staff_permissions.ts').readAsStringSync();
    expect(server, contains("'seller_prospects.work',"));
    expect(server, contains("seller_outreach_agent: ['crm.access', 'seller_prospects.work'],"));
    // Firestore rules keep their own role allowlist for staff reads.
    expect(File('firestore.rules').readAsStringSync(), contains("'seller_outreach_agent'"));
    expect(CrmSection.sellerProspects.title, 'Satıcı Adayları');
    expect(CrmSection.sellerProspects.icon, Icons.storefront_outlined);
  });

  test('times are Türkiye time whatever the device clock; phones read as dialled', () {
    final ms = sellerEpochFromTurkeyClock(2026, 12, 14, 14, 0);
    expect(ms, DateTime.utc(2026, 12, 14, 11).millisecondsSinceEpoch);
    expect(sellerTurkeyTimeLabel(ms), '14.12.2026 14:00');
    // Past midnight in Türkiye while it is still the day before in UTC.
    expect(sellerTurkeyTimeLabel(DateTime.utc(2026, 12, 14, 22, 30).millisecondsSinceEpoch), '15.12.2026 01:30');
    expect(sellerPhoneLabel('+905321234567'), '0532 123 45 67');
    expect(sellerPhoneLabel('+902321234567'), '0232 123 45 67');
    expect(sellerPhoneLabel('yok'), 'yok');
    expect(sellerSmsResultMessage('sent'), contains('SMS ile gönderildi'));
    expect(sellerSmsResultMessage('landline'), contains('Sabit hat'));
    expect(sellerSmsResultMessage('outside_hours'), contains('SMS saatleri dışında'));
    expect(sellerSmsResultMessage('already_sent'), contains('daha önce'));
    expect(SellerOutcome.values.map((o) => o.code), [
      'no_answer',
      'recall',
      'interested_link',
      'declined',
      'do_not_call',
      'not_suitable',
    ]);
    expect(SellerOutcome.declined.reasons.keys, ['kategori_yok', 'komisyon', 'ilgisiz', 'guven', 'diger']);
    expect(SellerOutcome.notSuitable.reasons.keys, ['servis', 'yanlis_numara', 'sahis', 'kapanmis', 'diger']);
  });

  Future<void> pump(
    WidgetTester tester, {
    StaffModel? staff,
    required SellerQueueLoader load,
    SellerOutcomeRecorder? record,
    Future<void> Function(String)? dial,
    Size size = const Size(1100, 1600),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CrmSellerProspectsScreen(
            staff: staff ?? _caller,
            loadQueue: load,
            recordOutcome: record,
            dial: dial,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('shows the day count, the funnel, the four lists and the hot firm first', (tester) async {
    final dialled = <String>[];
    await pump(tester, load: () async => _queue(), dial: (p) async => dialled.add(p));

    expect(find.text('Bugün yapılan arama: 12'), findsOneWidget);
    expect(find.textContaining('Günlük hedef 20–30 arama'), findsOneWidget);
    for (final (i, value) in ['80', '40', '9', '4', '2'].indexed) {
      expect(find.descendant(of: find.byKey(Key('seller_funnel_$i')), matching: find.text(value)), findsOneWidget);
    }
    for (final label in ['Bulunan', 'Elif aradı', 'Link', 'Başvurdu']) {
      expect(find.text(label), findsOneWidget);
    }
    expect(find.text('Sıcak (1)'), findsOneWidget);
    expect(find.text('Saatli (1)'), findsOneWidget);
    expect(find.text('Ilık (0)'), findsOneWidget);
    expect(find.text('Soğuk (57)'), findsOneWidget);

    // Hot list first: the firm, what Elif learned, and all six outcomes.
    expect(find.text('Firma hot1'), findsOneWidget);
    expect(find.text('Firma cold1'), findsNothing);
    expect(find.text('0532 123 45 67'), findsOneWidget);
    expect(find.text('2. el'), findsOneWidget);
    expect(find.text('Cep'), findsOneWidget);
    expect(find.text('Yetkili: Ahmet Bey · Uygun saat: öğleden sonra'), findsOneWidget);
    expect(find.text('Ofis notu: spotçu'), findsOneWidget);
    for (final o in SellerOutcome.values) {
      expect(find.byKey(Key('seller_outcome_hot1_${o.code}')), findsOneWidget);
    }
    await tester.tap(find.text('Ara'));
    expect(dialled, ['+905321234567']);

    await tester.tap(find.byKey(const Key('seller_bucket_recall')));
    await tester.pumpAndSettle();
    expect(find.text('Firma rec1'), findsOneWidget);
    expect(find.text('Sabit hat'), findsOneWidget);
    expect(find.text('Aranacak: 14.12.2026 14:00 (Türkiye saati)'), findsOneWidget);
    expect(find.text('Son arama: Tekrar ara · patron yok'), findsOneWidget);
    expect(find.textContaining('Saati henüz gelmemiş 3 firma'), findsOneWidget);

    await tester.tap(find.byKey(const Key('seller_bucket_warm')));
    await tester.pumpAndSettle();
    expect(find.text('Şu anda aranacak ılık firma yok.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('seller_bucket_cold')));
    await tester.pumpAndSettle();
    expect(find.textContaining('İlk 1 firma gösteriliyor (toplam 57)'), findsOneWidget);
  });

  testWidgets('a firm shows its province next to the district', (tester) async {
    await pump(tester, load: () async => _queue());
    expect(find.text('Bornova'), findsOneWidget);
    await tester.tap(find.text('Soğuk (57)'));
    await tester.pumpAndSettle();
    expect(find.text('Kadıköy, İstanbul'), findsOneWidget);
  });

  testWidgets('"link" records the outcome with the note and says what happened to the SMS', (tester) async {
    final calls = <Map<String, dynamic>>[];
    var loads = 0;
    await pump(
      tester,
      load: () async {
        loads += 1;
        return _queue();
      },
      record: ({required prospectId, required outcome, recallAtMs, reason, note, linkPhone}) async {
        calls.add({'id': prospectId, 'outcome': outcome, 'recallAtMs': recallAtMs, 'reason': reason, 'note': note});
        return {'ok': true, 'state': 'link_sent', 'sms': 'sent'};
      },
    );
    await tester.tap(find.byKey(const Key('seller_outcome_hot1_interested_link')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Onaylı başvuru SMS\'i bu numaraya bir kez gönderilir'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('seller_outcome_note')), ' çok ilgili ');
    await tester.tap(find.byKey(const Key('seller_outcome_save')));
    await tester.pumpAndSettle();

    expect(calls, [
      {'id': 'hot1', 'outcome': 'interested_link', 'recallAtMs': null, 'reason': null, 'note': 'çok ilgili'},
    ]);
    expect(find.text('Kaydedildi. Başvuru linki SMS ile gönderildi.'), findsOneWidget);
    expect(loads, 2);
  });

  testWidgets('"İstemiyor" needs a reason; "Tekrar ara" sends a future Türkiye time; cancel records nothing', (
    tester,
  ) async {
    final calls = <Map<String, dynamic>>[];
    await pump(
      tester,
      load: () async => _queue(),
      record: ({required prospectId, required outcome, recallAtMs, reason, note, linkPhone}) async {
        calls.add({'outcome': outcome, 'recallAtMs': recallAtMs, 'reason': reason});
        return {'ok': true, 'state': outcome, 'sms': 'not_requested'};
      },
    );

    await tester.tap(find.byKey(const Key('seller_outcome_hot1_declined')));
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(find.byKey(const Key('seller_outcome_save'))).onPressed, isNull);
    await tester.tap(find.byKey(const Key('seller_reason_komisyon')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('seller_outcome_save')));
    await tester.pumpAndSettle();
    expect(calls.single, {'outcome': 'declined', 'recallAtMs': null, 'reason': 'komisyon'});
    expect(find.text('Kaydedildi: İstemiyor.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('seller_outcome_hot1_recall')));
    await tester.pumpAndSettle();
    expect(find.textContaining('(Türkiye saati)'), findsWidgets);
    await tester.tap(find.byKey(const Key('seller_outcome_save')));
    await tester.pumpAndSettle();
    final recallAt = calls.last['recallAtMs'] as int;
    // Default: tomorrow 10:00 in Türkiye = 07:00 UTC.
    final at = DateTime.fromMillisecondsSinceEpoch(recallAt, isUtc: true);
    expect([at.hour, at.minute], [7, 0]);
    expect(recallAt, greaterThan(DateTime.now().millisecondsSinceEpoch));

    await tester.tap(find.byKey(const Key('seller_outcome_hot1_do_not_call')));
    await tester.pumpAndSettle();
    expect(find.textContaining('bir daha aranmaz'), findsOneWidget);
    await tester.tap(find.text('Vazgeç'));
    await tester.pumpAndSettle();
    expect(calls.length, 2);
  });

  testWidgets('a server refusal is shown and the list stays; no permission shows the lock', (tester) async {
    await pump(
      tester,
      load: () async => _queue(),
      record: ({required prospectId, required outcome, recallAtMs, reason, note, linkPhone}) async =>
          throw StateError('boom'),
    );
    await tester.tap(find.byKey(const Key('seller_outcome_hot1_no_answer')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('seller_outcome_save')));
    await tester.pumpAndSettle();
    expect(find.text('Kaydedilemedi.'), findsOneWidget);
    expect(find.text('Firma hot1'), findsOneWidget);

    var loaded = false;
    await pump(
      tester,
      staff: _staff('customer_support_agent', scopes: {'crm.access': true}),
      load: () async {
        loaded = true;
        return _queue();
      },
    );
    expect(find.text('Bu bölüm için yetkiniz yok.'), findsOneWidget);
    expect(loaded, isFalse);
  });

  testWidgets('fits a phone screen without overflow', (tester) async {
    await pump(tester, load: () async => _queue(), size: const Size(360, 780));
    expect(tester.takeException(), isNull);
    final scroll = find.descendant(
      of: find.byKey(const Key('crm_seller_prospects_list')),
      matching: find.byType(Scrollable),
    );
    await tester.scrollUntilVisible(find.text('Firma hot1'), 200, scrollable: scroll.first);
    await tester.scrollUntilVisible(
      find.byKey(const Key('seller_outcome_hot1_not_suitable')),
      200,
      scrollable: scroll.first,
    );
    await tester.ensureVisible(find.byKey(const Key('seller_outcome_hot1_not_suitable')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('seller_outcome_hot1_not_suitable')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('seller_reason_servis')), findsOneWidget);
  });

  test('a typed mobile becomes E.164; anything else is refused', () {
    expect(sellerMobileE164('0532 123 45 67'), '+905321234567');
    expect(sellerMobileE164('+90 532 123 45 67'), '+905321234567');
    expect(sellerMobileE164('532 123 45 67'), '+905321234567');
    expect(sellerMobileE164('0090 532 123 45 67'), '+905321234567');
    expect(sellerMobileE164('0232 123 45 67'), isNull);
    expect(sellerMobileE164('0532 123'), isNull);
    expect(sellerMobileE164('+32 470 12 34 56'), isNull);
    expect(sellerMobileE164(''), isNull);
  });

  testWidgets('a landline firm: the link goes to the mobile the caller types', (tester) async {
    final calls = <Map<String, dynamic>>[];
    await pump(
      tester,
      load: () async => _queue(),
      record: ({required prospectId, required outcome, recallAtMs, reason, note, linkPhone}) async {
        calls.add({'id': prospectId, 'outcome': outcome, 'linkPhone': linkPhone});
        return {'ok': true, 'state': 'link_sent', 'sms': 'sent'};
      },
    );
    expect(find.textContaining('Netsipp'), findsOneWidget);
    await tester.tap(find.byKey(const Key('seller_bucket_recall')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('seller_outcome_rec1_interested_link')));
    await tester.tap(find.byKey(const Key('seller_outcome_rec1_interested_link')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Bu numara sabit hat'), findsOneWidget);
    expect(find.text('Cep numarası (SMS bu numaraya gider)'), findsOneWidget);

    // A landline typed as the mobile is refused before anything is sent.
    await tester.enterText(find.byKey(const Key('seller_link_phone')), '0232 999 88 77');
    await tester.tap(find.byKey(const Key('seller_outcome_save')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Cep numarası geçersiz'), findsOneWidget);
    expect(calls, isEmpty);

    await tester.enterText(find.byKey(const Key('seller_link_phone')), '0532 000 20 01');
    await tester.tap(find.byKey(const Key('seller_outcome_save')));
    await tester.pumpAndSettle();
    expect(calls, [
      {'id': 'rec1', 'outcome': 'interested_link', 'linkPhone': '+905320002001'},
    ]);
    expect(find.text('Kaydedildi. Başvuru linki SMS ile gönderildi.'), findsOneWidget);
  });

  testWidgets('a mobile firm: the extra number is optional; the follow-up row shows where the link went', (
    tester,
  ) async {
    final calls = <Map<String, dynamic>>[];
    await pump(
      tester,
      load: () async {
        final queue = _queue();
        (queue['rows'] as List).first['linkPhone'] = '+905320002001';
        return queue;
      },
      record: ({required prospectId, required outcome, recallAtMs, reason, note, linkPhone}) async {
        calls.add({'outcome': outcome, 'linkPhone': linkPhone});
        return {'ok': true, 'state': 'link_sent', 'sms': 'already_sent'};
      },
    );
    expect(find.text('Linkin gittiği cep: 0532 000 20 01'), findsOneWidget);
    await tester.tap(find.byKey(const Key('seller_outcome_hot1_interested_link')));
    await tester.pumpAndSettle();
    expect(find.text('Başka cep numarası (isteğe bağlı)'), findsOneWidget);
    await tester.tap(find.byKey(const Key('seller_outcome_save')));
    await tester.pumpAndSettle();
    expect(calls.single, {'outcome': 'interested_link', 'linkPhone': null});

    // The other outcomes never carry a number.
    await tester.tap(find.byKey(const Key('seller_outcome_hot1_no_answer')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('seller_link_phone')), findsNothing);
  });
}
