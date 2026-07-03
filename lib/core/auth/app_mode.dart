import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';

/// Session mode under one Firebase Auth user (not the same as staff CRM access).
enum AppUserMode {
  customer,
  provider,
}

/// Selected customer/provider mode for the current session. Reset on logout.
final selectedAppModeProvider = StateProvider<AppUserMode?>((ref) => null);

class AppModeResolver {
  AppModeResolver._();

  static List<AppUserMode> availableModes(UserModel? userModel) {
    if (userModel == null) return const [];
    final modes = <AppUserMode>[AppUserMode.customer];
    if (userModel.hasProviderCapability) {
      modes.add(AppUserMode.provider);
    }
    return modes;
  }

  static bool hasDualMode(UserModel? userModel) =>
      availableModes(userModel).length > 1;

  static void logModes(UserModel? userModel, {required String source}) {
    final modes = availableModes(userModel);
    print('[AppMode][$source] availableModes=${modes.map((m) => m.name).join(',')}');
    print('[AppMode][$source] providerStatus=${userModel?.providerStatus} isProvider=${userModel?.isProvider}');
  }
}
