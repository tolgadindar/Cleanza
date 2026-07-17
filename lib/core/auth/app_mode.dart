import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';

/// Session mode under one Firebase Auth user (not the same as staff CRM access).
///
/// Maps 1:1 with [CanonicalWorkspace] for production entry. Internal provider
/// roles (discovery, team leader/member, specialists) stay inside provider mode.
enum AppUserMode { customer, provider, corporate }

/// Selected customer/provider mode for the current session. Reset on logout.
final selectedAppModeProvider = StateProvider<AppUserMode?>((ref) => null);

class AppModeResolver {
  AppModeResolver._();

  /// Customer ↔ provider dual-mode picker (corporate is a separate workspace entry).
  static List<AppUserMode> availableModes(UserModel? userModel) {
    if (userModel == null) return const [];
    final modes = <AppUserMode>[AppUserMode.customer];
    if (userModel.hasProviderCapability) {
      modes.add(AppUserMode.provider);
    }
    return modes;
  }

  static AppUserMode? tryParse(String? raw) {
    switch ((raw ?? '').trim().toLowerCase()) {
      case 'customer':
        return AppUserMode.customer;
      case 'provider':
        return AppUserMode.provider;
      case 'corporate':
        return AppUserMode.corporate;
      default:
        return null;
    }
  }

  static bool hasDualMode(UserModel? userModel) =>
      availableModes(userModel).length > 1;

  static void logModes(UserModel? userModel, {required String source}) {
    final modes = availableModes(userModel);
    print(
      '[AppMode][$source] availableModes=${modes.map((m) => m.name).join(',')}',
    );
    print(
      '[AppMode][$source] providerStatus=${userModel?.providerStatus} isProvider=${userModel?.isProvider}',
    );
  }
}
