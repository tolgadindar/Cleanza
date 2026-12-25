import '../../models/user_model.dart';
import '../auth/app_mode.dart';
import '../roles/cleanza_roles.dart';
import '../roles/role_resolution_service.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/strict_super_test_canonical_state.dart';
import '../test_accounts/test_account_constants.dart';
import 'app_routes.dart';
import 'post_login_route_resolver.dart';
import 'staff_routing.dart';

/// Canonical production role keys resolved from profile — never from UI alone.
enum CanonicalActorRole {
  customer,
  standardProvider,
  badgedProvider,
  discoveryOperator,
  teamLeader,
  teamMember,
  corporateCustomer,
}

extension CanonicalActorRoleX on CanonicalActorRole {
  String get storageKey {
    switch (this) {
      case CanonicalActorRole.customer:
        return CleanzaRoles.customer;
      case CanonicalActorRole.standardProvider:
        return CleanzaRoles.providerNormal;
      case CanonicalActorRole.badgedProvider:
        return CleanzaRoles.providerBadged;
      case CanonicalActorRole.discoveryOperator:
        return CleanzaRoles.discoveryOperator;
      case CanonicalActorRole.teamLeader:
        return CleanzaRoles.teamLeader;
      case CanonicalActorRole.teamMember:
        return CleanzaRoles.teamMember;
      case CanonicalActorRole.corporateCustomer:
        return CleanzaRoles.corporateRequester;
    }
  }

  String get homeRoute {
    switch (this) {
      case CanonicalActorRole.customer:
        return AppRoutes.customerHomeRoute;
      case CanonicalActorRole.standardProvider:
      case CanonicalActorRole.badgedProvider:
        return AppRoutes.providerHomeRoute;
      case CanonicalActorRole.discoveryOperator:
        return AppRoutes.discoveryHomeRoute;
      case CanonicalActorRole.teamLeader:
      case CanonicalActorRole.teamMember:
        return AppRoutes.teamWorkspaceRoute;
      case CanonicalActorRole.corporateCustomer:
        return AppRoutes.corporateHomeRoute;
    }
  }

  AppUserMode? get sessionMode {
    switch (this) {
      case CanonicalActorRole.customer:
        return AppUserMode.customer;
      case CanonicalActorRole.standardProvider:
      case CanonicalActorRole.badgedProvider:
      case CanonicalActorRole.discoveryOperator:
        return AppUserMode.provider;
      case CanonicalActorRole.corporateCustomer:
        return AppUserMode.corporate;
      case CanonicalActorRole.teamLeader:
      case CanonicalActorRole.teamMember:
        return null;
    }
  }
}

/// Shell navigation hints for deep links inside role homes.
class PostAuthShellHint {
  const PostAuthShellHint({this.initialDestinationId, this.openNestedOnStart});

  final String? initialDestinationId;
  final WorkspaceNestedOpenHint? openNestedOnStart;
}

class WorkspaceNestedOpenHint {
  const WorkspaceNestedOpenHint({required this.route});

  final String route;
}

/// Unified post-auth role resolution — single source for all actor dashboards.
class CanonicalPostAuthResolver {
  CanonicalPostAuthResolver._();

  static CanonicalActorRole? resolveActorRole(UserModel? userModel) {
    if (userModel == null) return null;

    final strictPersona = StrictSuperTestCanonicalState.personaFor(userModel);
    if (strictPersona != null) {
      return _fromSuperTestPersona(strictPersona);
    }

    final resolved = RoleResolutionService.resolve(userModel);
    final primary = (userModel.primaryRole ?? resolved.primaryRole).trim();

    if (_isTeamLeaderRole(primary) ||
        userModel.roles?.any(_isTeamLeaderRole) == true) {
      return CanonicalActorRole.teamLeader;
    }
    if (_isTeamMemberRole(primary) ||
        userModel.roles?.any(_isTeamMemberRole) == true) {
      return CanonicalActorRole.teamMember;
    }
    if (primary == CleanzaRoles.corporateRequester ||
        userModel.roles?.contains(CleanzaRoles.corporateRequester) == true) {
      return CanonicalActorRole.corporateCustomer;
    }
    if (userModel.isDiscoveryOperatorRole ||
        CleanzaRoles.isDiscoveryOperatorRole(primary) ||
        userModel.roles?.any(CleanzaRoles.isDiscoveryOperatorRole) == true) {
      return CanonicalActorRole.discoveryOperator;
    }
    if (primary == CleanzaRoles.providerBadged ||
        userModel.roles?.contains(CleanzaRoles.providerBadged) == true ||
        UserModel.parseBool(userModel.isBadged) == true ||
        userModel.resolvedProviderRoleKey == CleanzaRoles.providerBadged) {
      return CanonicalActorRole.badgedProvider;
    }
    if (userModel.hasProviderCapability || userModel.isProvider == true) {
      return CanonicalActorRole.standardProvider;
    }
    if (userModel.isCustomer == true || userModel.userType == 'customer') {
      return CanonicalActorRole.customer;
    }
    return CanonicalActorRole.customer;
  }

  static CanonicalActorRole? _fromSuperTestPersona(SuperTestPersona persona) {
    switch (SuperTestPersonaX.canonicalize(persona)) {
      case SuperTestPersona.customer:
        return CanonicalActorRole.customer;
      case SuperTestPersona.corporateRequester:
        return CanonicalActorRole.corporateCustomer;
      case SuperTestPersona.providerNormal:
      case SuperTestPersona.providerEmergency:
      case SuperTestPersona.providerPestControl:
      case SuperTestPersona.providerPeriodicSpecialist:
        return CanonicalActorRole.standardProvider;
      case SuperTestPersona.providerBadged:
        return CanonicalActorRole.badgedProvider;
      case SuperTestPersona.discoveryOperator:
        return CanonicalActorRole.discoveryOperator;
      case SuperTestPersona.teamLeader:
      case SuperTestPersona.teamOwner:
      case SuperTestPersona.teamManager:
        return CanonicalActorRole.teamLeader;
      case SuperTestPersona.teamMember:
        return CanonicalActorRole.teamMember;
    }
  }

  static String homeRouteFor(UserModel? userModel) {
    return resolveActorRole(userModel)?.homeRoute ??
        AppRoutes.customerHomeRoute;
  }

  static AppUserMode? effectiveSessionMode(
    UserModel? userModel, {
    AppUserMode? sessionMode,
  }) {
    final strictPersona = StrictSuperTestCanonicalState.personaFor(userModel);
    if (strictPersona != null) {
      final actor = _fromSuperTestPersona(strictPersona);
      return actor?.sessionMode ?? sessionMode;
    }
    return sessionMode;
  }

  static bool shouldSkipModeSelection(
    UserModel? userModel, {
    AppUserMode? selectedMode,
  }) {
    if (userModel == null) return false;
    if (StrictSuperTestCanonicalState.personaFor(userModel) != null) {
      return true;
    }
    final actor = resolveActorRole(userModel);
    if (actor == CanonicalActorRole.teamLeader ||
        actor == CanonicalActorRole.teamMember ||
        actor == CanonicalActorRole.corporateCustomer ||
        actor == CanonicalActorRole.discoveryOperator) {
      return true;
    }
    if (selectedMode != null) return true;
    if (TestAccountConstants.isMatrixEmail(userModel.email)) return true;
    return false;
  }

  static PostAuthShellHint? shellHintForRoute(String route) {
    switch (AppRoutes.normalizePath(route)) {
      case AppRoutes.messagesRoute:
        return const PostAuthShellHint(initialDestinationId: 'messages');
      case AppRoutes.notificationsRoute:
        return const PostAuthShellHint(initialDestinationId: 'notifications');
      case AppRoutes.profileRoute:
      case AppRoutes.accountSettingsRoute:
      case AppRoutes.settingsRoute:
        return const PostAuthShellHint(initialDestinationId: 'account');
      case AppRoutes.jobCreateRoute:
        return const PostAuthShellHint(
          initialDestinationId: 'home',
          openNestedOnStart: WorkspaceNestedOpenHint(route: 'job_create'),
        );
      case AppRoutes.jobsRoute:
        return const PostAuthShellHint(initialDestinationId: 'active_job');
      case AppRoutes.addressesRoute:
        return const PostAuthShellHint(
          openNestedOnStart: WorkspaceNestedOpenHint(route: 'addresses'),
        );
      default:
        return null;
    }
  }

  static bool canAccessRoute(
    UserModel user,
    String route, {
    AppUserMode? selectedMode,
  }) {
    final path = AppRoutes.normalizePath(route);
    final actor = resolveActorRole(user);
    if (actor == null) return false;

    if (AppRoutes.isCrmRoute(path)) return false;

    switch (path) {
      case AppRoutes.customerHomeRoute:
      case AppRoutes.priceResearchRoute:
      case AppRoutes.jobCreateRoute:
      case AppRoutes.jobsRoute:
      case AppRoutes.messagesRoute:
      case AppRoutes.offersRoute:
      case AppRoutes.notificationsRoute:
      case AppRoutes.addressesRoute:
      case AppRoutes.profileRoute:
      case AppRoutes.settingsRoute:
      case AppRoutes.accountSettingsRoute:
        return selectedMode == AppUserMode.customer ||
            actor == CanonicalActorRole.customer ||
            actor == CanonicalActorRole.corporateCustomer;
      case AppRoutes.providerHomeRoute:
      case AppRoutes.providerEntryRoute:
        return actor == CanonicalActorRole.standardProvider ||
            actor == CanonicalActorRole.badgedProvider;
      case AppRoutes.discoveryHomeRoute:
        return actor == CanonicalActorRole.discoveryOperator;
      case AppRoutes.teamWorkspaceRoute:
        return actor == CanonicalActorRole.teamLeader ||
            actor == CanonicalActorRole.teamMember;
      case AppRoutes.corporateHomeRoute:
        return actor == CanonicalActorRole.corporateCustomer;
      case AppRoutes.providerInterviewRoute:
        return user.needsProviderInterview;
      default:
        if (path.startsWith('/provider/')) {
          return actor == CanonicalActorRole.standardProvider ||
              actor == CanonicalActorRole.badgedProvider ||
              actor == CanonicalActorRole.discoveryOperator;
        }
        if (path.startsWith('/team/')) {
          return actor == CanonicalActorRole.teamLeader ||
              actor == CanonicalActorRole.teamMember;
        }
        if (path.startsWith('/corporate/')) {
          return actor == CanonicalActorRole.corporateCustomer;
        }
        if (path.startsWith('/discovery/')) {
          return actor == CanonicalActorRole.discoveryOperator;
        }
        return AppRoutes.isProtectedRoute(path);
    }
  }

  static PostLoginRouteDecision resolveNonStaff({
    required UserModel? userModel,
    StaffRouteResolution? staffResolution,
    AppUserMode? selectedMode,
    String? requestedRoute,
  }) {
    if (userModel == null) {
      return PostLoginRouteDecision(
        route: AppRoutes.onboardingRoute,
        reason: 'no users/{uid} document — onboarding',
        staffResolution: staffResolution,
      );
    }

    if (!userModel.resolvedIsActive) {
      return PostLoginRouteDecision(
        route: AppRoutes.accountInactiveRoute,
        reason: 'account inactive or suspended',
        staffResolution: staffResolution,
        userModel: userModel,
      );
    }

    final actor = resolveActorRole(userModel);
    final effectiveMode = effectiveSessionMode(
      userModel,
      sessionMode: selectedMode,
    );

    if (actor == CanonicalActorRole.standardProvider ||
        actor == CanonicalActorRole.badgedProvider) {
      if (userModel.needsProviderInterview) {
        return PostLoginRouteDecision(
          route: AppRoutes.providerInterviewRoute,
          reason: 'provider interview incomplete',
          staffResolution: staffResolution,
          userModel: userModel,
          selectedMode: AppUserMode.provider,
          actorRole: actor,
        );
      }
      if (userModel.shouldShowProviderPendingScreen) {
        return PostLoginRouteDecision(
          route: AppRoutes.providerHomeRoute,
          reason: 'provider pending review panel',
          staffResolution: staffResolution,
          userModel: userModel,
          selectedMode: AppUserMode.provider,
          actorRole: actor,
        );
      }
    }

    if (!shouldSkipModeSelection(userModel, selectedMode: effectiveMode) &&
        AppModeResolver.hasDualMode(userModel) &&
        effectiveMode == null) {
      return PostLoginRouteDecision(
        route: AppRoutes.roleSelectionRoute,
        reason: 'dual customer+provider capability — mode selection required',
        staffResolution: staffResolution,
        userModel: userModel,
      );
    }

    final homeRoute = actor?.homeRoute ?? AppRoutes.customerHomeRoute;
    var decision = PostLoginRouteDecision(
      route: homeRoute,
      reason: 'canonical actor ${actor?.storageKey ?? 'customer'} home',
      staffResolution: staffResolution,
      userModel: userModel,
      selectedMode: effectiveMode,
      actorRole: actor,
    );

    final requested = requestedRoute?.trim();
    if (requested != null && requested.isNotEmpty) {
      decision = applyRequestedRoute(decision, requestedRoute: requested);
    }
    return decision;
  }

  static PostLoginRouteDecision applyRequestedRoute(
    PostLoginRouteDecision fallback, {
    required String requestedRoute,
  }) {
    final path = AppRoutes.normalizePath(requestedRoute);
    if (!AppRoutes.isProtectedRoute(path)) return fallback;

    final user = fallback.userModel;
    if (user == null) return fallback;

    // An unfinished usta application stays open: the app-bar logo or a reload
    // of the usta home must not skip past its missing fields.
    if (fallback.route == AppRoutes.providerInterviewRoute &&
        path == AppRoutes.providerHomeRoute) {
      return fallback;
    }

    final strictPersona = StrictSuperTestCanonicalState.personaFor(user);

    if (strictPersona == null &&
        _isPrimaryHomeRoute(path) &&
        _userMayOpenHomeRoute(user, path, fallback.selectedMode)) {
      return PostLoginRouteDecision(
        route: path,
        reason: 'dual-mode home deep-link $path',
        staffResolution: fallback.staffResolution,
        userModel: user,
        selectedMode: fallback.selectedMode,
        actorRole: fallback.actorRole,
      );
    }

    final canonicalHome = homeRouteFor(user);
    if (_isPrimaryHomeRoute(path) && path != canonicalHome) {
      final strict = strictPersona != null;
      final mayUseDualHome =
          !strict && _userMayOpenHomeRoute(user, path, fallback.selectedMode);
      if (strict || !mayUseDualHome) {
        final actor = resolveActorRole(user);
        return PostLoginRouteDecision(
          route: canonicalHome,
          reason: 'canonical home reconciliation for $path',
          staffResolution: fallback.staffResolution,
          userModel: user,
          selectedMode: actor?.sessionMode ?? fallback.selectedMode,
          actorRole: actor,
          requestedDeepLink: path,
        );
      }
    }

    if (!canAccessRoute(user, path, selectedMode: fallback.selectedMode)) {
      return PostLoginRouteDecision(
        route: AppRoutes.accessDeniedRoute,
        reason: 'unauthorized deep link $path',
        staffResolution: fallback.staffResolution,
        userModel: user,
        selectedMode: fallback.selectedMode,
        actorRole: fallback.actorRole,
        requestedDeepLink: path,
      );
    }

    if (path == AppRoutes.priceResearchRoute) {
      return PostLoginRouteDecision(
        route: AppRoutes.priceResearchRoute,
        reason: 'deep-link price research',
        staffResolution: fallback.staffResolution,
        userModel: user,
        selectedMode: AppUserMode.customer,
        actorRole: CanonicalActorRole.customer,
      );
    }

    if (path == AppRoutes.providerEntryRoute) {
      if (user.needsProviderInterview) {
        return PostLoginRouteDecision(
          route: AppRoutes.providerInterviewRoute,
          reason: 'deep-link provider entry — interview required',
          staffResolution: fallback.staffResolution,
          userModel: user,
          selectedMode: AppUserMode.provider,
          actorRole: fallback.actorRole,
        );
      }
      return PostLoginRouteDecision(
        route: AppRoutes.providerHomeRoute,
        reason: 'deep-link provider entry',
        staffResolution: fallback.staffResolution,
        userModel: user,
        selectedMode: AppUserMode.provider,
        actorRole: fallback.actorRole,
      );
    }

    final shellHint = shellHintForRoute(path);
    if (shellHint != null) {
      final shellHome = _isPrimaryHomeRoute(fallback.route)
          ? fallback.route
          : homeRouteFor(user);
      return PostLoginRouteDecision(
        route: shellHome,
        reason: 'deep-link shell $path',
        staffResolution: fallback.staffResolution,
        userModel: user,
        selectedMode: fallback.selectedMode,
        actorRole: fallback.actorRole,
        shellHint: shellHint,
        requestedDeepLink: path,
      );
    }

    if (path == AppRoutes.customerHomeRoute ||
        path == AppRoutes.providerHomeRoute ||
        path == AppRoutes.discoveryHomeRoute ||
        path == AppRoutes.teamWorkspaceRoute ||
        path == AppRoutes.corporateHomeRoute ||
        path == AppRoutes.providerInterviewRoute) {
      return PostLoginRouteDecision(
        route: path,
        reason: 'deep-link $path',
        staffResolution: fallback.staffResolution,
        userModel: user,
        selectedMode: fallback.selectedMode,
        actorRole: fallback.actorRole,
      );
    }

    return fallback;
  }

  static bool _isPrimaryHomeRoute(String path) {
    return path == AppRoutes.customerHomeRoute ||
        path == AppRoutes.providerHomeRoute ||
        path == AppRoutes.discoveryHomeRoute ||
        path == AppRoutes.teamWorkspaceRoute ||
        path == AppRoutes.corporateHomeRoute;
  }

  static bool _userMayOpenHomeRoute(
    UserModel user,
    String path,
    AppUserMode? selectedMode,
  ) {
    switch (path) {
      case AppRoutes.customerHomeRoute:
        return selectedMode == AppUserMode.customer ||
            (user.isCustomer == true && selectedMode != AppUserMode.provider);
      case AppRoutes.providerHomeRoute:
        return selectedMode == AppUserMode.provider &&
            user.hasProviderCapability;
      case AppRoutes.corporateHomeRoute:
        return selectedMode == AppUserMode.corporate;
      default:
        return false;
    }
  }

  static bool _isTeamLeaderRole(String? raw) {
    final id = CleanzaRoles.canonicalize(raw);
    return id == CleanzaRoles.teamLeader ||
        id == CleanzaRoles.teamOwner ||
        id == CleanzaRoles.teamManager;
  }

  static bool _isTeamMemberRole(String? raw) {
    return CleanzaRoles.canonicalize(raw) == CleanzaRoles.teamMember;
  }
}
