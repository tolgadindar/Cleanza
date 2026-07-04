import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../../models/staff_model.dart';
import 'crm_staff_access.dart';

/// Central staff/admin authority resolution for CRM routing and provider review.
class StaffAuthorityService {
  StaffAuthorityService._();

  static Future<StaffAuthorityResult?> resolveCurrent({User? authUser}) async {
    final user = authUser ?? FirebaseAuth.instance.currentUser;
    if (user == null) {
      debugPrint('[StaffAuthority] uid=null email=null — not authenticated');
      return null;
    }

    final access = await CrmStaffAccessService.resolveAccess(user);
    final diagnostics = access.diagnostics;
    final uidRead = diagnostics?.uidRead;
    final emailMatches = diagnostics?.emailQuery.matches ?? const [];

    final staff = access.staff;
    if (staff == null || !access.canAccessCrm) {
      final result = StaffAuthorityResult.denied(
        authUser: user,
        staffByUidExists: uidRead?.exists ?? false,
        staffByEmailExists: emailMatches.isNotEmpty,
        reason: access.reason,
      );
      result.logDebug();
      return result;
    }

    final result = StaffAuthorityResult.granted(
      authUser: user,
      staff: staff,
      staffDocId: staff.uid,
      staffByUidExists: uidRead?.exists ?? false,
      staffByEmailExists: emailMatches.isNotEmpty,
      reason: access.reason,
    );
    result.logDebug();
    return result;
  }
}

class StaffAuthorityResult {
  const StaffAuthorityResult({
    required this.authUser,
    required this.staff,
    required this.staffDocId,
    required this.staffByUidExists,
    required this.staffByEmailExists,
    required this.canAccessCrm,
    required this.canApproveProviders,
    required this.reason,
  });

  final User authUser;
  final StaffModel? staff;
  final String staffDocId;
  final bool staffByUidExists;
  final bool staffByEmailExists;
  final bool canAccessCrm;
  final bool canApproveProviders;
  final String reason;

  factory StaffAuthorityResult.granted({
    required User authUser,
    required StaffModel staff,
    required String staffDocId,
    required bool staffByUidExists,
    required bool staffByEmailExists,
    required String reason,
  }) {
    return StaffAuthorityResult(
      authUser: authUser,
      staff: staff,
      staffDocId: staffDocId,
      staffByUidExists: staffByUidExists,
      staffByEmailExists: staffByEmailExists,
      canAccessCrm: staff.canAccessCrm,
      canApproveProviders: staff.canApproveProviders,
      reason: reason,
    );
  }

  factory StaffAuthorityResult.denied({
    required User authUser,
    required bool staffByUidExists,
    required bool staffByEmailExists,
    required String reason,
  }) {
    return StaffAuthorityResult(
      authUser: authUser,
      staff: null,
      staffDocId: '',
      staffByUidExists: staffByUidExists,
      staffByEmailExists: staffByEmailExists,
      canAccessCrm: false,
      canApproveProviders: false,
      reason: reason,
    );
  }

  void logDebug() {
    debugPrint('[StaffAuthority] uid=${authUser.uid}');
    debugPrint('[StaffAuthority] email=${authUser.email ?? 'null'}');
    debugPrint('[StaffAuthority] staffByUid exists=$staffByUidExists');
    debugPrint('[StaffAuthority] staffByEmail exists=$staffByEmailExists');
    debugPrint('[StaffAuthority] role=${staff?.role ?? 'null'}');
    debugPrint('[StaffAuthority] status=${staff?.status ?? 'null'}');
    debugPrint('[StaffAuthority] canAccessCrm=$canAccessCrm');
    debugPrint('[StaffAuthority] canApproveProviders=$canApproveProviders');
    debugPrint('[StaffAuthority] reason=$reason');
  }
}
