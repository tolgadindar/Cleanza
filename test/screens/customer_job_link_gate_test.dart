import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/routing/auth_route_guard.dart';
import 'package:cleanza/core/routing/customer_job_link.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/screens/auth/customer_job_link_gate.dart';
import 'package:cleanza/screens/login_screen.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
// ignore: depend_on_referenced_packages
import 'package:firebase_core_platform_interface/test.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Home extends StatefulWidget {
  const _Home();

  static int mounts = 0;

  @override
  State<_Home> createState() => _HomeState();
}

class _HomeState extends State<_Home> {
  @override
  void initState() {
    super.initState();
    _Home.mounts++;
  }

  @override
  Widget build(BuildContext context) => const Text('NORMAL EKRAN');
}

Widget _app(Widget home, {List<Override> overrides = const []}) {
  return ProviderScope(
    overrides: overrides,
    child: ScreenUtilInit(
      designSize: const Size(375, 812),
      builder: (_, __) => MaterialApp(
        home: home,
        onGenerateRoute: (settings) => MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => const Text('ALT EKRAN'),
        ),
      ),
    ),
  );
}

Override _owner({required bool other}) => jobLinkBelongsToOtherAccountProvider
    .overrideWith((ref, link) async => other);

JobCard _job(Map<String, dynamic> extra) =>
    JobCard.fromMap({'id': 'job1', 'customerId': 'musteri', ...extra});

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() async {
    setupFirebaseCoreMocks();
    await Firebase.initializeApp();
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    CustomerJobLink.testJobId = null;
    _Home.mounts = 0;
  });
  tearDown(() => CustomerJobLink.testJobId = null);

  test('the job id is checked, given once, then forgotten', () {
    CustomerJobLink.testJobId = '../users/x';
    expect(CustomerJobLink.pending, isNull);
    CustomerJobLink.testJobId = 'Be1G76';
    expect(CustomerJobLink.pending, 'Be1G76');
    expect(CustomerJobLink.take(), 'Be1G76');
    expect(CustomerJobLink.take(), isNull);
  });

  test('only a personal job of another customer counts as another account', () {
    expect(isOtherCustomersJob(_job({}), 'musteri'), isFalse);
    expect(isOtherCustomersJob(_job({}), 'usta'), isTrue);
    expect(isOtherCustomersJob(_job({'organizationId': 'o'}), 'usta'), isFalse);
    expect(isOtherCustomersJob(null, 'usta'), isFalse);
  });

  testWidgets('nobody signed in: straight to the customer SMS login', (
    tester,
  ) async {
    CustomerJobLink.testJobId = 'job1';
    await tester.pumpWidget(
      _app(
        const AuthGateScreen(requestedRoute: AppRoutes.customerHomeRoute),
        overrides: [
          currentUserProvider.overrideWith((ref) => Stream<User?>.value(null)),
        ],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('İşinizi görmek için giriş yapın'), findsOneWidget);
    expect(find.text('Usta / Keşif Operatörü'), findsNothing);

    await tester.tap(find.byKey(const Key('job_link_primary')));
    await tester.pumpAndSettle();
    expect(find.byType(LoginScreen), findsOneWidget);
    expect(find.text('Telefon numaranızla giriş yapın'), findsOneWidget);
    // Still waiting for the owner to sign in.
    expect(CustomerJobLink.pending, 'job1');
  });

  testWidgets('without a link the usual login entry stays', (tester) async {
    await tester.pumpWidget(
      _app(
        const AuthGateScreen(requestedRoute: AppRoutes.customerHomeRoute),
        overrides: [
          currentUserProvider.overrideWith((ref) => Stream<User?>.value(null)),
        ],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(LoginEntryScreen), findsOneWidget);
  });

  testWidgets('owner goes on, and the open screen is never rebuilt anew', (
    tester,
  ) async {
    CustomerJobLink.testJobId = 'job1';
    Widget build() => _app(
      const CustomerJobLinkGate(uid: 'musteri', child: _Home()),
      overrides: [_owner(other: false)],
    );
    await tester.pumpWidget(build());
    await tester.pumpAndSettle();
    expect(find.text('NORMAL EKRAN'), findsOneWidget);
    expect(CustomerJobLink.take(), 'job1');
    await tester.pumpWidget(build());
    await tester.pumpAndSettle();
    expect(_Home.mounts, 1);
  });

  testWidgets('another account is told, and may stay', (tester) async {
    CustomerJobLink.testJobId = 'job1';
    await tester.pumpWidget(
      _app(
        const CustomerJobLinkGate(
          uid: 'usta',
          accountLabel: 'usta@example.com',
          child: _Home(),
        ),
        overrides: [_owner(other: true)],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Bu iş başka bir hesabınızda'), findsOneWidget);
    expect(find.textContaining('usta@example.com'), findsOneWidget);
    expect(find.text('NORMAL EKRAN'), findsNothing);

    await tester.tap(find.byKey(const Key('job_link_secondary')));
    await tester.pumpAndSettle();
    expect(find.text('NORMAL EKRAN'), findsOneWidget);
    expect(CustomerJobLink.pending, isNull);
  });

  testWidgets('another account signs out before the phone login opens', (
    tester,
  ) async {
    CustomerJobLink.testJobId = 'job1';
    var signedOut = 0;
    await tester.pumpWidget(
      _app(
        CustomerJobLinkGate(
          uid: 'usta',
          signOut: () async => signedOut++,
          child: const _Home(),
        ),
        overrides: [_owner(other: true)],
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('job_link_primary')));
    await tester.pumpAndSettle();
    expect(signedOut, 1);
    expect(find.text('Telefon numaranızla giriş yapın'), findsOneWidget);
    expect(CustomerJobLink.pending, 'job1');
  });

  testWidgets('a failed sign-out does not open the login', (tester) async {
    CustomerJobLink.testJobId = 'job1';
    await tester.pumpWidget(
      _app(
        CustomerJobLinkGate(
          uid: 'usta',
          signOut: () async => throw StateError('offline'),
          child: const _Home(),
        ),
        overrides: [_owner(other: true)],
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('job_link_primary')));
    await tester.pumpAndSettle();
    expect(find.byType(LoginScreen), findsNothing);
    expect(find.text('Bu iş başka bir hesabınızda'), findsOneWidget);
  });

  testWidgets('both screens fit a small phone with large text', (tester) async {
    tester.view.physicalSize = const Size(320, 480);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    CustomerJobLink.testJobId = 'job1';
    await tester.pumpWidget(
      _app(
        const CustomerJobLinkGate(uid: 'usta', child: _Home()),
        overrides: [_owner(other: true)],
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    await tester.pumpWidget(_app(const CustomerJobLinkLoginScreen()));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
