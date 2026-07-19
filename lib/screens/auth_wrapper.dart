import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../features/notifications/notification_providers.dart';
import '../core/firebase/auth_session_cleanup.dart';
import '../core/auth/app_mode.dart';
import '../core/test_accounts/test_account_constants.dart';
import '../core/routing/app_routes.dart';
import '../core/routing/auth_route_guard.dart';
import '../core/routing/post_login_route_resolver.dart';
import '../core/routing/staff_routing.dart';
import '../models/user_model.dart';
import 'onboarding_screen.dart';

/// Routes authenticated users with staff-first priority.
class AuthWrapper extends ConsumerWidget {
  const AuthWrapper({super.key, this.requestedRoute = '/'});

  final String requestedRoute;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authAsync = ref.watch(currentUserProvider);
    final selectedMode = ref.watch(selectedAppModeProvider);

    return authAsync.when(
      data: (authUser) {
        if (authUser == null) {
          return const LoginEntryScreen();
        }

        final staffResolutionAsync = ref.watch(staffRouteResolutionProvider);

        return staffResolutionAsync.when(
          data: (resolution) {
            if (authUser.uid.isEmpty) {
              return const LoginEntryScreen();
            }

            resolution.logDebug(source: 'AuthWrapper');

            if (resolution.canAccessCrm &&
                !TestAccountConstants.isMatrixEmail(authUser.email)) {
              final decision = PostLoginRouteDecision(
                route: resolution.finalRoute,
                reason:
                    resolution.accessResult?.reason ??
                    'active staff admin/agent/owner => ${resolution.finalRoute}',
                staffResolution: resolution,
              );
              decision.logDebug(source: 'AuthWrapper');
              return PostLoginRouteResolver.buildHomeWidget(decision);
            }

            final userAsync = ref.watch(currentUserModelProvider);
            ref.watch(userNotificationSettingsBootstrapProvider);
            return userAsync.when(
              data: (userModel) => _buildUserHome(
                userModel,
                resolution,
                selectedMode,
                requestedRoute,
              ),
              loading: () => const AuthLoadingScaffold(),
              error: (error, _) => _ErrorScaffold(error: error),
            );
          },
          loading: () => const AuthLoadingScaffold(),
          error: (error, _) => _ErrorScaffold(error: error),
        );
      },
      loading: () => const AuthLoadingScaffold(),
      error: (error, _) => _ErrorScaffold(error: error),
    );
  }

  Widget _buildUserHome(
    UserModel? userModel,
    StaffRouteResolution staffResolution,
    AppUserMode? selectedMode,
    String route,
  ) {
    final decision = PostLoginRouteResolver.resolveNonStaffRoute(
      userModel,
      staffResolution: staffResolution,
      selectedMode: selectedMode,
    );

    final routedDecision = AppRoutes.isCrmRoute(route)
        ? decision
        : PostLoginRouteResolver.applyRequestedRoute(
            decision,
            requestedRoute: route,
          );
    routedDecision.logDebug(source: 'AuthWrapper');
    return PostLoginRouteResolver.buildHomeWidget(routedDecision);
  }
}

class AuthLoadingScaffold extends StatelessWidget {
  const AuthLoadingScaffold({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(body: Center(child: CircularProgressIndicator()));
  }
}

class _ErrorScaffold extends ConsumerWidget {
  const _ErrorScaffold({required this.error});

  final Object error;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.error_outline, size: 64, color: Colors.red),
            SizedBox(height: 16.h),
            Text('Bir hata oluştu: $error'),
            SizedBox(height: 16.h),
            ElevatedButton(
              onPressed: () {
                AuthSessionCleanup.afterSignOut(ref);
                AppRoutes.replaceBrowserRoute(AppRoutes.loginRoute);
                Navigator.of(context).pushReplacement(
                  MaterialPageRoute(builder: (_) => const OnboardingScreen()),
                );
              },
              child: const Text('Tekrar Dene'),
            ),
          ],
        ),
      ),
    );
  }
}
