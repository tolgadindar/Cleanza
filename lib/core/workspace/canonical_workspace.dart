import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/user_model.dart';
import '../auth/app_mode.dart';
import '../auth/login_preferences.dart';

/// Canonical production workspaces under one Firebase Auth identity.
///
/// Internal roles (discovery operator, team leader/member, specialists) are
/// resolved server-side inside the provider workspace — not on the login screen.
enum CanonicalWorkspace { customer, provider, corporate }

extension CanonicalWorkspaceX on CanonicalWorkspace {
  String get storageKey {
    switch (this) {
      case CanonicalWorkspace.customer:
        return 'customer';
      case CanonicalWorkspace.provider:
        return 'provider';
      case CanonicalWorkspace.corporate:
        return 'corporate';
    }
  }

  String get loginEntryLabelTr {
    switch (this) {
      case CanonicalWorkspace.customer:
        return 'Müşteri';
      case CanonicalWorkspace.provider:
        return 'Usta / Keşif Operatörü';
      case CanonicalWorkspace.corporate:
        return 'Kurumsal Müşteri';
    }
  }

  String get chipLabelTr {
    switch (this) {
      case CanonicalWorkspace.customer:
        return 'Müşteri';
      case CanonicalWorkspace.provider:
        return 'Usta';
      case CanonicalWorkspace.corporate:
        return 'Kurumsal';
    }
  }

  String get loginScreenTitleTr {
    switch (this) {
      case CanonicalWorkspace.customer:
        return 'MÜŞTERİ GİRİŞİ';
      case CanonicalWorkspace.provider:
        return 'USTA / KEŞİF OPERATÖRÜ GİRİŞİ';
      case CanonicalWorkspace.corporate:
        return 'KURUMSAL MÜŞTERİ GİRİŞİ';
    }
  }

  String get loginSubtitleTr {
    switch (this) {
      case CanonicalWorkspace.customer:
        return 'Bağımsız hizmet sağlayıcılarla platformumuz üzerinden güvenli şekilde eşleş.';
      case CanonicalWorkspace.provider:
        return 'İşleri görüntüleyin, teklif verin veya saha görevlerinizi yönetin.';
      case CanonicalWorkspace.corporate:
        return 'Kurumsal talep, onay ve organizasyon çalışma alanına giriş yapın.';
    }
  }

  AppUserMode get asAppUserMode {
    switch (this) {
      case CanonicalWorkspace.customer:
        return AppUserMode.customer;
      case CanonicalWorkspace.provider:
        return AppUserMode.provider;
      case CanonicalWorkspace.corporate:
        return AppUserMode.corporate;
    }
  }

  static CanonicalWorkspace fromAppUserMode(AppUserMode mode) {
    switch (mode) {
      case AppUserMode.customer:
        return CanonicalWorkspace.customer;
      case AppUserMode.provider:
        return CanonicalWorkspace.provider;
      case AppUserMode.corporate:
        return CanonicalWorkspace.corporate;
    }
  }

  static CanonicalWorkspace? tryParse(String? raw) {
    switch ((raw ?? '').trim().toLowerCase()) {
      case 'customer':
      case 'müşteri':
      case 'musteri':
        return CanonicalWorkspace.customer;
      case 'provider':
      case 'usta':
      case 'usta_kesif':
      case 'discovery':
      case 'discovery_operator':
        return CanonicalWorkspace.provider;
      case 'corporate':
      case 'kurumsal':
      case 'organization':
      case 'org':
        return CanonicalWorkspace.corporate;
      default:
        return null;
    }
  }
}

/// Session workspace for the current Firebase user (never changes Auth UID).
final activeWorkspaceProvider = StateProvider<CanonicalWorkspace?>(
  (ref) => null,
);

/// Locally persisted workspace intent (survives a full page reload, unlike
/// [selectedAppModeProvider]/[activeWorkspaceProvider], which reset to null
/// whenever the Riverpod tree reinitializes).
final persistedWorkspaceProvider = FutureProvider<CanonicalWorkspace?>((ref) {
  return WorkspaceAccess.loadPersisted();
});

class WorkspaceAccess {
  WorkspaceAccess._();

  /// Workspaces the user may open without inventing org/provider grants.
  static List<CanonicalWorkspace> authorizedWorkspaces(UserModel? user) {
    if (user == null) return const [];
    final list = <CanonicalWorkspace>[CanonicalWorkspace.customer];
    if (user.hasProviderCapability) {
      list.add(CanonicalWorkspace.provider);
    }
    // Corporate entry is available to any authenticated identity; membership
    // decides onboarding vs org selection inside the corporate shell.
    list.add(CanonicalWorkspace.corporate);
    return list;
  }

  static bool canOpen(UserModel? user, CanonicalWorkspace workspace) {
    return authorizedWorkspaces(user).contains(workspace);
  }

  /// Persist intent locally — does not mutate server authorizations.
  static Future<void> persist(CanonicalWorkspace workspace) async {
    await LoginPreferences.saveLoginType(workspace.storageKey);
    await LoginPreferences.saveActiveWorkspace(workspace.storageKey);
  }

  static Future<CanonicalWorkspace?> loadPersisted() async {
    final fromWorkspace = CanonicalWorkspaceX.tryParse(
      await LoginPreferences.activeWorkspace(),
    );
    if (fromWorkspace != null) return fromWorkspace;
    return CanonicalWorkspaceX.tryParse(await LoginPreferences.lastLoginType());
  }
}
