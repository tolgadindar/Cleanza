import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../models/user_model.dart';
import '../../screens/crm/crm_dashboard_screen.dart';
import '../../screens/customer/customer_price_research_screen.dart';
import '../../screens/home_screen.dart';
import '../../screens/mode_selection_screen.dart';
import '../../screens/onboarding_screen.dart';
import '../../screens/provider_home_screen.dart';
import '../../screens/provider_interview_screen.dart';
import '../auth/app_mode.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_registry.dart';
import '../super_test/strict_super_test_canonical_state.dart';
import '../test_accounts/test_account_constants.dart';
import 'app_routes.dart';
import 'staff_routing.dart';

class PostLoginRoutes {
  PostLoginRoutes._();

  static const crmDashboard = AppRoutes.crmDashboardRoute;
  static const modeSelection = AppRoutes.roleSelectionRoute;
  static const customerHome = AppRoutes.customerHomeRoute;
  static const providerHome = AppRoutes.providerHomeRoute;
  static const providerInterview = AppRoutes.providerInterviewRoute;
  static const priceResearch = AppRoutes.priceResearchRoute;
  static const providerEntry = AppRoutes.providerEntryRoute;
  static const roleSelection = AppRoutes.roleSelectionRoute;
  static const onboarding = AppRoutes.onboardingRoute;
  static const login = AppRoutes.loginRoute;
}

class PostLoginRouteDecision {
  const PostLoginRouteDecision({
    required this.route,
    required this.reason,
    this.staffResolution,
    this.userModel,
    this.selectedMode,
  });

  final String route;
  final String reason;
  final StaffRouteResolution? staffResolution;
  final UserModel? userModel;
  final AppUserMode? selectedMode;

  bool get isCrmDashboard => route == AppRoutes.crmDashboardRoute;

  void logDebug({required String source}) {
    staffResolution?.logDebug(source: source);
    print(
      '[PostLoginRoute][$source] selectedMode=${selectedMode?.name ?? 'null'}',
    );
    print('[PostLoginRoute][$source] final route = $route');
    print('[PostLoginRoute][$source] navigation method = internal');
    print('[PostLoginRoute][$source] reason: $reason');
  }
}

class PostLoginRouteResolver {
  PostLoginRouteResolver._();

  static SuperTestPersona? strictSuperTestPersona(UserModel? userModel) {
    return StrictSuperTestCanonicalState.personaFor(userModel);
  }

  static AppUserMode? effectiveModeForUser(
    UserModel? userModel, {
    AppUserMode? sessionMode,
  }) {
    final persona = strictSuperTestPersona(userModel);
    if (persona == null) return sessionMode;
    switch (SuperTestPersonaRegistry.routePathFor(persona)) {
      case AppRoutes.customerHomeRoute:
        return AppUserMode.customer;
      case AppRoutes.providerHomeRoute:
        return AppUserMode.provider;
      default:
        return sessionMode;
    }
  }

  static String? canonicalHomeRouteForStrictSuperTest(UserModel? userModel) {
    final persona = strictSuperTestPersona(userModel);
    if (persona == null) {
      return null;
    }
    final route = SuperTestPersonaRegistry.routePathFor(persona);
    return route == AppRoutes.customerHomeRoute ||
            route == AppRoutes.providerHomeRoute
        ? route
        : null;
  }

  static bool shouldReconcileCanonicalHomeRoute(
    UserModel? userModel, {
    required String requestedRoute,
    required PostLoginRouteDecision decision,
  }) {
    final canonicalRoute = canonicalHomeRouteForStrictSuperTest(userModel);
    if (canonicalRoute == null || decision.route != canonicalRoute) {
      return false;
    }
    final requested = AppRoutes.normalizePath(requestedRoute);
    if (requested != AppRoutes.customerHomeRoute &&
        requested != AppRoutes.providerHomeRoute) {
      return false;
    }
    return requested != canonicalRoute;
  }

  static Future<PostLoginRouteDecision> resolvePostLoginRoute(
    User user, {
    UserModel? userModel,
    StaffRouteResolution? staffResolution,
    AppUserMode? selectedMode,
  }) async {
    final staff =
        staffResolution ??
        await StaffRouteResolver.resolveFromServer(
          uid: user.uid,
          email: user.email,
        );
    print('[AuthRoute] currentUser.uid: ${user.uid}');
    print('[AuthRoute] currentUser.email: ${user.email ?? 'null'}');
    print(
      '[AuthRoute] staff doc path: ${staff.staffDocPath} exists: ${staff.staffDocExists}',
    );
    print('[AuthRoute] staff doc data: ${staff.staffDocData}');
    print(
      '[AuthRoute] users/${user.uid} loaded in userModel: ${userModel != null}',
    );
    if (userModel != null) {
      print(
        '[AuthRoute] user providerStatus=${userModel.providerStatus} isProvider=${userModel.isProvider}',
      );
      AppModeResolver.logModes(userModel, source: 'resolvePostLoginRoute');
    }

    if (staff.canAccessCrm && !TestAccountConstants.isMatrixEmail(user.email)) {
      return PostLoginRouteDecision(
        route: AppRoutes.crmDashboardRoute,
        reason:
            staff.accessResult?.reason ??
            'active staff admin/agent/owner => ${AppRoutes.crmDashboardRoute}',
        staffResolution: staff,
        userModel: userModel,
      );
    }

    if (TestAccountConstants.isMatrixEmail(user.email)) {
      final mode =
          selectedMode ??
          (user.email == TestAccountConstants.customerEmail
              ? AppUserMode.customer
              : AppUserMode.provider);
      if (userModel != null) {
        return resolveForMode(userModel, mode: mode, staffResolution: staff);
      }
    }

    return resolveNonStaffRoute(
      userModel,
      staffResolution: staff,
      selectedMode: selectedMode,
    );
  }

  static PostLoginRouteDecision resolveNonStaffRoute(
    UserModel? userModel, {
    StaffRouteResolution? staffResolution,
    AppUserMode? selectedMode,
  }) {
    if (userModel == null) {
      return PostLoginRouteDecision(
        route: PostLoginRoutes.onboarding,
        reason: 'no users/{uid} document — onboarding',
        staffResolution: staffResolution,
      );
    }

    AppModeResolver.logModes(userModel, source: 'resolveNonStaffRoute');
    final modes = AppModeResolver.availableModes(userModel);

    if (modes.length > 1 && selectedMode == null) {
      return PostLoginRouteDecision(
        route: PostLoginRoutes.modeSelection,
        reason: 'dual customer+provider capability — mode selection required',
        staffResolution: staffResolution,
        userModel: userModel,
      );
    }

    final mode = selectedMode ?? modes.first;
    return resolveForMode(
      userModel,
      mode: mode,
      staffResolution: staffResolution,
    );
  }

  static PostLoginRouteDecision resolveForMode(
    UserModel userModel, {
    required AppUserMode mode,
    StaffRouteResolution? staffResolution,
  }) {
    if (mode == AppUserMode.customer) {
      print('[AuthRoute] mode=customer => customer-home');
      return PostLoginRouteDecision(
        route: PostLoginRoutes.customerHome,
        reason: 'customer mode selected',
        staffResolution: staffResolution,
        userModel: userModel,
        selectedMode: mode,
      );
    }

    if (userModel.needsProviderInterview) {
      print(
        '[AuthRoute] mode=provider interview incomplete => provider-interview',
      );
      return PostLoginRouteDecision(
        route: PostLoginRoutes.providerInterview,
        reason: 'provider mode — interview incomplete',
        staffResolution: staffResolution,
        userModel: userModel,
        selectedMode: mode,
      );
    }

    final pending = userModel.shouldShowProviderPendingScreen;
    print('[AuthRoute] mode=provider pending=$pending => provider-home');
    return PostLoginRouteDecision(
      route: PostLoginRoutes.providerHome,
      reason: pending
          ? 'provider mode — pending review panel'
          : 'provider mode — approved home',
      staffResolution: staffResolution,
      userModel: userModel,
      selectedMode: mode,
    );
  }

  static PostLoginRouteDecision applyRequestedRoute(
    PostLoginRouteDecision fallback, {
    required String requestedRoute,
  }) {
    final path = AppRoutes.normalizePath(requestedRoute);
    if (!AppRoutes.isProtectedRoute(path)) {
      return fallback;
    }

    final user = fallback.userModel;
    if (user == null) return fallback;

    final canonicalMode = effectiveModeForUser(user);
    if (canonicalMode != null &&
        (path == AppRoutes.customerHomeRoute ||
            path == AppRoutes.providerHomeRoute)) {
      return resolveForMode(
        user,
        mode: canonicalMode,
        staffResolution: fallback.staffResolution,
      );
    }

    switch (path) {
      case AppRoutes.customerHomeRoute:
        return resolveForMode(
          user,
          mode: AppUserMode.customer,
          staffResolution: fallback.staffResolution,
        );
      case AppRoutes.providerHomeRoute:
        return resolveForMode(
          user,
          mode: AppUserMode.provider,
          staffResolution: fallback.staffResolution,
        );
      case AppRoutes.providerInterviewRoute:
        return PostLoginRouteDecision(
          route: PostLoginRoutes.providerInterview,
          reason: 'deep-link provider interview',
          staffResolution: fallback.staffResolution,
          userModel: user,
          selectedMode: AppUserMode.provider,
        );
      case AppRoutes.priceResearchRoute:
        return PostLoginRouteDecision(
          route: PostLoginRoutes.priceResearch,
          reason: 'deep-link price research',
          staffResolution: fallback.staffResolution,
          userModel: user,
          selectedMode: AppUserMode.customer,
        );
      case AppRoutes.providerEntryRoute:
        if (user.shouldShowProviderPendingScreen) {
          return PostLoginRouteDecision(
            route: PostLoginRoutes.providerInterview,
            reason: 'deep-link provider entry — interview required',
            staffResolution: fallback.staffResolution,
            userModel: user,
            selectedMode: AppUserMode.provider,
          );
        }
        return resolveForMode(
          user,
          mode: AppUserMode.provider,
          staffResolution: fallback.staffResolution,
        );
      default:
        return fallback;
    }
  }

  static Widget buildHomeWidget(PostLoginRouteDecision decision) {
    switch (decision.route) {
      case AppRoutes.crmDashboardRoute:
        return const CrmDashboardScreen();
      case PostLoginRoutes.modeSelection:
        return ModeSelectionScreen(user: decision.userModel!);
      case PostLoginRoutes.providerInterview:
        return ProviderInterviewScreen(user: decision.userModel!);
      case PostLoginRoutes.providerHome:
        return const ProviderHomeScreen();
      case PostLoginRoutes.customerHome:
        return const HomeScreen();
      case PostLoginRoutes.priceResearch:
        return const CustomerPriceResearchScreen();
      case PostLoginRoutes.onboarding:
        return const OnboardingScreen();
      default:
        return const OnboardingScreen();
    }
  }

  static Future<void> navigateToDecision(
    BuildContext context,
    PostLoginRouteDecision decision,
  ) async {
    if (!context.mounted) return;

    final navigator = Navigator.of(context, rootNavigator: true);
    debugPrint('[PostLoginRoute] final route = ${decision.route}');
    debugPrint('[PostLoginRoute] navigation method = internal');

    final browserPath =
        AppRoutes.decisionRouteToPath(decision.route) ??
        (decision.route.startsWith('/') ? decision.route : null);
    if (browserPath != null) {
      debugPrint('[PostLoginRoute] browser hash sync = $browserPath');
      AppRoutes.replaceBrowserRoute(browserPath);
    }

    switch (decision.route) {
      case AppRoutes.crmDashboardRoute:
        await navigator.pushNamedAndRemoveUntil(
          AppRoutes.crmDashboardRoute,
          (_) => false,
        );
        return;
      case PostLoginRoutes.modeSelection:
      case AppRoutes.roleSelectionRoute:
        await navigator.pushNamedAndRemoveUntil(
          AppRoutes.roleSelectionRoute,
          (_) => false,
        );
        return;
      case PostLoginRoutes.providerInterview:
      case AppRoutes.providerInterviewRoute:
        await navigator.pushNamedAndRemoveUntil(
          AppRoutes.providerInterviewRoute,
          (_) => false,
        );
        return;
      case PostLoginRoutes.providerHome:
      case AppRoutes.providerHomeRoute:
        await navigator.pushNamedAndRemoveUntil(
          AppRoutes.providerHomeRoute,
          (_) => false,
        );
        return;
      case PostLoginRoutes.customerHome:
      case AppRoutes.customerHomeRoute:
        await navigator.pushNamedAndRemoveUntil(
          AppRoutes.customerHomeRoute,
          (_) => false,
        );
        return;
      case PostLoginRoutes.priceResearch:
        await navigator.pushNamedAndRemoveUntil(
          AppRoutes.priceResearchRoute,
          (_) => false,
        );
        return;
      case PostLoginRoutes.onboarding:
      case AppRoutes.onboardingRoute:
        await navigator.pushNamedAndRemoveUntil(
          AppRoutes.onboardingRoute,
          (_) => false,
        );
        return;
      default:
        await navigator.pushAndRemoveUntil(
          MaterialPageRoute(builder: (context) => const OnboardingScreen()),
          (_) => false,
        );
    }
  }
}
