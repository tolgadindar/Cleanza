import 'package:cleanza/screens/guest_job_start_screen.dart';
import 'package:cleanza/screens/provider_quick_lead_screen.dart';
import 'package:cleanza/services/customer_quick_lead_service.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _PushRecorder extends NavigatorObserver {
  final pushed = <Route<dynamic>>[];

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    pushed.add(route);
  }
}

class _FakeLeadService extends CustomerQuickLeadService {
  final calls = <Map<String, String?>>[];

  @override
  Future<void> submit({
    required String category,
    required String phone,
    String? fullName,
    String? note,
  }) async {
    calls.add({
      'category': category,
      'phone': phone,
      'fullName': fullName,
      'note': note,
    });
  }
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  Future<_FakeLeadService> pumpForm(
    WidgetTester tester, {
    NavigatorObserver? observer,
  }) async {
    tester.view.physicalSize = const Size(390, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final service = _FakeLeadService();
    await tester.pumpWidget(
      MaterialApp(
        home: GuestJobStartScreen(leadService: service),
        navigatorObservers: [if (observer != null) observer],
      ),
    );
    await tester.pumpAndSettle();
    return service;
  }

  Future<void> tapSubmit(WidgetTester tester) async {
    await tester.tap(find.byKey(const Key('customer_quick_lead_submit')));
    await tester.pumpAndSettle();
  }

  testWidgets(
    'root deep link: the form is the screen, no picker auto-opens (never blank)',
    (tester) async {
      await pumpForm(tester);
      expect(find.byType(BottomSheet), findsNothing);
      expect(find.text('Cleanza Halletsin'), findsOneWidget);
      expect(find.text('Beni Arayın'), findsOneWidget);
      expect(find.byType(ChoiceChip), findsNWidgets(15));
    },
  );

  testWidgets('secondary path opens the category picker; dismissing keeps the form',
      (tester) async {
    await pumpForm(tester);
    final wizard = find.byKey(const Key('customer_quick_lead_wizard'));
    await tester.ensureVisible(wizard);
    await tester.pumpAndSettle();
    await tester.tap(wizard);
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsOneWidget);

    await tester.tapAt(const Offset(10, 10));
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsNothing);
    expect(find.text('Beni Arayın'), findsOneWidget);
  });

  testWidgets('service is required', (tester) async {
    final service = await pumpForm(tester);
    await tester.enterText(
      find.byKey(const Key('customer_quick_lead_phone')),
      '5321234567',
    );
    await tapSubmit(tester);
    expect(find.text('Lütfen bir hizmet seçin.'), findsOneWidget);
    expect(service.calls, isEmpty);
  });

  testWidgets('phone must be 10 digits starting with 5', (tester) async {
    final service = await pumpForm(tester);
    await tester.tap(find.widgetWithText(ChoiceChip, 'Tadilat'));
    await tester.pump();
    await tester.enterText(
      find.byKey(const Key('customer_quick_lead_phone')),
      '532123',
    );
    await tapSubmit(tester);
    expect(
      find.text('Telefon numaranızı 5 ile başlayan 10 hane olarak girin.'),
      findsOneWidget,
    );
    expect(service.calls, isEmpty);
  });

  testWidgets('usta link opens the usta application form, sends no lead',
      (tester) async {
    final recorder = _PushRecorder();
    final service = await pumpForm(tester, observer: recorder);
    recorder.pushed.clear();
    final link = find.byKey(const Key('customer_quick_lead_usta_link'));
    await tester.ensureVisible(link);
    await tester.pumpAndSettle();
    await tester.tap(link);
    await tester.pump();

    expect(recorder.pushed, hasLength(1));
    final route = recorder.pushed.single as MaterialPageRoute<void>;
    final ctx = tester.element(find.byType(GuestJobStartScreen));
    expect(route.builder(ctx), isA<ProviderQuickLeadScreen>());
    // ProviderQuickLeadScreen needs a Firebase app (callable service) that
    // the widget-test environment does not have; only the push is under test.
    expect(tester.takeException(), isA<FirebaseException>());
    expect(service.calls, isEmpty);
  });

  testWidgets('valid form submits once and shows the success message',
      (tester) async {
    final service = await pumpForm(tester);
    await tester.tap(find.widgetWithText(ChoiceChip, 'Tadilat'));
    await tester.pump();
    await tester.enterText(
      find.byKey(const Key('customer_quick_lead_phone')),
      '5321234567',
    );
    await tester.enterText(
      find.byKey(const Key('customer_quick_lead_note')),
      'Mutfak',
    );
    await tapSubmit(tester);

    expect(service.calls, hasLength(1));
    expect(service.calls.single['category'], 'Tadilat');
    expect(service.calls.single['phone'], '5321234567');
    expect(service.calls.single['note'], 'Mutfak');
    expect(
      find.text('Talebiniz alındı, ekibimiz sizi arayacak'),
      findsOneWidget,
    );
  });
}
