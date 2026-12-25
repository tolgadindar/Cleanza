import 'package:cleanza/core/auth/profile_setup_retry.dart';
import 'package:cleanza/screens/auth/complete_profile_screen.dart';
import 'package:cleanza/screens/crm/widgets/crm_incomplete_signups_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const noWait = [Duration.zero, Duration.zero];

  group('ProfileSetupRetry', () {
    test('succeeds when a later attempt works', () async {
      var calls = 0;
      final result = await ProfileSetupRetry.run(
        () async {
          calls++;
          if (calls < 3) throw StateError('network');
          return 'saved';
        },
        label: 'write',
        delays: noWait,
      );
      expect(result, 'saved');
      expect(calls, 3);
    });

    test('gives up after three attempts and reports the error', () async {
      var calls = 0;
      await expectLater(
        ProfileSetupRetry.run<void>(
          () async {
            calls++;
            throw StateError('denied');
          },
          label: 'write',
          delays: noWait,
        ),
        throwsStateError,
      );
      expect(calls, 3);
    });
  });

  group('CompleteProfileScreen', () {
    Future<void> pump(
      WidgetTester tester, {
      required Future<void> Function(String) create,
      bool offerCustomer = true,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          home: CompleteProfileScreen(
            createProfile: create,
            signOut: () async {},
            accountLabel: 'ayse@gmail.com',
            offerCustomer: offerCustomer,
            graceDelay: const Duration(seconds: 1),
          ),
        ),
      );
    }

    testWidgets('asks nothing while a fresh sign-up is still being written', (
      tester,
    ) async {
      await pump(tester, create: (_) async {});
      expect(find.text('Kaydını tamamla'), findsNothing);
      await tester.pump(const Duration(seconds: 1));
      expect(find.text('Kaydını tamamla'), findsOneWidget);
    });

    testWidgets('creates the chosen profile once per tap', (tester) async {
      final created = <String>[];
      await pump(tester, create: (type) async => created.add(type));
      await tester.pump(const Duration(seconds: 1));
      await tester.tap(find.text('Usta olarak çalışmak istiyorum'));
      await tester.pump();
      expect(created, ['provider']);
    });

    testWidgets('says so and allows another try when saving fails', (
      tester,
    ) async {
      var calls = 0;
      await pump(
        tester,
        create: (_) async {
          calls++;
          throw StateError('offline');
        },
      );
      await tester.pump(const Duration(seconds: 1));
      await tester.tap(find.text('Hizmet almak istiyorum'));
      await tester.pump();
      expect(find.textContaining('Kaydedilemedi'), findsOneWidget);
      await tester.tap(find.text('Hizmet almak istiyorum'));
      await tester.pump();
      expect(calls, 2);
    });

    testWidgets('on the usta-only site offers only the usta side', (
      tester,
    ) async {
      await pump(tester, create: (_) async {}, offerCustomer: false);
      await tester.pump(const Duration(seconds: 1));
      expect(find.text('Hizmet almak istiyorum'), findsNothing);
      expect(find.text('Usta olarak çalışmak istiyorum'), findsOneWidget);
    });
  });

  testWidgets('CRM list hides likely test robots until asked', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: IncompleteSignupsDialog(
          rows: [
            {
              'uid': 'a',
              'displayName': 'Ayşe Yılmaz',
              'email': 'ayse@gmail.com',
              'provider': 'google.com',
              'createdAtMs': 0,
              'likelyTestRobot': false,
            },
            {
              'uid': 'b',
              'displayName': 'Robot Hesap',
              'email': 'robot.hesap.12345@gmail.com',
              'provider': 'google.com',
              'createdAtMs': 0,
              'likelyTestRobot': true,
            },
          ],
        ),
      ),
    );
    expect(find.text('Ayşe Yılmaz'), findsOneWidget);
    expect(find.text('Robot Hesap'), findsNothing);
    await tester.tap(find.text('1 muhtemel test robotunu da göster'));
    await tester.pump();
    expect(find.text('Robot Hesap'), findsOneWidget);
  });
}
