import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/auth/app_mode.dart';
import '../core/auth/auth_session_service.dart';
import '../core/routing/app_mode_navigation.dart';
import '../core/theme/app_theme.dart';
import '../core/workspace/corporate_membership_service.dart';
import '../models/user_model.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/staff_model.dart';
import '../services/account_deletion_service.dart';
import '../services/push_notification_service.dart';
import '../widgets/phone_verification_gate.dart';
import '../widgets/profile_edit_sheet.dart';
import 'appearance_settings_screen.dart';
import 'contract_screen.dart';
import 'customer/cleanza_rehber_chat_screen.dart';
import 'notification_settings_screen.dart';
import 'profile_screen.dart';
import 'auth/change_password_screen.dart';
import 'auth/create_password_screen.dart';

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
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (e, _) => Center(
        child: Text(
          'Profil yüklenemedi: $e',
          style: TextStyle(color: AppTheme.textCream),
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
                    child: user?.customerType == 'corporate'
                        ? FutureBuilder<List<CorporateOrganizationSummary>>(
                            future: CorporateMembershipService()
                                .listMemberships(user!.uid),
                            builder: (context, snapshot) {
                              final org =
                                  (snapshot.data ?? const []).isNotEmpty
                                  ? snapshot.data!.first
                                  : null;
                              if (org == null) {
                                return _identityColumn(
                                  title: _personalDisplayName(
                                    user,
                                    authUser,
                                  ),
                                  subtitle: user.email.isNotEmpty
                                      ? user.email
                                      : (authUser?.email ?? ''),
                                  modeLabel: modeLabel,
                                  phoneStatus: phoneStatus,
                                );
                              }
                              return _identityColumn(
                                title: org.displayName,
                                subtitle:
                                    'Yetkili: ${_personalDisplayName(user, authUser)}',
                                modeLabel: modeLabel,
                                phoneStatus: phoneStatus,
                              );
                            },
                          )
                        : _identityColumn(
                            title: _personalDisplayName(user, authUser),
                            subtitle: user?.email.isNotEmpty == true
                                ? user!.email
                                : (authUser?.email ?? ''),
                            modeLabel: modeLabel,
                            phoneStatus: phoneStatus,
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
            if (user?.uid == StaffModel.protectedSuperAdminUid) ...[
              SizedBox(height: 16.h),
              _section('Süper Test'),
              _card(
                child: Column(
                  children: [
                    _tile(
                      icon: Icons.verified_user_outlined,
                      title: 'Bu Hesabı Kalıcı Olarak Canlıya Geçir',
                      onTap: () => _confirmClearOwnTestFlag(context),
                    ),
                  ],
                ),
              ),
            ],
            SizedBox(height: 16.h),
            _section('Güvenlik'),
            _card(
              child: Column(
                children: [
                  _tile(
                    icon: Icons.password_rounded,
                    title: _hasPasswordProvider(authUser)
                        ? 'Şifre Değiştir'
                        : 'Şifre Belirle',
                    subtitle: _hasPasswordProvider(authUser)
                        ? 'Mevcut şifrenizi güvenli şekilde yenileyin'
                        : 'Google hesabınıza e-posta/şifre girişi ekleyin',
                    onTap: authUser?.email == null
                        ? () {}
                        : () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => _hasPasswordProvider(authUser)
                                  ? const ChangePasswordScreen()
                                  : CreatePasswordScreen(
                                      email: authUser!.email!,
                                    ),
                            ),
                          ),
                  ),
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
                      MaterialPageRoute(builder: (_) => const ContractScreen()),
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
                  _tile(
                    icon: Icons.brightness_6_outlined,
                    title: 'Görünüm',
                    subtitle: 'Gündüz / Gece / Otomatik',
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const AppearanceSettingsScreen(),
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
                      MaterialPageRoute(builder: (_) => const SupportScreen()),
                    ),
                  ),
                ],
              ),
            ),
            SizedBox(height: 24.h),
            _section('Hesabı Kapatma'),
            _card(
              child: _tile(
                icon: Icons.delete_forever_outlined,
                title: 'Hesabımı Kalıcı Olarak Sil',
                subtitle:
                    'Talebiniz alınır; yasal saklama zorunluluğu olmayan verileriniz en geç 30 gün içinde silinir.',
                iconColor: kRed,
                onTap: () => _confirmAccountDeletion(context, ref),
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

  static bool _hasPasswordProvider(User? user) =>
      user?.providerData.any((item) => item.providerId == 'password') == true;

  Future<void> _confirmClearOwnTestFlag(BuildContext context) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          'Bu hesabı kalıcı olarak canlıya geçir',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          'Bu işlem geri alınamaz: bu hesap müşteri tarafında artık her '
          'zaman canlı (live) ortamda davranacak. Süper Test özelliklerini '
          'bu hesapla bir daha kullanamazsınız. Devam edilsin mi?',
          style: TextStyle(color: AppTheme.secondaryGrey),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Canlıya Geçir'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('clearOwnTestAccountFlag').call();
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Hesap canlıya geçirildi. Test işareti kaldırıldı.'),
        ),
      );
    } catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem başarısız oldu: $e')));
    }
  }

  Future<void> _confirmAccountDeletion(
    BuildContext context,
    WidgetRef ref,
  ) async {
    final controller = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setState) => AlertDialog(
          backgroundColor: AppTheme.surfaceOlive,
          title: Text(
            'Hesabımı kalıcı olarak sil',
            style: TextStyle(color: AppTheme.textCream),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Profiliniz ve yasal olarak saklanması gerekmeyen kişisel verileriniz en geç 30 gün içinde silinir. Fatura, ödeme, uyuşmazlık ve güvenlik kayıtları yasal süre boyunca kısıtlı olarak saklanabilir. Talep sonrası oturumunuz kapatılır.',
                style: TextStyle(color: AppTheme.secondaryGrey),
              ),
              const SizedBox(height: 16),
              Text(
                'Onaylamak için SİL yazın:',
                style: TextStyle(color: AppTheme.textCream),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: controller,
                autofocus: true,
                textCapitalization: TextCapitalization.characters,
                style: TextStyle(color: AppTheme.textCream),
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(hintText: 'SİL'),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Vazgeç'),
            ),
            TextButton(
              onPressed:
                  AccountDeletionService.isConfirmationText(controller.text)
                  ? () => Navigator.pop(ctx, true)
                  : null,
              child: const Text('Silme Talebi Oluştur'),
            ),
          ],
        ),
      ),
    );
    controller.dispose();
    if (confirmed != true || !context.mounted) return;

    try {
      // Before the request: the server ends every session of this account.
      await ref.read(authServiceProvider).revokeAppleAccess();
      final result = await AccountDeletionService().requestDeletion();
      await PushNotificationService.instance.detachFromUser();
      await FirebaseAuth.instance.signOut();
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Hesap silme talebiniz alındı. İşlem en geç ${result.processingDays} gün içinde tamamlanacak.',
          ),
        ),
      );
      Navigator.of(context).pushNamedAndRemoveUntil('/login', (_) => false);
    } catch (error) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(AccountDeletionService.userMessage(error))),
      );
    }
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

  /// Profile card header text: personal name/email/mode/phone pills for an
  /// individual customer, or company name plus "Yetkili: " and the person's
  /// name for a corporate one (2026-09-28) — see the FutureBuilder above
  /// this method's call sites.
  Widget _identityColumn({
    required String title,
    required String subtitle,
    required String modeLabel,
    required String phoneStatus,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 18,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          subtitle,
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
              phoneStatus == 'Doğrulandı' ? Colors.green : Colors.orange,
            ),
          ],
        ),
      ],
    );
  }

  String _personalDisplayName(UserModel? user, User? authUser) {
    if (user?.isProfileComplete == true) return user!.legalFullName;
    if (user?.legalFullName.isNotEmpty == true) return user!.legalFullName;
    return user?.displayName ??
        authUser?.displayName ??
        authUser?.email ??
        'Kullanıcı';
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
    Color? iconColor,
  }) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: Icon(icon, color: iconColor ?? AppTheme.accentMustard),
      title: Text(
        title,
        style: TextStyle(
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
