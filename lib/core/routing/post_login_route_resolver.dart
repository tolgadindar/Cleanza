import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../models/user_model.dart';
import '../../screens/crm/crm_dashboard_screen.dart';
import '../../screens/home_screen.dart';
import '../../screens/onboarding_screen.dart';
import '../../screens/provider_home_screen.dart';
import '../../screens/provider_interview_screen.dart';
import 'app_routes.dart';
import 'staff_routing.dart';

/// Non-CRM post-login destinations (widgets use MaterialPageRoute without named routes).
class PostLoginRoutes {
  PostLoginRoutes._();

  static const providerInterview = 'provider-interview';
  static const providerHome = 'provider-home';
  static const customerHome = 'customer-home';
  static const roleSelection = 'role-selection';
  static const onboarding = 'onboarding';
  static const login = 'login';
}

/// Centralized post-login routing decision with debug metadata.
class PostLoginRouteDecision {
  const PostLoginRouteDecision({
    required this.route,
    required this.reason,
    this.staffResolution,
    this.userModel,
  });

  final String route;
  final String reason;
  final StaffRouteResolution? staffResolution;
  final UserModel? userModel;

  bool get isCrmDashboard => route == AppRoutes.crmDashboardRoute;

  void logDebug({required String source}) {
    staffResolution?.logDebug(source: source);
    print('[PostLoginRoute][$source] final resolved route: $route');
    print('[PostLoginRoute][$source] reason: $reason');
  }
}

/// Single source of truth for post-login route priority:
/// a) active staff admin/agent/owner => /crm/dashboard
/// b) provider pending/approved/onboarding logic
/// c) customer home
/// d) onboarding / role selection fallback
class PostLoginRouteResolver {
  PostLoginRouteResolver._();

  static Future<PostLoginRouteDecision> resolvePostLoginRoute(
    User user, {
    UserModel? userModel,
    StaffRouteResolution? staffResolution,
  }) async {
    final staff = staffResolution ??
        await StaffRouteResolver.resolveFromServer(
          uid: user.uid,
          email: user.email,
        );

    if (staff.canAccessCrm) {
      return PostLoginRouteDecision(
        route: AppRoutes.crmDashboardRoute,
        reason: staff.accessResult?.reason ??
            'active staff admin/agent/owner => ${AppRoutes.crmDashboardRoute}',
        staffResolution: staff,
        userModel: userModel,
      );
    }

    return resolveNonStaffRoute(
      userModel,
      staffResolution: staff,
    );
  }

  static PostLoginRouteDecision resolveNonStaffRoute(
    UserModel? userModel, {
    StaffRouteResolution? staffResolution,
  }) {
    if (userModel == null) {
      return PostLoginRouteDecision(
        route: PostLoginRoutes.onboarding,
        reason: 'no users/{uid} document — onboarding',
        staffResolution: staffResolution,
      );
    }

    if (userModel.isProviderRole) {
      if (userModel.needsProviderInterview) {
        return PostLoginRouteDecision(
          route: PostLoginRoutes.providerInterview,
          reason: 'provider onboarding interview incomplete',
          staffResolution: staffResolution,
          userModel: userModel,
        );
      }

      final pending = userModel.shouldShowProviderPendingScreen;
      return PostLoginRouteDecision(
        route: PostLoginRoutes.providerHome,
        reason: pending
            ? 'provider pending review (provider home pending panel)'
            : 'approved provider home',
        staffResolution: staffResolution,
        userModel: userModel,
      );
    }

    return PostLoginRouteDecision(
      route: PostLoginRoutes.customerHome,
      reason: 'customer home',
      staffResolution: staffResolution,
      userModel: userModel,
    );
  }

  static Widget buildHomeWidget(PostLoginRouteDecision decision) {
    switch (decision.route) {
      case AppRoutes.crmDashboardRoute:
        return const CrmDashboardScreen();
      case PostLoginRoutes.providerInterview:
        return ProviderInterviewScreen(user: decision.userModel!);
      case PostLoginRoutes.providerHome:
        return const ProviderHomeScreen();
      case PostLoginRoutes.customerHome:
        return const HomeScreen();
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

    switch (decision.route) {
      case AppRoutes.crmDashboardRoute:
        Navigator.pushNamedAndRemoveUntil(
          context,
          AppRoutes.crmDashboardRoute,
          (_) => false,
        );
        return;
      case PostLoginRoutes.providerInterview:
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(
            builder: (context) =>
                ProviderInterviewScreen(user: decision.userModel!),
          ),
          (_) => false,
        );
        return;
      case PostLoginRoutes.providerHome:
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (context) => const ProviderHomeScreen()),
          (_) => false,
        );
        return;
      case PostLoginRoutes.customerHome:
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (context) => const HomeScreen()),
          (_) => false,
        );
        return;
      case PostLoginRoutes.onboarding:
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (context) => const OnboardingScreen()),
          (_) => false,
        );
        return;
      default:
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (context) => const OnboardingScreen()),
          (_) => false,
        );
    }
  }
}
