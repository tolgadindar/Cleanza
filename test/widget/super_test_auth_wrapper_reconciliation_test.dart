import 'package:cleanza/core/auth/app_mode.dart';
import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/routing/post_login_route_resolver.dart';
import 'package:cleanza/screens/auth_wrapper.dart';
import 'package:cleanza/screens/provider_home_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

class _RouteProbe extends StatelessWidget {
  const _RouteProbe(this.child);

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text('route:${ModalRoute.of(context)?.settings.name}'),
        Expanded(child: child),
      ],
    );
  }
}

class _CountingObserver extends NavigatorObserver {
  final List<Route<dynamic>> routes = [];

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    routes.add(route);
  }

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) {
    routes.remove(route);
  }
}

PostLoginRouteDecision _decision(String route, AppUserMode mode) {
  return PostLoginRouteDecision(
    route: route,
    reason: 'test canonical route',
    selectedMode: mode,
  );
}

void main() {
  testWidgets(
    'discovery operator replaces stale customer route with one provider route',
    (tester) async {
      final observer = _CountingObserver();
      final decision = _decision(
        AppRoutes.providerHomeRoute,
        AppUserMode.provider,
      );
      final providerShell = PostLoginRouteResolver.buildHomeWidget(decision);
      expect(providerShell, isA<ProviderHomeScreen>());

      await tester.pumpWidget(
        MaterialApp(
          initialRoute: AppRoutes.customerHomeRoute,
          navigatorObservers: [observer],
          onGenerateRoute: (settings) => MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => CanonicalRouteReconciler(
              enabled: settings.name == AppRoutes.customerHomeRoute,
              requestedRoute: settings.name!,
              decision: decision,
              child: const _RouteProbe(Text('provider shell')),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('provider shell'), findsOneWidget);
      expect(find.text('route:${AppRoutes.providerHomeRoute}'), findsOneWidget);
      expect(observer.routes, hasLength(1));
      expect(observer.routes.single.settings.name, AppRoutes.providerHomeRoute);
    },
  );

  testWidgets('customer replaces stale provider route', (tester) async {
    final decision = _decision(
      AppRoutes.customerHomeRoute,
      AppUserMode.customer,
    );

    await tester.pumpWidget(
      MaterialApp(
        initialRoute: AppRoutes.providerHomeRoute,
        onGenerateRoute: (settings) => MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => CanonicalRouteReconciler(
            enabled: settings.name == AppRoutes.providerHomeRoute,
            requestedRoute: settings.name!,
            decision: decision,
            child: _RouteProbe(const SizedBox()),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('route:${AppRoutes.customerHomeRoute}'), findsOneWidget);
  });

  testWidgets('non-conflicting route does not navigate', (tester) async {
    var calls = 0;
    final decision = _decision(
      AppRoutes.providerHomeRoute,
      AppUserMode.provider,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: CanonicalRouteReconciler(
          enabled: false,
          requestedRoute: AppRoutes.providerHomeRoute,
          decision: decision,
          navigate: (_, __) async => calls++,
          child: const Text('provider shell'),
        ),
      ),
    );
    await tester.pump();

    expect(calls, 0);
    expect(find.text('provider shell'), findsOneWidget);
  });

  testWidgets('repeated rebuilds schedule navigation exactly once', (
    tester,
  ) async {
    var calls = 0;
    late StateSetter rebuild;
    final decision = _decision(
      AppRoutes.providerHomeRoute,
      AppUserMode.provider,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: StatefulBuilder(
          builder: (context, setState) {
            rebuild = setState;
            return CanonicalRouteReconciler(
              enabled: true,
              requestedRoute: AppRoutes.customerHomeRoute,
              decision: decision,
              navigate: (_, __) async => calls++,
              child: const Text('provider shell'),
            );
          },
        ),
      ),
    );
    await tester.pump();
    rebuild(() {});
    await tester.pump();
    rebuild(() {});
    await tester.pump();

    expect(calls, 1);
    expect(find.text('provider shell'), findsOneWidget);
  });
}
