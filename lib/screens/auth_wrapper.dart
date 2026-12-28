import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../features/notifications/notification_providers.dart';
import '../core/firebase/auth_session_cleanup.dart';
import '../core/auth/app_mode.dart';
import '../core/auth/auth_session_service.dart';
import '../core/routing/app_host_context.dart';
import 'auth/complete_profile_screen.dart';
import 'auth/real_name_gate.dart';
import '../core/test_accounts/test_account_constants.dart';
import '../core/workspace/canonical_workspace.dart';
import '../core/routing/app_routes.dart';
import '../core/legal/release/legal_release_route_widget.dart';
import '../core/routing/auth_route_guard.dart';
import '../core/routing/post_login_route_resolver.dart';
import '../core/routing/staff_routing.dart';
import '../models/user_model.dart';
import 'crm/crm_access_denied_panel.dart';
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

        if (!AppRoutes.isCrmRoute(requestedRoute)) {
          return _buildNonCrmAuthenticatedHome(
            ref: ref,
            authUser: authUser,
            selectedMode: selectedMode,
          );
        }

        final staffResolutionAsync = ref.watch(staffRouteResolutionProvider);

        return staffResolutionAsync.when(
          data: (resolution) {
            if (authUser.uid.isEmpty) {
              return const LoginEntryScreen();
            }

            if (resolution.canAccessCrm &&
                !TestAccountConstants.isMatrixEmail(authUser.email)) {
              final decision = PostLoginRouteDecision(
                route: resolution.finalRoute,
                reason:
                    resolution.accessResult?.reason ??
                    'active staff admin/agent/owner => ${resolution.finalRoute}',
                staffResolution: resolution,
              );
              decision.logDebug(source: 'AuthWrapper-crm');
              return PostLoginRouteResolver.buildHomeWidget(decision);
            }

            return CrmAccessDeniedPanel(
              resolution: resolution,
              title: resolution.staffDocExists && !resolution.canAccessCrm
                  ? 'Personel hesabınız aktif değil veya CRM erişiminiz yok.'
                  : 'Bu alan yalnızca aktif Cleanza personeli içindir.',
            );
          },
          loading: () => const CrmAuthLoadingScaffold(
            message: 'Personel erişimi doğrulanıyor...',
          ),
          error: (error, stack) => CrmStaffResolutionErrorPanel(
            error: error,
            onRetry: () {
              ref.invalidate(staffRouteResolutionProvider);
              ref.invalidate(crmStaffAccessProvider);
            },
          ),
        );
      },
      loading: () => AppRoutes.isCrmRoute(requestedRoute)
          ? const CrmAuthLoadingScaffold(
              message: 'Oturum durumu kontrol ediliyor...',
            )
          : const AuthLoadingScaffold(),
      error: (error, stack) => AppRoutes.isCrmRoute(requestedRoute)
          ? CrmStaffResolutionErrorPanel(
              error: error,
              onRetry: () {
                ref.invalidate(currentUserProvider);
                ref.invalidate(staffRouteResolutionProvider);
                ref.invalidate(crmStaffAccessProvider);
              },
            )
          : _ErrorScaffold(error: error),
    );
  }

  Widget _buildNonCrmAuthenticatedHome({
    required WidgetRef ref,
    required User authUser,
    required AppUserMode? selectedMode,
  }) {
    if (authUser.uid.isEmpty) {
      return const LoginEntryScreen();
    }

    // Android has no CRM deep link — the app always launches at '/', never
    // '/crm/...' — so a staff/admin account never reached the isCrmRoute
    // branch in build() above; it fell through to customer/provider routing
    // below 100% of the time, even with full CRM permissions and a populated
    // customer/provider test profile (owner's super_admin account doubles as
    // a dual-role sandbox persona — see users/{uid}.activeTestPersona).
    // Owner confirmed (2026-10-06): signing in on Android with an admin
    // Google account must open CRM directly, not the customer/provider
    // home. Web is untouched — staff there reach either surface by
    // navigating explicitly to /crm vs the customer/provider domains, which
    // this account's test-persona switching still relies on.
    //
    // Sign-in still opens the CRM. A side picked afterwards in "Çalışma Alanını
    // Değiştir" wins: it used to be ignored, so staff could never leave the
    // CRM on Android. The next app start opens the CRM again.
    if (!kIsWeb && selectedMode == null) {
      final staffResolutionAsync = ref.watch(staffRouteResolutionProvider);
      if (staffResolutionAsync.isLoading) {
        return const AuthLoadingScaffold();
      }
      final staffResolution = staffResolutionAsync.valueOrNull;
      if (staffResolution != null && staffResolution.canAccessCrm) {
        final decision = PostLoginRouteDecision(
          route: staffResolution.finalRoute,
          reason: 'Android launch, active staff => ${staffResolution.finalRoute}',
          staffResolution: staffResolution,
        );
        decision.logDebug(source: 'AuthWrapper-androidStaffDirect');
        return PostLoginRouteResolver.buildHomeWidget(decision);
      }
    }

    var effectiveSelectedMode = selectedMode;
    if (effectiveSelectedMode == null &&
        TestAccountConstants.isMatrixEmail(authUser.email)) {
      // selectedAppModeProvider is in-memory only and resets on a full page
      // reload; matrix (dual customer/provider) sandbox accounts otherwise
      // fall back to the fixed-priority actor role (always provider) instead
      // of the mode the user actually last selected. Restore it from local
      // storage the same way the interactive post-login flow already does.
      final persisted = ref.watch(persistedWorkspaceProvider).asData?.value;
      if (persisted != null) {
        effectiveSelectedMode = persisted.asAppUserMode;
        final mode = effectiveSelectedMode;
        Future.microtask(() {
          if (ref.read(selectedAppModeProvider) == null) {
            ref.read(selectedAppModeProvider.notifier).state = mode;
            ref.read(activeWorkspaceProvider.notifier).state = persisted;
          }
        });
      }
    }

    final userAsync = ref.watch(currentUserModelProvider);
    ref.watch(userNotificationSettingsBootstrapProvider);
    const customerResolution = StaffRouteResolution(
      uid: '',
      staffDocPath: 'staff/<customer-path-skipped>',
      staffDocExists: false,
      isStaff: false,
      canAccessCrm: false,
      finalRoute: 'customer',
      readSource: 'skipped',
    );

    return userAsync.when(
      data: (userModel) {
        if (userModel == null) {
          // Web only reaches here (Android already returned above for any
          // staff with CRM access). A pure staff/admin account has no
          // users/{uid} profile by design (staff live only in staff/{uid}),
          // so without this check a staff-only account hitting a non-CRM web
          // route (e.g. the customer domain's '/') was treated as "no
          // account yet" => onboarding instead of CRM.
          final staffResolutionAsync = ref.watch(staffRouteResolutionProvider);
          return staffResolutionAsync.when(
            data: (staffResolution) {
              if (staffResolution.canAccessCrm) {
                final decision = PostLoginRouteDecision(
                  route: staffResolution.finalRoute,
                  reason:
                      'authenticated staff, no users/{uid} doc, non-CRM '
                      'route => ${staffResolution.finalRoute}',
                  staffResolution: staffResolution,
                );
                decision.logDebug(source: 'AuthWrapper-nonCrmStaffFallback');
                return PostLoginRouteResolver.buildHomeWidget(decision);
              }
              if (!AppRoutes.isLegalRoute(requestedRoute) &&
                  !TestAccountConstants.isMatrixEmail(authUser.email)) {
                return _buildCompleteProfile(ref, authUser);
              }
              return _buildUserHome(
                null,
                customerResolution,
                effectiveSelectedMode,
                requestedRoute,
              );
            },
            loading: () => const AuthLoadingScaffold(),
            error: (_, __) => _buildUserHome(
              null,
              customerResolution,
              effectiveSelectedMode,
              requestedRoute,
            ),
          );
        }
        return _buildUserHome(
          userModel,
          customerResolution,
          effectiveSelectedMode,
          requestedRoute,
        );
      },
      loading: () => const AuthLoadingScaffold(),
      error: (error, _) => _ErrorScaffold(error: error),
    );
  }

  /// A signed-in, non-staff account without `users/{uid}`: ask which side it
  /// is and create the profile, instead of dropping it on onboarding.
  Widget _buildCompleteProfile(WidgetRef ref, User authUser) {
    return CompleteProfileScreen(
      key: ValueKey('complete-profile-${authUser.uid}'),
      accountLabel: authUser.email ?? authUser.phoneNumber,
      offerCustomer: !AppHostContext.isProviderOnlyHost,
      offerProvider: !AppHostContext.isCustomerOnlyHost,
      createProfile: (userType) async {
        await ref
            .read(authControllerProvider)
            .completeAuthenticatedGoogleUser(
              firebaseUser: authUser,
              userType: userType,
              registrationPhone: authUser.phoneNumber,
            );
        ref.invalidate(currentUserModelProvider);
      },
      signOut: () => AuthSessionService.signOut(ref: ref),
    );
  }

  Widget _buildUserHome(
    UserModel? userModel,
    StaffRouteResolution staffResolution,
    AppUserMode? selectedMode,
    String route,
  ) {
    if (AppRoutes.isLegalRoute(route)) {
      return LegalReleaseRouteWidget(route: route);
    }
    final effectiveMode = PostLoginRouteResolver.effectiveModeForUser(
      userModel,
      sessionMode: selectedMode,
    );
    final decision = PostLoginRouteResolver.resolveNonStaffRoute(
      userModel,
      staffResolution: staffResolution,
      selectedMode: effectiveMode,
      requestedRoute: route,
    );

    final routedDecision = AppRoutes.isCrmRoute(route)
        ? decision
        : PostLoginRouteResolver.applyRequestedRoute(
            decision,
            requestedRoute: route,
          );
    if (AppRoutes.isCrmRoute(route)) {
      routedDecision.logDebug(source: 'AuthWrapper');
    }
    final home = PostLoginRouteResolver.buildHomeWidget(routedDecision);
    return CanonicalRouteReconciler(
      enabled: PostLoginRouteResolver.shouldReconcileCanonicalHomeRoute(
        userModel,
        requestedRoute: route,
        decision: routedDecision,
      ),
      requestedRoute: route,
      decision: routedDecision,
      child: RealNameGate(user: userModel, child: home),
    );
  }
}

typedef CanonicalRouteNavigation =
    Future<void> Function(
      BuildContext context,
      PostLoginRouteDecision decision,
    );

/// Replaces a stale strict-Super-Test home route after the correct shell is
/// already rendered. The one-shot state prevents rebuild loops and duplicate
/// Navigator/history entries.
class CanonicalRouteReconciler extends StatefulWidget {
  const CanonicalRouteReconciler({
    super.key,
    required this.enabled,
    required this.requestedRoute,
    required this.decision,
    required this.child,
    this.navigate,
  });

  final bool enabled;
  final String requestedRoute;
  final PostLoginRouteDecision decision;
  final Widget child;
  final CanonicalRouteNavigation? navigate;

  @override
  State<CanonicalRouteReconciler> createState() =>
      _CanonicalRouteReconcilerState();
}

class _CanonicalRouteReconcilerState extends State<CanonicalRouteReconciler> {
  String? _scheduledRoute;

  @override
  void didUpdateWidget(CanonicalRouteReconciler oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (AppRoutes.normalizePath(oldWidget.requestedRoute) !=
        AppRoutes.normalizePath(widget.requestedRoute)) {
      _scheduledRoute = null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final targetRoute = widget.decision.route;
    if (widget.enabled && _scheduledRoute != targetRoute) {
      _scheduledRoute = targetRoute;
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        if (!mounted ||
            !widget.enabled ||
            _scheduledRoute != widget.decision.route) {
          return;
        }
        final navigate =
            widget.navigate ?? PostLoginRouteResolver.navigateToDecision;
        await navigate(context, widget.decision);
      });
    }
    return widget.child;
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
