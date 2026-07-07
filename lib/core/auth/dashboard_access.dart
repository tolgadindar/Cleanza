import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../models/user_model.dart';
import '../theme/app_theme.dart';

enum DashboardAccessStatus { loading, authorized, unauthorized }

class ProviderDashboardAccess {
  const ProviderDashboardAccess({
    required this.status,
    this.userId,
    this.profile,
  });

  final DashboardAccessStatus status;
  final String? userId;
  final UserModel? profile;

  bool get isLoading => status == DashboardAccessStatus.loading;
  bool get isAuthorized => status == DashboardAccessStatus.authorized;
  bool get canRunQueries => isAuthorized && userId != null && userId!.isNotEmpty;
}

final authReadyProvider = FutureProvider<void>((ref) async {
  await FirebaseAuth.instance.authStateChanges().first;
  final user = FirebaseAuth.instance.currentUser;
  if (user != null) {
    await user.getIdToken(true);
    debugPrint('AUTH_READY uid=${user.uid}');
  }
});

final providerDashboardAccessProvider = Provider<ProviderDashboardAccess>((ref) {
  ref.watch(authReadyProvider);

  final authAsync = ref.watch(currentUserProvider);
  if (authAsync.isLoading) {
    return const ProviderDashboardAccess(status: DashboardAccessStatus.loading);
  }

  if (authAsync.hasError) {
    debugPrint('PROVIDER_STATUS_CHECK_FAILED reason=auth_error');
    return const ProviderDashboardAccess(status: DashboardAccessStatus.unauthorized);
  }

  final authUser = authAsync.valueOrNull;
  if (authUser == null) {
    debugPrint('PROVIDER_STATUS_CHECK_FAILED reason=no_auth_user');
    return const ProviderDashboardAccess(status: DashboardAccessStatus.unauthorized);
  }

  debugPrint('PROVIDER_STATUS_CHECK_STARTED uid=${authUser.uid}');

  final profileAsync = ref.watch(currentUserModelProvider);
  if (profileAsync.isLoading) {
    return ProviderDashboardAccess(
      status: DashboardAccessStatus.loading,
      userId: authUser.uid,
    );
  }

  if (profileAsync.hasError) {
    debugPrint('PROVIDER_STATUS_CHECK_FAILED reason=profile_error uid=${authUser.uid}');
    return ProviderDashboardAccess(
      status: DashboardAccessStatus.unauthorized,
      userId: authUser.uid,
    );
  }

  final profile = profileAsync.valueOrNull;
  if (profile == null) {
    return ProviderDashboardAccess(
      status: DashboardAccessStatus.loading,
      userId: authUser.uid,
    );
  }

  final canAccess = profile.isProviderRole || profile.hasProviderCapability;
  if (canAccess) {
    debugPrint('PROVIDER_STATUS_CHECK_SUCCESS uid=${authUser.uid}');
  } else {
    debugPrint('PROVIDER_STATUS_CHECK_FAILED reason=not_provider uid=${authUser.uid}');
  }

  return ProviderDashboardAccess(
    status: canAccess
        ? DashboardAccessStatus.authorized
        : DashboardAccessStatus.unauthorized,
    userId: authUser.uid,
    profile: profile,
  );
});

bool shouldSkipProviderDashboardQuery(ProviderDashboardAccess access, String queryName) {
  if (access.canRunQueries) return false;
  debugPrint('DASHBOARD_QUERY_SKIPPED_AUTH_NOT_READY query=$queryName');
  return true;
}

void logProviderDashboardQueryStarted(String queryName, String uid) {
  debugPrint('DASHBOARD_QUERY_STARTED query=$queryName uid=$uid');
}

class ProviderDashboardGate extends ConsumerWidget {
  const ProviderDashboardGate({
    super.key,
    required this.child,
    this.unauthorized,
  });

  final Widget child;
  final Widget? unauthorized;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final access = ref.watch(providerDashboardAccessProvider);

    if (access.isLoading) {
      return const Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CircularProgressIndicator(color: AppTheme.accentMustard),
            SizedBox(height: 16),
            Text(
              'Yetkiler kontrol ediliyor...',
              style: TextStyle(color: AppTheme.textCream),
            ),
          ],
        ),
      );
    }

    if (!access.isAuthorized) {
      return unauthorized ??
          const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text(
                'Bu alanı görüntüleme yetkiniz yok.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppTheme.textCream, fontSize: 16),
              ),
            ),
          );
    }

    return child;
  }
}
