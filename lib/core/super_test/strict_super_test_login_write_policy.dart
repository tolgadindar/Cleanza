import '../../models/user_model.dart';
import '../test_accounts/test_account_constants.dart';
import 'strict_super_test_canonical_state.dart';

class StrictSuperTestLoginWriteDecision {
  const StrictSuperTestLoginWriteDecision({
    required this.authoritativeUser,
    required this.skipRoleWrite,
  });

  final UserModel authoritativeUser;
  final bool skipRoleWrite;
}

class StrictSuperTestLoginWritePolicy {
  StrictSuperTestLoginWritePolicy._();

  static Future<StrictSuperTestLoginWriteDecision> resolve({
    required UserModel loginUser,
    required Future<UserModel?> Function() readAuthoritativeUser,
  }) async {
    UserModel? serverUser;
    try {
      serverUser = await readAuthoritativeUser();
    } catch (_) {
      if (StrictSuperTestCanonicalState.appearsToBeStrictIdentity(loginUser)) {
        throw const StrictSuperTestLoginVerificationException();
      }
      return StrictSuperTestLoginWriteDecision(
        authoritativeUser: loginUser,
        skipRoleWrite: false,
      );
    }

    if (serverUser == null) {
      if (StrictSuperTestCanonicalState.appearsToBeStrictIdentity(loginUser)) {
        throw const StrictSuperTestLoginVerificationException();
      }
      return StrictSuperTestLoginWriteDecision(
        authoritativeUser: loginUser,
        skipRoleWrite: false,
      );
    }

    return StrictSuperTestLoginWriteDecision(
      authoritativeUser: serverUser,
      skipRoleWrite:
          StrictSuperTestCanonicalState.personaFor(serverUser) != null,
    );
  }

  static Future<UserModel> resolveAndApply({
    required UserModel loginUser,
    required String requestedUserType,
    required Future<UserModel?> Function() readAuthoritativeUser,
    required Future<void> Function(Map<String, dynamic> fields) writeUserFields,
  }) async {
    final decision = await resolve(
      loginUser: loginUser,
      readAuthoritativeUser: readAuthoritativeUser,
    );
    var user = decision.authoritativeUser;
    if (decision.skipRoleWrite) return user;

    final currentRoles = user.roles != null && user.roles!.isNotEmpty
        ? List<String>.from(user.roles!)
        : [user.userType];
    if (currentRoles.contains(requestedUserType)) {
      final updatedUser = user.copyWith(userType: requestedUserType);
      try {
        await writeUserFields({
          'userType': requestedUserType,
          'updatedAt': DateTime.now(),
        });
      } catch (_) {
        if (user.isTestAccount != true &&
            !TestAccountConstants.isMatrixEmail(user.email)) {
          rethrow;
        }
      }
      return updatedUser;
    }

    final updatedRoles = [...currentRoles, requestedUserType];
    final roleUpdate = <String, dynamic>{
      'roles': updatedRoles,
      'isCustomer': updatedRoles.contains('customer'),
      'isProvider': updatedRoles.contains('provider'),
      'userType': requestedUserType,
      'updatedAt': DateTime.now(),
    };
    try {
      await writeUserFields(roleUpdate);
    } catch (_) {
      if (user.isTestAccount != true &&
          !TestAccountConstants.isMatrixEmail(user.email)) {
        rethrow;
      }
    }
    return user.copyWith(
      userType: requestedUserType,
      roles: updatedRoles,
      isCustomer: updatedRoles.contains('customer'),
      isProvider: updatedRoles.contains('provider'),
      updatedAt: DateTime.now(),
    );
  }
}

class StrictSuperTestLoginVerificationException implements Exception {
  const StrictSuperTestLoginVerificationException();

  @override
  String toString() =>
      'Süper Test hesabı doğrulanamadı. Lütfen bağlantınızı kontrol edip tekrar deneyin.';
}
