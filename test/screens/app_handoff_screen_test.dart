import 'package:cleanza/core/analytics/install_referrer_service.dart';
import 'package:cleanza/screens/auth/app_handoff_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('the one-time code is read once, only when well formed, and stays out of the ad data', () async {
    const code = 'Abc_-12345678901';
    final result = InstallReferrerService.parse(
      'utm_source=cleanza_web&utm_campaign=musteri_takip&cz=$code',
    );
    expect(result.handoffToken, code);
    expect(result.intent, InstallIntent.customer);
    expect(result.params.values, isNot(contains(code)));
    expect(
      InstallReferrerService.parse('utm_source=x&cz=<script>').handoffToken,
      isNull,
    );

    SharedPreferences.setMockInitialValues({});
    Future<String?> referrer() async => 'utm_source=cleanza_web&cz=$code';
    await InstallReferrerService.initialize(fetchReferrer: referrer);
    expect(InstallReferrerService.sessionHandoffToken, code);
    InstallReferrerService.clearHandoffToken();
    await InstallReferrerService.initialize(fetchReferrer: referrer);
    expect(InstallReferrerService.sessionHandoffToken, isNull);
  });

  testWidgets('nobody is signed in before confirming the number', (tester) async {
    final calls = <String>[];
    final signedIn = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: AppHandoffScreen(
          token: 'x',
          call: (action) async {
            calls.add(action);
            return action == 'peek'
                ? {'phoneLast4': '0001'}
                : {'customToken': 'ct'};
          },
          signIn: (token) async => signedIn.add(token),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('0001'), findsOneWidget);
    expect(calls, ['peek']);
    expect(signedIn, isEmpty);
    expect(find.byKey(const Key('app_handoff_decline')), findsOneWidget);
    expect(find.byKey(const Key('app_handoff_accept')), findsOneWidget);
  });
}
