import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../models/user_model.dart';
import '../../screens/corporate/corporate_workspace_screen.dart';
import '../../screens/crm/crm_dashboard_screen.dart';
import '../../screens/customer/customer_price_research_screen.dart';
import '../../screens/home_screen.dart';
import '../../screens/mode_selection_screen.dart';
import '../../screens/onboarding_screen.dart';
import '../../screens/provider_discovery_home_screen.dart';
import '../../screens/provider_home_screen.dart';
import '../../screens/provider_interview_screen.dart';
import '../../screens/role_route_feedback_screen.dart';
import '../../screens/teams/team_workspace_screen.dart';
import '../auth/app_mode.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_registry.dart';
import '../super_test/strict_super_test_canonical_state.dart';
import '../test_accounts/test_account_constants.dart';
import 'app_routes.dart';
import 'canonical_post_auth_resolver.dart';
import 'staff_routing.dart';

class PostLoginRoutes {
  PostLoginRoutes._();

  static const crmDashboard = AppRoutes.crmDashboardRoute;
  static const modeSelection = AppRoutes.roleSelectionRoute;
  static const customerHome = AppRoutes.customerHomeRoute;
  static const providerHome = AppRoutes.providerHomeRoute;
  static const discoveryHome = AppRoutes.discoveryHomeRoute;
  static const corporateHome = AppRoutes.corporateHomeRoute;
  static const teamWorkspace = AppRoutes.teamWorkspaceRoute;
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
    this.actorRole,
    this.shellHint,
    this.requestedDeepLink,
  });

  final String route;
  final String reason;
  final StaffRouteResolution? staffResolution;
  final UserModel? userModel;
  final AppUserMode? selectedMode;
  final CanonicalActorRole? actorRole;
  final PostAuthShellHint? shellHint;
  final String? requestedDeepLink;

  bool get isCrmDashboard => route == AppRoutes.crmDashboardRoute;

  void logDebug({required String source}) {
    if (staffResolution?.readSource == 'skipped') {
      return;
    }
    staffResolution?.logDebug(source: source);
    debugPrint(
      '[PostLoginRoute][$source] actor=${actorRole?.storageKey ?? 'null'} '
      'selectedMode=${selectedMode?.name ?? 'null'} route=$route '
      'deepLink=${requestedDeepLink ?? 'null'}',
    );
    debugPrint('[PostLoginRoute][$source] reason: $reason');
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
    return CanonicalPostAuthResolver.effectiveSessionMode(
      userModel,
      sessionMode: sessionMode,
    );
  }

  static String? canonicalHomeRouteForStrictSuperTest(UserModel? userModel) {
    final persona = strictSuperTestPersona(userModel);
    if (persona == null) return null;
    return SuperTestPersonaRegistry.routePathFor(persona);
  }

  static bool shouldReconcileCanonicalHomeRoute(
    UserModel? userModel, {
    required String requestedRoute,
    required PostLoginRouteDecision decision,
  }) {
    final canonicalRoute = canonicalHomeRouteForStrictSuperTest(userModel);
    if (canonicalRoute == null) return false;
    final requested = AppRoutes.normalizePath(requestedRoute);
    if (requested == canonicalRoute) return false;
    if (decision.route != canonicalRoute) return false;
    return requested == AppRoutes.customerHomeRoute ||
        requested == AppRoutes.providerHomeRoute ||
        requested == AppRoutes.discoveryHomeRoute ||
        requested == AppRoutes.teamWorkspaceRoute ||
        requested == AppRoutes.corporateHomeRoute;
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
        if (user.email == TestAccountConstants.discoveryEmail) {
          return PostLoginRouteDecision(
            route: PostLoginRoutes.discoveryHome,
            reason: 'matrix discovery operator account',
            staffResolution: staff,
            userModel: userModel,
            selectedMode: AppUserMode.provider,
            actorRole: CanonicalActorRole.discoveryOperator,
          );
        }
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
    String? requestedRoute,
  }) {
    // CanonicalPostAuthResolver.resolveNonStaff picks the home route from the
    // fixed-priority actor role (provider outranks customer for any
    // dual-capability account) and never consults the session mode — by
    // design, real dual-role users are routed through the explicit
    // mode-selection screen instead. Matrix sandbox accounts skip that
    // screen entirely (shouldSkipModeSelection), so on a full page reload —
    // where the in-memory selected mode is gone — they always fell back to
    // the provider home even if the user had switched to customer mode.
    // Route matrix accounts by their restored session mode directly, the
    // same way an explicit mode switch already does via resolveForMode.
    if (userModel != null &&
        TestAccountConstants.isMatrixEmail(userModel.email) &&
        userModel.email != TestAccountConstants.discoveryEmail) {
      final mode = CanonicalPostAuthResolver.effectiveSessionMode(
        userModel,
        sessionMode: selectedMode,
      );
      if (mode != null) {
        var decision = resolveForMode(
          userModel,
          mode: mode,
          staffResolution: staffResolution,
        );
        final requested = requestedRoute?.trim();
        if (requested != null && requested.isNotEmpty) {
          decision = applyRequestedRoute(decision, requestedRoute: requested);
        }
        return decision;
      }
    }

    return CanonicalPostAuthResolver.resolveNonStaff(
      userModel: userModel,
      staffResolution: staffResolution,
      selectedMode: selectedMode,
      requestedRoute: requestedRoute,
    );
  }

  static PostLoginRouteDecision resolveForMode(
    UserModel userModel, {
    required AppUserMode mode,
    StaffRouteResolution? staffResolution,
  }) {
    final actor = CanonicalPostAuthResolver.resolveActorRole(userModel);
    if (mode == AppUserMode.corporate ||
        actor == CanonicalActorRole.corporateCustomer) {
      return PostLoginRouteDecision(
        route: PostLoginRoutes.corporateHome,
        reason: 'corporate mode selected',
        staffResolution: staffResolution,
        userModel: userModel,
        selectedMode: AppUserMode.corporate,
        actorRole: CanonicalActorRole.corporateCustomer,
      );
    }

    if (mode == AppUserMode.customer || actor == CanonicalActorRole.customer) {
      return PostLoginRouteDecision(
        route: PostLoginRoutes.customerHome,
        reason: 'customer mode selected',
        staffResolution: staffResolution,
        userModel: userModel,
        selectedMode: AppUserMode.customer,
        actorRole: CanonicalActorRole.customer,
      );
    }

    if (actor == CanonicalActorRole.discoveryOperator) {
      return PostLoginRouteDecision(
        route: PostLoginRoutes.discoveryHome,
        reason: 'discovery operator home',
        staffResolution: staffResolution,
        userModel: userModel,
        selectedMode: AppUserMode.provider,
        actorRole: actor,
      );
    }

    if (actor == CanonicalActorRole.teamLeader ||
        actor == CanonicalActorRole.teamMember) {
      return PostLoginRouteDecision(
        route: PostLoginRoutes.teamWorkspace,
        reason: 'team workspace',
        staffResolution: staffResolution,
        userModel: userModel,
        selectedMode: mode,
        actorRole: actor,
      );
    }

    if (userModel.needsProviderInterview) {
      return PostLoginRouteDecision(
        route: PostLoginRoutes.providerInterview,
        reason: 'provider mode — interview incomplete',
        staffResolution: staffResolution,
        userModel: userModel,
        selectedMode: AppUserMode.provider,
        actorRole: actor,
      );
    }

    return PostLoginRouteDecision(
      route: PostLoginRoutes.providerHome,
      reason: userModel.shouldShowProviderPendingScreen
          ? 'provider mode — pending review panel'
          : 'provider mode — approved home',
      staffResolution: staffResolution,
      userModel: userModel,
      selectedMode: AppUserMode.provider,
      actorRole: actor ?? CanonicalActorRole.standardProvider,
    );
  }

  static PostLoginRouteDecision applyRequestedRoute(
    PostLoginRouteDecision fallback, {
    required String requestedRoute,
  }) {
    final path = AppRoutes.normalizePath(requestedRoute);
    // A signed-in customer may arrive from the public corporate landing.
    // Corporate workspace access is intentionally available to every
    // authenticated identity; membership inside the corporate shell decides
    // onboarding versus organization selection. Do not bounce this intent
    // back to the customer/provider mode picker.
    if (path == AppRoutes.corporateEntryRoute && fallback.userModel != null) {
      return resolveForMode(
        fallback.userModel!,
        mode: AppUserMode.corporate,
        staffResolution: fallback.staffResolution,
      );
    }
    // The public customer CTA is also valid for an already-authenticated
    // dual-role user. Preserve the customer's intent and open the canonical
    // nested job-create flow instead of returning to mode selection.
    if (path == AppRoutes.guestJobStartRoute && fallback.userModel != null) {
      final customerDecision = resolveForMode(
        fallback.userModel!,
        mode: AppUserMode.customer,
        staffResolution: fallback.staffResolution,
      );
      return CanonicalPostAuthResolver.applyRequestedRoute(
        customerDecision,
        requestedRoute: AppRoutes.jobCreateRoute,
      );
    }
    if (!AppRoutes.isProtectedRoute(path)) return fallback;

    if (path == AppRoutes.crmRootRoute || path == AppRoutes.crmDashboardRoute) {
      if (fallback.staffResolution?.canAccessCrm == true) {
        return PostLoginRouteDecision(
          route: AppRoutes.crmDashboardRoute,
          reason: 'deep-link CRM dashboard (active staff)',
          staffResolution: fallback.staffResolution,
          userModel: fallback.userModel,
        );
      }
      return fallback;
    }

    return CanonicalPostAuthResolver.applyRequestedRoute(
      fallback,
      requestedRoute: requestedRoute,
    );
  }

  static bool _routeNameIsCrmAuthGate(String? routeName) {
    if (routeName == null || routeName.isEmpty) return false;
    final path = AppRoutes.normalizePath(routeName);
    return path == AppRoutes.crmDashboardRoute ||
        path == AppRoutes.crmRootRoute;
  }

  static Future<void> _navigateToCrmDashboard(NavigatorState navigator) async {
    AppRoutes.replaceBrowserRoute(AppRoutes.crmDashboardRoute);
    while (navigator.canPop()) {
      navigator.pop();
    }
    final currentName = ModalRoute.of(navigator.context)?.settings.name;
    if (_routeNameIsCrmAuthGate(currentName)) return;
    await navigator.pushReplacementNamed(AppRoutes.crmDashboardRoute);
  }

  static Widget buildHomeWidget(PostLoginRouteDecision decision) {
    final hint = decision.shellHint;
    switch (decision.route) {
      case AppRoutes.crmDashboardRoute:
        return const CrmDashboardScreen();
      case PostLoginRoutes.modeSelection:
        return ModeSelectionScreen(user: decision.userModel!);
      case PostLoginRoutes.providerInterview:
        return ProviderInterviewScreen(user: decision.userModel!);
      case PostLoginRoutes.providerHome:
        return ProviderHomeScreen(
          emphasizeBadged:
              decision.actorRole == CanonicalActorRole.badgedProvider,
        );
      case PostLoginRoutes.discoveryHome:
        return ProviderDiscoveryHomeScreen(
          initialTabId: hint?.initialDestinationId,
        );
      case PostLoginRoutes.teamWorkspace:
        return const TeamWorkspaceScreen();
      case PostLoginRoutes.corporateHome:
        return const CorporateWorkspaceScreen();
      case PostLoginRoutes.customerHome:
        return HomeScreen(initialDestinationId: hint?.initialDestinationId);
      case PostLoginRoutes.priceResearch:
        return const CustomerPriceResearchScreen();
      case AppRoutes.accessDeniedRoute:
        return RoleRouteFeedbackScreen.accessDenied(
          detail: decision.requestedDeepLink == null
              ? null
              : 'İstenen rota: ${decision.requestedDeepLink}',
        );
      case AppRoutes.accountInactiveRoute:
        return RoleRouteFeedbackScreen.accountInactive();
      case AppRoutes.notFoundRoute:
        return RoleRouteFeedbackScreen.notFound();
      case PostLoginRoutes.onboarding:
        return const OnboardingScreen();
      default:
        return RoleRouteFeedbackScreen.notFound();
    }
  }

  static Future<void> navigateToDecision(
    BuildContext context,
    PostLoginRouteDecision decision,
  ) async {
    if (!context.mounted) return;

    final navigator = Navigator.of(context, rootNavigator: true);
    final browserPath =
        AppRoutes.decisionRouteToPath(decision.route) ??
        (decision.route.startsWith('/') ? decision.route : null);
    if (browserPath != null) {
      AppRoutes.replaceBrowserRoute(browserPath);
    }

    Future<void> pushNamed(String route) {
      return navigator.pushNamedAndRemoveUntil(route, (_) => false);
    }

    switch (decision.route) {
      case AppRoutes.crmDashboardRoute:
      case AppRoutes.crmRootRoute:
        await _navigateToCrmDashboard(navigator);
        return;
      case PostLoginRoutes.modeSelection:
        await pushNamed(AppRoutes.roleSelectionRoute);
        return;
      case PostLoginRoutes.providerInterview:
        await pushNamed(AppRoutes.providerInterviewRoute);
        return;
      case PostLoginRoutes.providerHome:
        await pushNamed(AppRoutes.providerHomeRoute);
        return;
      case PostLoginRoutes.discoveryHome:
        await pushNamed(AppRoutes.discoveryHomeRoute);
        return;
      case PostLoginRoutes.teamWorkspace:
        await pushNamed(AppRoutes.teamWorkspaceRoute);
        return;
      case PostLoginRoutes.corporateHome:
        await pushNamed(AppRoutes.corporateHomeRoute);
        return;
      case PostLoginRoutes.customerHome:
        await pushNamed(AppRoutes.customerHomeRoute);
        return;
      case PostLoginRoutes.priceResearch:
        await pushNamed(AppRoutes.priceResearchRoute);
        return;
      case PostLoginRoutes.onboarding:
        await pushNamed(AppRoutes.onboardingRoute);
        return;
      case AppRoutes.accessDeniedRoute:
      case AppRoutes.accountInactiveRoute:
      case AppRoutes.notFoundRoute:
        await navigator.pushAndRemoveUntil(
          MaterialPageRoute(
            settings: RouteSettings(name: decision.route),
            builder: (_) => buildHomeWidget(decision),
          ),
          (_) => false,
        );
        return;
      default:
        await navigator.pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => buildHomeWidget(decision)),
          (_) => false,
        );
    }
  }
}
