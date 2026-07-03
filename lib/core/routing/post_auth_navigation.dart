import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';
import '../auth/app_mode.dart';
import 'post_login_route_resolver.dart';

/// Resolves post-login / post-register destination with staff-first priority.
class PostAuthNavigation {
  PostAuthNavigation._();

  static Future<void> navigateAfterAuth(
    BuildContext context,
    WidgetRef ref,
    UserModel userModel,
  ) async {
    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null) {
      print('[PostLoginRoute][PostAuthNavigation] no authenticated user after sign-in');
      return;
    }

    ref.read(selectedAppModeProvider.notifier).state = null;

    final selectedMode = ref.read(selectedAppModeProvider);
    final decision = await PostLoginRouteResolver.resolvePostLoginRoute(
      authUser,
      userModel: userModel,
      selectedMode: selectedMode,
    );
    decision.logDebug(source: 'PostAuthNavigation');

    if (!context.mounted) return;
    await PostLoginRouteResolver.navigateToDecision(context, decision);
  }
}
