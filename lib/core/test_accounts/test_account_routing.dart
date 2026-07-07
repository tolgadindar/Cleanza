import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../auth/app_mode.dart';
import '../routing/post_login_route_resolver.dart';
import 'test_account_constants.dart';
import '../../models/user_model.dart';
import '../../services/auth_service.dart';

/// Routes seeded simple test accounts away from CRM/staff areas.
class TestAccountRouting {
  TestAccountRouting._();

  static AppUserMode? preferredModeForEmail(String? email) {
    final normalized = email?.trim().toLowerCase();
    if (normalized == TestAccountConstants.customerEmail) {
      return AppUserMode.customer;
    }
    if (normalized == TestAccountConstants.providerEmail ||
        normalized == TestAccountConstants.discoveryEmail) {
      return AppUserMode.provider;
    }
    return null;
  }

  static Future<PostLoginRouteDecision> resolveDecision({
    required User authUser,
    UserModel? userModel,
    AppUserMode? selectedMode,
  }) async {
    final model = userModel ?? await AuthService().getUserById(authUser.uid);
    final mode = selectedMode ?? preferredModeForEmail(authUser.email);
    if (model == null) {
      return const PostLoginRouteDecision(
        route: PostLoginRoutes.onboarding,
        reason: 'test account users/{uid} missing',
      );
    }
    if (mode != null) {
      return PostLoginRouteResolver.resolveForMode(model, mode: mode);
    }
    return PostLoginRouteResolver.resolveNonStaffRoute(
      model,
      selectedMode: mode,
    );
  }

  static Future<void> navigateAfterSignIn(
    BuildContext context, {
    required User authUser,
    AppUserMode? selectedMode,
  }) async {
    await authUser.reload();
    final freshUser = FirebaseAuth.instance.currentUser ?? authUser;
    final decision = await resolveDecision(
      authUser: freshUser,
      selectedMode: selectedMode,
    );
    if (!context.mounted) return;
    await PostLoginRouteResolver.navigateToDecision(context, decision);
  }
}
