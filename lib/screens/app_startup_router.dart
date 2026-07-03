import 'package:flutter/material.dart';

import '../core/routing/app_routes.dart';
import '../core/routing/auth_route_guard.dart';

/// App entry: auth guard handles public vs protected routes.
class AppStartupRouter extends StatelessWidget {
  const AppStartupRouter({super.key, this.requestedRoute = '/'});

  final String requestedRoute;

  @override
  Widget build(BuildContext context) {
    return AuthGateScreen(requestedRoute: requestedRoute);
  }
}
