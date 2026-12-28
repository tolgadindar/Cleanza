import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/screens/crm/crm_institution_jobs_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

StaffModel _staff({String role = 'admin'}) => StaffModel(
      uid: 's1',
      email: 'ekip@example.com',
      displayName: 'Ekip',
      role: role,
      isActive: true,
      permissions: const StaffPermissions(),
    );

const _amounts = {
  'bidNetMinor': 11500000,
  'bidTotalMinor': 13800000,
  'expectedIncomingMinor': 12880000,
  'ustaPayableMinor': 11200000,
  'cashLeftMinor': 880000,
  'vatCreditMinor': 620000,
};

Map<String, dynamic> _job(String stage, [Map<String, dynamic> over = const {}]) => {
      'id': 'is1',
      'institutionName': 'TCDD',
      'title': 'Bekleme salonu boya',
      'providerName': 'Deneme Usta',
      'stage': stage,
      'documents': <String>[],
      'payoutBlocker': '',
      'payoutAccount': null,
      ...over,
    };

void main() {
  late List<Map<String, dynamic>> sent;

  Future<void> open(WidgetTester tester, Map<String, dynamic> job, {StaffModel? staff}) async {
    sent = [];
    tester.view.physicalSize = const Size(900, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(ProviderScope(
      overrides: [currentUserModelProvider.overrideWith((ref) => Stream.value(null))],
      child: MaterialApp(home: CrmInstitutionJobsScreen(
        staff: staff ?? _staff(),
        call: (data) async {
          sent.add(data);
          return switch (data['action']) {
            'list' => {'jobs': [job]},
            'preview' => {'amounts': _amounts},
            _ => {'ok': true},
          };
        },
      )),
    ));
    await tester.pumpAndSettle();
  }

  testWidgets('muhasebe yetkisi olmayan ekran açamaz, sunucuya sorulmaz', (tester) async {
    await open(tester, _job('bid'), staff: _staff(role: 'field_agent'));
    expect(find.text('Muhasebe görüntüleme yetkisi gerekli.'), findsOneWidget);
    expect(sent, isEmpty);
  });

  testWidgets('teklif: tutarlar görülmeden kaydedilemez, değişince yeniden hesaplanır', (tester) async {
    await open(tester, _job('bid', {'ustaNetMinor': 10000000}));
    final save = find.widgetWithText(FilledButton, 'Teklif verildi');
    expect(tester.widget<FilledButton>(save).onPressed, isNull);

    final share = find.widgetWithText(TextField, 'Cleanza payı (KDV hariç, TL)');
    await tester.enterText(share, '15.000,50');
    await tester.tap(find.text('Hesapla'));
    await tester.pumpAndSettle();
    expect(sent.last['action'], 'preview');
    expect(sent.last['shareMinor'], 1500050);
    expect(find.text('128.800 TL'), findsOneWidget);
    expect(tester.widget<FilledButton>(save).onPressed, isNotNull);

    await tester.enterText(share, '20.000');
    await tester.pump();
    expect(find.text('128.800 TL'), findsNothing);
    expect(tester.widget<FilledButton>(save).onPressed, isNull);
  });

  testWidgets('para gelmeden usta ödeme adımı ve IBAN görünmez', (tester) async {
    await open(tester, _job('money', {'amounts': _amounts, 'expectedPaymentDate': '2027-01-27'}));
    expect(find.text('Ustaya ödendi'), findsNothing);
    expect(find.text('IBAN’ı kopyala'), findsNothing);
    expect(find.text('Beklenen gün: 27.01.2027'), findsOneWidget);

    await tester.enterText(find.widgetWithText(TextField, 'Hesaba gelen tutar (TL)'), '128.800');
    await tester.tap(find.widgetWithText(FilledButton, 'Para geldi'));
    await tester.pumpAndSettle();
    final request = sent.firstWhere((r) => r['action'] == 'complete');
    expect(request['stage'], 'money');
    expect(request['receivedMinor'], 12880000);
  });

  testWidgets('ödeme adımı: alıcı, IBAN ve tutar; eksik kayıtta yalnız uyarı', (tester) async {
    await open(
      tester,
      _job('payout', {
        'amounts': _amounts,
        'payoutAccount': {'iban': 'TR330006100519786457841326', 'title': 'Deneme Yapı'},
      }),
    );
    expect(find.text('TR330006100519786457841326'), findsOneWidget);
    expect(find.text('Gönderilecek tutar: 112.000 TL'), findsOneWidget);
    await tester.tap(find.byTooltip('Diğer işlemler'));
    await tester.pumpAndSettle();
    expect(find.text('İptal et'), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await open(tester, _job('payout', {'amounts': _amounts, 'payoutBlocker': 'Ustanın kayıtlı IBAN’ı geçerli değil.'}));
    expect(find.textContaining('Gönderilecek tutar'), findsNothing);
    expect(find.text('Ustanın kayıtlı IBAN’ı geçerli değil.'), findsOneWidget);
  });
}
