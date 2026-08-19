import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/auth/app_mode.dart';
import '../core/auth/auth_session_service.dart';
import '../core/routing/app_mode_navigation.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../utils/feedback_utils.dart';
import '../widgets/phone_verification_gate.dart';
import '../widgets/profile_edit_sheet.dart';
import 'contract_screen.dart';
import 'customer/cleanza_rehber_chat_screen.dart';
import 'notification_settings_screen.dart';
import 'profile_screen.dart';

class AccountSettingsScreen extends ConsumerWidget {
  const AccountSettingsScreen({super.key, this.embedded = false});

  /// When true, this screen is rendered as tab content inside a shell that
  /// already provides its own Scaffold/AppBar (e.g. the customer home
  /// bottom-nav "Hesap" tab) — skip our own Scaffold/AppBar to avoid a
  /// second, duplicate app bar stacking under the shell's own.
  final bool embedded;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const kRed = Color(0xFFEF4444);
    final userAsync = ref.watch(currentUserModelProvider);
    final selectedMode = ref.watch(selectedAppModeProvider);
    final user = userAsync.valueOrNull;
    final authUser = FirebaseAuth.instance.currentUser;

    String modeLabel = 'Müşteri';
    if (selectedMode == AppUserMode.provider) modeLabel = 'Usta';

    String phoneStatus = 'Eksik';
    if (user?.isPhoneVerified == true) {
      phoneStatus = 'Doğrulandı';
    } else if (user?.phoneNumber != null && user!.phoneNumber!.isNotEmpty) {
      phoneStatus = 'Doğrulanmadı';
    }

    final body = userAsync.when(
        loading: () => const Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (e, _) => Center(
          child: Text(
            'Profil yüklenemedi: $e',
            style: const TextStyle(color: AppTheme.textCream),
          ),
        ),
        data: (_) => SingleChildScrollView(
          padding: EdgeInsets.all(20.w),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _card(
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 34,
                      backgroundColor: AppTheme.backgroundOlive,
                      backgroundImage: user?.photoUrl != null
                          ? NetworkImage(user!.photoUrl!)
                          : null,
                      child: user?.photoUrl == null
                          ? Icon(
                              Icons.person,
                              color: AppTheme.textCream.withValues(alpha: 0.8),
                              size: 34,
                            )
                          : null,
                    ),
                    SizedBox(width: 16.w),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            user?.isProfileComplete == true
                                ? user!.legalFullName
                                : (user?.legalFullName.isNotEmpty == true
                                      ? user!.legalFullName
                                      : (user?.displayName ??
                                            authUser?.displayName ??
                                            authUser?.email ??
                                            'Kullanıcı')),
                            style: const TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 18,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            user?.email ?? authUser?.email ?? '',
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.75),
                              fontSize: 13,
                            ),
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              _pill('Mod: $modeLabel', AppTheme.accentMustard),
                              _pill(
                                'Telefon: $phoneStatus',
                                phoneStatus == 'Doğrulandı'
                                    ? Colors.green
                                    : Colors.orange,
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(height: 16.h),
              _section('Profil Bilgilerim'),
              _card(
                child: Column(
                  children: [
                    _tile(
                      icon: Icons.badge_outlined,
                      title: user?.hasProviderCapability == true
                          ? 'Usta Bilgilerini Düzenle'
                          : 'Müşteri Bilgilerini Düzenle',
                      subtitle: user?.isProfileComplete == true
                          ? user!.legalFullName
                          : 'Devam etmek için ad ve soyad bilgilerinizi tamamlayın.',
                      onTap: user == null
                          ? () {}
                          : () => showProfileEditSheet(
                              context: context,
                              ref: ref,
                              user: user,
                              title: user.hasProviderCapability
                                  ? 'Usta Bilgilerini Düzenle'
                                  : 'Müşteri Bilgilerini Düzenle',
                              showBio: user.hasProviderCapability,
                              showLocation: !user.hasProviderCapability,
                            ),
                    ),
                  ],
                ),
              ),
              SizedBox(height: 16.h),
              _section('Hesap İşlemleri'),
              _card(
                child: Column(
                  children: [
                    if (user != null && AppModeResolver.hasDualMode(user))
                      _tile(
                        icon: Icons.home_outlined,
                        title: 'Müşteri Olarak Devam Et',
                        onTap: () => AppModeNavigation.openCustomerMode(
                          context,
                          ref,
                          user: user,
                        ),
                      ),
                    if (user != null && user.hasProviderCapability)
                      _tile(
                        icon: Icons.handyman_outlined,
                        title: 'Usta Hesabım',
                        onTap: () => AppModeNavigation.openProviderMode(
                          context,
                          ref,
                          user: user,
                        ),
                      ),
                    _tile(
                      icon: Icons.swap_horiz_rounded,
                      title: 'Hesap Değiştir',
                      onTap: () => AuthSessionService.confirmSwitchAccount(
                        context: context,
                        ref: ref,
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(height: 16.h),
              _section('Güvenlik'),
              _card(
                child: Column(
                  children: [
                    _tile(
                      icon: Icons.phone_android_outlined,
                      title: 'Telefon Doğrulama',
                      subtitle: phoneStatus,
                      onTap: () => requireVerifiedPhoneBefore(
                        context: context,
                        ref: ref,
                        user: user,
                      ),
                    ),
                    _tile(
                      icon: Icons.description_outlined,
                      title: 'Sözleşmeler / Haklar',
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const ContractScreen(),
                        ),
                      ),
                    ),
                    _tile(
                      icon: Icons.lock_outline_rounded,
                      title: 'Gizlilik & Güvenlik',
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const PrivacyPolicyScreen(),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(height: 16.h),
              _section('Tercihler'),
              _card(
                child: Column(
                  children: [
                    _tile(
                      icon: Icons.notifications_outlined,
                      title: 'Bildirim Ayarları',
                      subtitle: 'Bildirim tercihlerinizi yönetin',
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const NotificationSettingsScreen(),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(height: 16.h),
              _section('Destek'),
              _card(
                child: Column(
                  children: [
                    _tile(
                      icon: Icons.headset_mic_outlined,
                      title: 'Canlı Destek',
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const CleanzaRehberChatScreen(),
                        ),
                      ),
                    ),
                    _tile(
                      icon: Icons.help_outline,
                      title: 'Yardım Merkezi',
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const SupportScreen(),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(height: 24.h),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  onPressed: () => AuthSessionService.confirmSignOut(
                    context: context,
                    ref: ref,
                  ),
                  icon: const Icon(Icons.logout_rounded),
                  label: const Text('Çıkış Yap'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: kRed,
                    foregroundColor: Colors.white,
                    padding: EdgeInsets.symmetric(vertical: 16.h),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      );

    if (embedded) return body;
    return Scaffold(
      backgroundColor: const Color(0xFF2F3E2E),
      appBar: const CleanzaWorkspaceAppBar(title: 'Hesap', showBack: false),
      body: body,
    );
  }

  Widget _section(String title) {
    return Padding(
      padding: EdgeInsets.only(bottom: 10.h, left: 4.w),
      child: Text(
        title,
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.85),
          fontWeight: FontWeight.w700,
          fontSize: 14,
        ),
      ),
    );
  }

  Widget _card({required Widget child}) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.25),
        ),
      ),
      child: child,
    );
  }

  Widget _pill(String text, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Text(
        text,
        style: TextStyle(
          color: color,
          fontSize: 11,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  Widget _tile({
    required IconData icon,
    required String title,
    String? subtitle,
    required VoidCallback onTap,
  }) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: Icon(icon, color: AppTheme.accentMustard),
      title: Text(
        title,
        style: const TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
        ),
      ),
      subtitle: subtitle != null
          ? Text(
              subtitle,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 12,
              ),
            )
          : null,
      trailing: Icon(
        Icons.chevron_right,
        color: AppTheme.textCream.withValues(alpha: 0.5),
      ),
      onTap: onTap,
    );
  }
}
