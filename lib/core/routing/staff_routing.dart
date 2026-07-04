import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../crm/crm_staff_access.dart';
import '../debug/crm_firebase_debug_info.dart';
import '../firebase/firestore_bootstrap.dart';
import '../../models/staff_model.dart';
import 'app_routes.dart';

/// Result of staff/{uid} lookup used for routing decisions.
class StaffRouteResolution {
  const StaffRouteResolution({
    required this.uid,
    this.email,
    required this.staffDocPath,
    required this.staffDocExists,
    this.staffDocData,
    this.staff,
    required this.isStaff,
    required this.canAccessCrm,
    required this.finalRoute,
    this.isFromCache,
    this.readSource = 'server',
    this.firestoreErrorCode,
    this.firestoreErrorMessage,
    this.accessResult,
  });

  final String uid;
  final String? email;
  final String staffDocPath;
  final bool staffDocExists;
  final Map<String, dynamic>? staffDocData;
  final StaffModel? staff;
  final bool isStaff;
  final bool canAccessCrm;
  final String finalRoute;
  final bool? isFromCache;
  final String readSource;
  final String? firestoreErrorCode;
  final String? firestoreErrorMessage;
  final CrmStaffAccessResult? accessResult;

  factory StaffRouteResolution.notAuthenticated() {
    return const StaffRouteResolution(
      uid: '',
      staffDocPath: 'staff/<no-auth-uid>',
      staffDocExists: false,
      isStaff: false,
      canAccessCrm: false,
      finalRoute: 'onboarding',
      readSource: 'none',
    );
  }

  factory StaffRouteResolution.fromAccessResult(CrmStaffAccessResult result) {
    if (result.authUser == null) {
      return StaffRouteResolution.notAuthenticated();
    }

    final authUser = result.authUser!;
    final diagnostics = result.diagnostics;
    final uidRead = diagnostics?.uidRead;

    return StaffRouteResolution(
      uid: authUser.uid,
      email: authUser.email,
      staffDocPath: uidRead?.staffPath ?? 'staff/${authUser.uid}',
      staffDocExists: uidRead?.exists ?? false,
      staffDocData: uidRead?.data,
      staff: result.staff,
      isStaff: result.staff?.isActive == true,
      canAccessCrm: result.canAccessCrm,
      finalRoute: result.canAccessCrm ? AppRoutes.crmDashboardRoute : 'denied',
      isFromCache: uidRead?.isFromCache,
      readSource: 'server',
      firestoreErrorCode: uidRead?.errorCode ?? result.writeErrorCode,
      firestoreErrorMessage: uidRead?.errorMessage ?? result.writeErrorMessage,
      accessResult: result,
    );
  }

  void logDebug({required String source}) {
    final firebase = CrmFirebaseDebugInfo.fromCurrentApp();
    firebase.logToConsole(source: source);
    print('[StaffRouting][$source] currentUser.uid: ${uid.isEmpty ? 'null' : uid}');
    print('[StaffRouting][$source] currentUser.email: ${email ?? 'null'}');
    print('[StaffRouting][$source] staff doc path: $staffDocPath');
    print('[StaffRouting][$source] read source: $readSource');
    print('[StaffRouting][$source] snapshot.metadata.isFromCache: $isFromCache');
    print('[StaffRouting][$source] staff doc exists: $staffDocExists');
    print('[StaffRouting][$source] staff doc data: $staffDocData');
    print('[StaffRouting][$source] resolved canAccessCrm: $canAccessCrm');
    print('[StaffRouting][$source] final route decision: $finalRoute');
    if (accessResult != null) {
      print('[StaffRouting][$source] access decision: ${accessResult!.reason}');
    }
    if (firestoreErrorCode != null) {
      print(
        '[StaffRouting][$source] Firestore error: $firestoreErrorCode ${firestoreErrorMessage ?? ''}',
      );
    }
  }
}

class StaffRouteResolver {
  StaffRouteResolver._();

  static Future<User?> waitForAuthenticatedUser({
    Duration timeout = const Duration(seconds: 15),
  }) async {
    final immediate = FirebaseAuth.instance.currentUser;
    if (immediate != null) return immediate;

    try {
      return await FirebaseAuth.instance
          .authStateChanges()
          .firstWhere((user) => user != null)
          .timeout(timeout);
    } catch (_) {
      return FirebaseAuth.instance.currentUser;
    }
  }

  /// Server-only staff access with diagnostics, migration, and CRM decision.
  static Future<StaffRouteResolution> resolveFromServer({
    String? uid,
    String? email,
    bool refreshAuthToken = true,
  }) async {
    final authUser = FirebaseAuth.instance.currentUser;

    if (authUser == null) {
      debugPrint('[StaffRouting] resolveFromServer skipped — no authenticated user');
      return StaffRouteResolution.notAuthenticated();
    }

    if (uid != null && authUser.uid != uid) {
      debugPrint('[StaffRouting] resolveFromServer uid mismatch request=$uid auth=${authUser.uid}');
      return StaffRouteResolution.notAuthenticated();
    }

    if (refreshAuthToken) {
      try {
        await authUser.getIdToken(true);
      } catch (e) {
        print('[StaffRouting] auth token refresh failed: $e');
      }
    }

    final access = await CrmStaffAccessService.resolveAccess(authUser);
    return StaffRouteResolution.fromAccessResult(access);
  }
}

class StaffRouteGuard {
  StaffRouteGuard._();

  static Future<void> redirectIfActiveStaff(
    BuildContext context,
    WidgetRef ref, {
    required String source,
  }) async {
    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null) {
      debugPrint('[StaffRouteGuard][$source] skip — no authenticated user');
      return;
    }

    final resolution = await StaffRouteResolver.resolveFromServer(uid: authUser.uid);
    resolution.logDebug(source: source);
    if (!context.mounted || !resolution.canAccessCrm) return;

    debugPrint('[PostLoginRoute] final route = ${AppRoutes.crmDashboardRoute}');
    debugPrint('[PostLoginRoute] navigation method = internal');
    AppRoutes.replaceBrowserRoute(AppRoutes.crmDashboardRoute);

    Navigator.of(context).pushNamedAndRemoveUntil(
      AppRoutes.crmDashboardRoute,
      (_) => false,
    );
  }
}

final crmStaffAccessProvider =
    FutureProvider.autoDispose<CrmStaffAccessResult>((ref) async {
  final authUser = await ref.watch(currentUserProvider.future);
  if (authUser == null) {
    return CrmStaffAccessResult.notAuthenticated();
  }
  return CrmStaffAccessService.resolveAccess(authUser);
});

/// Fresh server staff lookup for general routing (autoDispose — no stale cache).
final staffRouteResolutionProvider =
    FutureProvider.autoDispose<StaffRouteResolution>((ref) async {
  final authUser = await ref.watch(currentUserProvider.future);
  if (authUser == null) {
    return StaffRouteResolution.notAuthenticated();
  }

  final access = await ref.watch(crmStaffAccessProvider.future);
  return StaffRouteResolution.fromAccessResult(access);
});

/// CRM gate uses the same provider as global staff routing.
final crmStaffServerAccessProvider = staffRouteResolutionProvider;
