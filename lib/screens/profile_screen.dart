import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import 'dart:io';
import 'package:cloud_firestore/cloud_firestore.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:image_picker/image_picker.dart';
import 'account_settings_screen.dart';
import 'appearance_settings_screen.dart';
import 'customer/cleanza_rehber_chat_screen.dart';
import 'favorite_providers_screen.dart';
import 'chat_detail_screen.dart';
import 'role_selection_screen.dart';
import 'login_screen.dart';
import 'contract_screen.dart';
import 'address_screen.dart';
import 'referral_invite_screen.dart';
import 'notification_settings_screen.dart';
import 'legal/public_legal_documents_screen.dart';
import 'legal/my_legal_documents_screen.dart';
import 'legal/prohibited_conduct_policy_screen.dart';
import '../features/auth/controller/auth_provider.dart';
import '../core/errors/safe_user_error.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../utils/turkish_cities.dart';
import '../core/auth/app_mode.dart';
import '../core/auth/auth_session_service.dart';
import '../core/routing/app_host_context.dart';
import '../core/routing/app_mode_navigation.dart';
import '../core/routing/auth_route_guard.dart' show LoginEntryScreen;
import '../core/routing/staff_routing.dart';
import '../core/theme/app_theme.dart';
import '../core/users/real_name_validation.dart';
import '../widgets/phone_verification_gate.dart';
import '../utils/feedback_utils.dart';
import '../config/support_config.dart';
import '../config/legal_company_config.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Misafir (oturum açılmamış) kullanıcı gerçek AccountSettingsScreen'i
    // GÖRMEMELİ — "Şifre Belirle", "Hesap Değiştir" gibi seçenekler
    // login olmamış biri için anlamsız/kırık olur (2026-09-28, HomeScreen
    // artık misafirde de kullanıldığı için bu ayrım burada şart oldu).
    if (FirebaseAuth.instance.currentUser == null) {
      return const GuestAccountContent();
    }
    return const AccountSettingsScreen(embedded: true);
  }
}

/// Hesap sekmesinin misafir hâli — Scaffold'suz (HomeScreen zaten kendi
/// AppBar/Scaffold'unu sağlıyor, embedded kullanım). "Sahte kullanıcı
/// oluşturma/UID verme" yok — salt bir UI durumu.
class GuestAccountContent extends StatelessWidget {
  const GuestAccountContent({super.key});

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            const SizedBox(height: 40),
            Container(
              width: 84,
              height: 84,
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.person_outline,
                color: AppTheme.accentMustard,
                size: 40,
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'Misafir Kullanıcı',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 20,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Henüz üye değilsiniz. Üye olduğunuzda taleplerinizi ve '
              'hesap bilgilerinizi burada görebilirsiniz.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 13,
                height: 1.4,
              ),
            ),
            const SizedBox(height: 24),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => LoginEntryScreen(
                      showProviderCard: !AppHostContext.isCustomerOnlyHost,
                    ),
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppTheme.cardRadius),
                  ),
                ),
                child: const Text(
                  'Üye Ol / Üye Girişi',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
            ),
            // cleanza.com.tr'de ASLA gösterilmez (o domain sadece müşteri) —
            // Android ve diğer host'larda (localhost dahil) ustaların kendi
            // giriş/başvuru noktasını burada bulabilmesi için, 2026-09-29.
            if (!AppHostContext.isCustomerOnlyHost) ...[
              const SizedBox(height: 28),
              Row(
                children: [
                  Expanded(
                    child: Divider(
                      color: AppTheme.textCream.withValues(alpha: 0.15),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: Text(
                      'veya',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.55),
                        fontSize: 12,
                      ),
                    ),
                  ),
                  Expanded(
                    child: Divider(
                      color: AppTheme.textCream.withValues(alpha: 0.15),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                'Usta mısınız?',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Hizmet vermek istiyorsanız başvurun veya giriş yapın.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const LoginScreen(userType: 'provider'),
                    ),
                  ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.accentMustard,
                    side: BorderSide(color: AppTheme.accentMustard),
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AppTheme.cardRadius),
                    ),
                  ),
                  child: const Text(
                    'Usta Ol / Usta Girişi',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class ProfileScreenLegacy extends ConsumerWidget {
  const ProfileScreenLegacy({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const Color kRed = Color(0xFFEF4444); // semantic error / logout

    Future<void> _pickAndUploadPhoto() async {
      final user = FirebaseAuth.instance.currentUser;
      if (user == null) {
        showThemedSnackBar(
          context,
          "Giriş yapmalısınız",
          type: FeedbackType.error,
        );
        return;
      }

      final picker = ImagePicker();
      final picked = await picker.pickImage(
        source: ImageSource.gallery,
        imageQuality: 80,
      );
      if (picked == null) return;

      try {
        final file = File(picked.path);
        final storageRef = FirebaseStorage.instance.ref().child(
          'users/${user.uid}/profile.jpg',
        );
        final uploadTask = storageRef.putFile(
          file,
          SettableMetadata(contentType: 'image/jpeg'),
        );
        final snapshot = await uploadTask.whenComplete(() {});
        final url = await snapshot.ref.getDownloadURL();

        await user.updatePhotoURL(url);

        final current = await ref.read(currentUserModelProvider.future);
        if (current != null) {
          final updated = current.copyWith(
            photoUrl: url,
            updatedAt: DateTime.now(),
          );
          await ref.read(firestoreServiceProvider).updateUser(updated);
        }

        if (context.mounted) {
          showThemedSnackBar(
            context,
            "Profil fotoğrafı güncellendi",
            type: FeedbackType.success,
          );
        }
      } on FirebaseException catch (e) {
        if (context.mounted) {
          showThemedSnackBar(
            context,
            SafeUserError.messageFor(e),
            type: FeedbackType.error,
          );
        }
      } catch (e) {
        if (context.mounted) {
          showThemedSnackBar(
            context,
            SafeUserError.messageFor(e),
            type: FeedbackType.error,
          );
        }
      }
    }

    final currentUserAsync = ref.watch(currentUserModelProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        title: 'Profilim',
        showBack: false,
        actions: [
          IconButton(
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (context) => const NotificationSettingsScreen(),
                ),
              );
            },
            icon: Icon(
              Icons.settings_outlined,
              color: AppTheme.textCream,
            ),
          ),
        ],
      ),

      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          children: [
            Container(
              padding: EdgeInsets.all(20.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withOpacity(0.35),
                ),
              ),
              child: Row(
                children: [
                  Stack(
                    children: [
                      GestureDetector(
                        onTap: _pickAndUploadPhoto,
                        child: ClipOval(
                          child: Container(
                            width: 70,
                            height: 70,
                            color: AppTheme.surfaceOlive,
                            child: currentUserAsync.value?.photoUrl != null
                                ? Image.network(
                                    currentUserAsync.value!.photoUrl!,
                                    fit: BoxFit.cover,
                                    width: 70,
                                    height: 70,
                                    loadingBuilder:
                                        (context, child, loadingProgress) {
                                          if (loadingProgress == null)
                                            return child;
                                          return Center(
                                            child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                              color: AppTheme.accentMustard,
                                            ),
                                          );
                                        },
                                    errorBuilder: (context, error, stackTrace) {
                                      return Icon(
                                        Icons.person,
                                        size: 40,
                                        color: AppTheme.textCream.withOpacity(
                                          0.9,
                                        ),
                                      );
                                    },
                                  )
                                : Icon(
                                    Icons.person,
                                    size: 40,
                                    color: AppTheme.textCream.withOpacity(0.9),
                                  ),
                          ),
                        ),
                      ),
                      Positioned(
                        bottom: 0,
                        right: 0,
                        child: Container(
                          decoration: BoxDecoration(
                            color: CleanzaColors.accentOrange,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          padding: EdgeInsets.all(4.w),
                          child: const Icon(
                            Icons.camera_alt,
                            size: 14,
                            color: CleanzaColors.background,
                          ),
                        ),
                      ),
                    ],
                  ),
                  SizedBox(width: 20.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          (() {
                            final authUser = FirebaseAuth.instance.currentUser;
                            final userModel = currentUserAsync.value;
                            if (userModel?.displayName?.isNotEmpty == true)
                              return userModel!.displayName!;
                            if (authUser?.displayName?.isNotEmpty == true)
                              return authUser!.displayName!;
                            if (authUser?.email?.isNotEmpty == true)
                              return authUser!.email!;
                            return "Kullanıcı";
                          })(),
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.textCream,
                          ),
                        ),
                        SizedBox(height: 2.h),
                        Text(
                          currentUserAsync.value?.email ?? "",
                          style: TextStyle(
                            color: AppTheme.textCream.withOpacity(0.85),
                            fontSize: 14,
                          ),
                        ),
                        SizedBox(height: 2.h),
                        Text(
                          _buildCompactLocation(
                            currentUserAsync.value?.city,
                            currentUserAsync.value?.district,
                          ),
                          style: TextStyle(
                            color: AppTheme.textCream.withOpacity(0.9),
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        if (currentUserAsync.value?.phoneNumber != null &&
                            currentUserAsync.value!.phoneNumber!.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(
                              currentUserAsync.value!.phoneNumber!,
                              style: TextStyle(
                                color: AppTheme.textCream.withOpacity(0.85),
                                fontSize: 14,
                              ),
                            ),
                          ),
                        SizedBox(height: 4.h),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: CleanzaColors.accentOrange,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Text(
                            'Doğrulanmış Üye',
                            style: TextStyle(
                              color: CleanzaColors.background,
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: Icon(
                      Icons.edit_outlined,
                      color: AppTheme.textCream.withOpacity(0.9),
                    ),
                    onPressed: () => _showEditProfileSheet(context, ref),
                  ),
                ],
              ),
            ),

            SizedBox(height: 20.h),

            Container(
              width: double.infinity,
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withOpacity(0.35),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    "Hakkımda",
                    style: TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 14,
                      color: AppTheme.textCream,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    (currentUserAsync.value?.bio ?? "").isNotEmpty
                        ? currentUserAsync.value!.bio!
                        : "Henüz kendinizi tanıtmadınız.",
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.85),
                      fontSize: 13,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),

            SizedBox(height: 32.h),

            _buildSectionHeader("Hesap Ayarları"),

            _buildMenuItem(
              context,
              icon: Icons.location_on_outlined,
              title: "Adreslerim",
              subtitle: "Ev, Ofis",
              color: AppTheme.textCream,
              destination: const AddressScreen(),
            ),

            _buildMenuItem(
              context,
              icon: Icons.favorite_border_rounded,
              title: "Takip Ettiğim Ustalar",
              subtitle: "",
              color: AppTheme.textCream,
              destination: const FavoriteProvidersScreen(),
            ),

            _buildMenuItem(
              context,
              icon: Icons.card_giftcard_outlined,
              title: "Arkadaşını Davet Et",
              subtitle: "Referans kodunu paylaş",
              color: AppTheme.textCream,
              destination: const ReferralInviteScreen(),
            ),

            _buildMenuItem(
              context,
              icon: Icons.notifications_outlined,
              title: "Bildirimler",
              subtitle: "Açık",
              color: AppTheme.textCream,
              destination: const NotificationSettingsScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.brightness_6_outlined,
              title: "Görünüm",
              subtitle: "Gündüz / Gece / Otomatik",
              color: AppTheme.textCream,
              destination: const AppearanceSettingsScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.lock_outline_rounded,
              title: "Gizlilik & Güvenlik",
              subtitle: "",
              color: AppTheme.textCream,
              destination: const PrivacyPolicyScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.account_balance_outlined,
              title: "Cleanza İlkeleri",
              subtitle: "Kamuya açık ilkeler",
              color: AppTheme.textCream,
              destination: const CleanzaConstitutionScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.gavel_outlined,
              title: "Yasaklı Davranış ve Yaptırımlar",
              subtitle: "Rolünüze uygulanan kurallar",
              color: AppTheme.textCream,
              destination: const ProhibitedConductPolicyScreen(
                initialRoleHint: 'customer',
              ),
            ),
            _buildMenuItem(
              context,
              icon: Icons.policy_outlined,
              title: "Kamuya Açık Hukuki Belgeler",
              subtitle: "",
              color: AppTheme.textCream,
              destination: const PublicLegalDocumentsScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.folder_shared_outlined,
              title: "Sözleşmelerim ve Belgelerim",
              subtitle: "",
              color: AppTheme.textCream,
              destination: const MyLegalDocumentsScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.description_outlined,
              title: "Sözleşme / Haklar",
              subtitle: "",
              color: AppTheme.textCream,
              destination: const ContractScreen(),
            ),

            SizedBox(height: 24.h),

            _buildSectionHeader("Destek"),

            _buildMenuItem(
              context,
              icon: Icons.headset_mic_outlined,
              title: "Canlı Destek",
              subtitle: "Cleanza Rehber",
              color: AppTheme.textCream,
              destination: const CleanzaRehberChatScreen(),
            ),

            SizedBox(height: 24.h),

            ListTile(
              onTap: () =>
                  AuthSessionService.confirmSignOut(context: context, ref: ref),
              contentPadding: EdgeInsets.zero,
              leading: Container(
                padding: EdgeInsets.all(10.w),
                decoration: BoxDecoration(
                  color: kRed.withOpacity(0.1),
                  shape: BoxShape.circle,
                ),
                child: Icon(Icons.logout_rounded, color: kRed),
              ),
              title: Text(
                "Çıkış Yap",
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  fontSize: 16,
                  color: kRed,
                ),
              ),
            ),

            SizedBox(height: 16.h),
            Center(
              child: Column(
                children: [
                  Text(
                    "Cleanza v1.0.0",
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.6),
                      fontSize: 12,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  TextButton(
                    onPressed: () async {
                      final uri = Uri.parse("https://cleanza.com.tr/");
                      try {
                        await launchUrl(
                          uri,
                          mode: LaunchMode.externalApplication,
                        );
                      } catch (_) {
                        if (context.mounted) {
                          showThemedSnackBar(
                            context,
                            "Bağlantı açılamadı",
                            type: FeedbackType.error,
                          );
                        }
                      }
                    },
                    style: TextButton.styleFrom(
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      padding: EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      minimumSize: Size.zero,
                      foregroundColor: const Color(0xFFF59E0B).withOpacity(0.9),
                      overlayColor: const Color(0xFFF59E0B).withOpacity(0.25),
                    ),
                    child: Text(
                      "Â© 2026 Cleanza",
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: const Color(0xFFF59E0B).withOpacity(0.9),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            SizedBox(height: 32.h),
          ],
        ),
      ),
    );
  }

  String _buildCompactLocation(String? city, String? district) {
    final c = (city ?? "").trim();
    final d = (district ?? "").trim();
    if (c.isEmpty && d.isEmpty) return "Konum: İl/İlçe seçin";
    if (c.isNotEmpty && d.isNotEmpty) return "$d, $c";
    return c.isNotEmpty ? c : d;
  }

  void _showEditProfileSheet(BuildContext context, WidgetRef ref) async {
    final currentUserAsync = ref.read(currentUserModelProvider.future);
    final user = await currentUserAsync;
    if (user == null) {
      showThemedSnackBar(
        context,
        "Profil bilgileri yüklenemedi, lütfen tekrar deneyin.",
        type: FeedbackType.error,
      );
      ref.invalidate(currentUserModelProvider);
      return;
    }

    final displayNameController = TextEditingController(text: user.displayName);
    final phoneController = TextEditingController(text: user.phoneNumber);
    final bioController = TextEditingController(text: user.bio);
    final colorScheme = Theme.of(context).colorScheme;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom + 20,
          left: 20,
          right: 20,
          top: 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              "Profili Düzenle",
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
            SizedBox(height: 20.h),
            TextField(
              controller: displayNameController,
              style: TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: "Ad Soyad",
                labelStyle: TextStyle(
                  color: AppTheme.textCream.withOpacity(0.7),
                ),
                filled: true,
                fillColor: AppTheme.surfaceOlive,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: AppTheme.secondaryGrey.withOpacity(0.25),
                  ),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(12)),
                  borderSide: BorderSide(
                    color: AppTheme.accentMustard,
                    width: 1.5,
                  ),
                ),
              ),
            ),
            SizedBox(height: 16.h),
            TextField(
              style: TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: "E-posta",
                hintText: user.email,
                enabled: false,
                labelStyle: TextStyle(
                  color: AppTheme.textCream.withOpacity(0.7),
                ),
                filled: true,
                fillColor: AppTheme.surfaceOlive,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
            ),
            SizedBox(height: 16.h),
            TextField(
              controller: phoneController,
              style: TextStyle(color: colorScheme.onSurface),
              decoration: InputDecoration(
                labelText: "Telefon",
                hintText: "+90 5XX XXX XX XX",
                labelStyle: TextStyle(
                  color: colorScheme.onSurface.withOpacity(0.7),
                ),
                hintStyle: TextStyle(
                  color: colorScheme.onSurface.withOpacity(0.5),
                ),
                filled: true,
                fillColor: colorScheme.surface,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: colorScheme.onSurface.withOpacity(0.25),
                  ),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(12)),
                  borderSide: BorderSide(
                    color: AppTheme.accentMustard,
                    width: 1.5,
                  ),
                ),
              ),
              keyboardType: TextInputType.phone,
            ),
            SizedBox(height: 16.h),
            TextField(
              controller: bioController,
              maxLines: 3,
              style: TextStyle(color: colorScheme.onSurface),
              decoration: InputDecoration(
                labelText: "Hakkımda",
                hintText: "Kendinizi kısaca tanıtın...",
                labelStyle: TextStyle(
                  color: colorScheme.onSurface.withOpacity(0.7),
                ),
                hintStyle: TextStyle(
                  color: colorScheme.onSurface.withOpacity(0.5),
                ),
                filled: true,
                fillColor: colorScheme.surface,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: colorScheme.onSurface.withOpacity(0.25),
                  ),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(12)),
                  borderSide: BorderSide(
                    color: AppTheme.accentMustard,
                    width: 1.5,
                  ),
                ),
              ),
            ),
            SizedBox(height: 20.h),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () async {
                  try {
                    final name = RealNameValidation.tidy(
                      displayNameController.text.trim(),
                    );
                    final nameError = RealNameValidation.validateFullName(name);
                    if (nameError != null && name != user.displayName) {
                      showThemedSnackBar(
                        context,
                        nameError,
                        type: FeedbackType.error,
                      );
                      return;
                    }
                    if (phoneController.text.trim().isEmpty) {
                      showThemedSnackBar(
                        context,
                        "Telefon alanı boş bırakılamaz",
                        type: FeedbackType.error,
                      );
                      return;
                    }

                    final firestoreService = ref.read(firestoreServiceProvider);
                    final updatedUser = user.copyWith(
                      displayName: name,
                      phoneNumber: phoneController.text.trim(),
                      bio: bioController.text.trim().isNotEmpty
                          ? bioController.text.trim()
                          : null,
                      updatedAt: DateTime.now(),
                    );
                    await firestoreService.updateUser(updatedUser);

                    final authUser = FirebaseAuth.instance.currentUser;
                    if (authUser != null) {
                      await authUser.updateDisplayName(name);
                      await authUser.reload();
                    }

                    if (context.mounted) {
                      Navigator.pop(context);
                      showThemedSnackBar(
                        context,
                        "Profil güncellendi!",
                        type: FeedbackType.success,
                      );
                    }
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(
                        context,
                        "Hata: ${e.toString()}",
                        type: FeedbackType.error,
                      );
                    }
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: colorScheme.primary,
                  foregroundColor: colorScheme.onPrimary,
                  padding: EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text("Değişiklikleri Kaydet"),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Align(
        alignment: Alignment.centerLeft,
        child: Text(
          title,
          style: TextStyle(
            color: AppTheme.textCream.withOpacity(0.6),
            fontWeight: FontWeight.bold,
            fontSize: 12,
          ),
        ),
      ),
    );
  }

  Widget _buildMenuItem(
    BuildContext context, {
    required IconData icon,
    required String title,
    required String subtitle,
    required Color color,
    required Widget destination,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: InkWell(
        onTap: () {
          Navigator.push(
            context,
            MaterialPageRoute(builder: (context) => destination),
          );
        },
        borderRadius: BorderRadius.circular(16),
        child: Row(
          children: [
            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: color.withOpacity(0.05),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, color: color, size: 22),
            ),
            SizedBox(width: 16.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontWeight: FontWeight.w600,
                      fontSize: 16,
                      color: AppTheme.textCream,
                    ),
                  ),
                  if (subtitle.isNotEmpty)
                    Text(
                      subtitle,
                      style: TextStyle(
                        color: AppTheme.textCream.withOpacity(0.7),
                        fontSize: 12,
                      ),
                    ),
                ],
              ),
            ),
            Icon(
              Icons.arrow_forward_ios_rounded,
              size: 16,
              color: AppTheme.textCream.withOpacity(0.6),
            ),
          ],
        ),
      ),
    );
  }

  void _showLogoutDialog(BuildContext context, WidgetRef ref) {
    AuthSessionService.confirmSignOut(context: context, ref: ref);
  }
}

class PrivacyPolicyScreen extends StatelessWidget {
  const PrivacyPolicyScreen({super.key});

  @override
  Widget build(BuildContext context) => const PublicLegalDocumentsScreen();
}

class SupportScreen extends ConsumerStatefulWidget {
  const SupportScreen({super.key});

  @override
  ConsumerState<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends ConsumerState<SupportScreen> {
  final List<Map<String, String>> _quickReplies = [
    {
      'question': 'Hesap bilgilerimi nasıl değiştirebilirim?',
      'answer': 'Profil sayfasından hesap bilgilerinizi güncelleyebilirsiniz.',
    },
    {
      'question': 'Ödeme yöntemimi nasıl eklerim?',
      'answer': 'Profil > Ödeme Yöntemleri menüsünden kart ekleyebilirsiniz.',
    },
    {
      'question': 'İptal politikası nedir?',
      'answer': 'İş başlamadan önce ücretsiz iptal hakkınız vardır.',
    },
    {
      'question': 'Usta bulamadım, ne yapmalıyım?',
      'answer': 'Acil Usta Çağır bölümünden en yakın ustayı çağırabilirsiniz.',
    },
  ];

  String? _selectedQuestion;
  bool _showWhatsApp = false;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: const CleanzaWorkspaceAppBar(title: 'Canlı Destek'),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              "Size nasıl yardımcı olabiliriz?",
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: colorScheme.onBackground,
              ),
            ),
            SizedBox(height: 24.h),

            ..._quickReplies.map((reply) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: InkWell(
                  onTap: () {
                    setState(() {
                      _selectedQuestion = reply['question'];
                      _showWhatsApp = true;
                    });
                  },
                  child: Container(
                    padding: EdgeInsets.all(16.w),
                    decoration: BoxDecoration(
                      color: colorScheme.surface,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppTheme.secondaryGrey.withOpacity(0.3),
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: colorScheme.shadow,
                          blurRadius: 10,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            reply['question']!,
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 14,
                              color: colorScheme.onSurface,
                            ),
                          ),
                        ),
                        Icon(
                          Icons.chevron_right,
                          color: colorScheme.onSurface.withOpacity(0.7),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }).toList(),

            if (_selectedQuestion != null) ...[
              SizedBox(height: 24.h),
              Container(
                padding: EdgeInsets.all(16.w),
                decoration: BoxDecoration(
                  color: colorScheme.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: AppTheme.accentMustard.withOpacity(0.6),
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _selectedQuestion!,
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                        color: colorScheme.onSurface,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      _quickReplies.firstWhere(
                        (r) => r['question'] == _selectedQuestion,
                      )['answer']!,
                      style: TextStyle(
                        color: colorScheme.onSurface.withOpacity(0.85),
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
              ),
            ],

            if (_showWhatsApp) ...[
              SizedBox(height: 24.h),
              Container(
                padding: EdgeInsets.all(16.w),
                decoration: BoxDecoration(
                  color: AppTheme.primaryOlive.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: AppTheme.accentMustard.withOpacity(0.6),
                  ),
                ),
                child: Column(
                  children: [
                    Text(
                      "Daha fazla yardıma mı ihtiyacınız var?",
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                        color: colorScheme.onSurface,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    ElevatedButton.icon(
                      onPressed: () async {
                        const message =
                            'Merhaba, Cleanza destek ekibine ulaşmak istiyorum.';
                        final whatsappUrl =
                            'https://wa.me/${supportWhatsappPhone}?text=${Uri.encodeComponent(message)}';

                        try {
                          final url = Uri.parse(whatsappUrl);
                          if (await canLaunchUrl(url)) {
                            await launchUrl(url);
                          } else {
                            if (context.mounted) {
                              showThemedSnackBar(
                                context,
                                'WhatsApp açılamadı',
                                type: FeedbackType.error,
                              );
                            }
                          }
                        } catch (e) {
                          if (context.mounted) {
                            showThemedSnackBar(
                              context,
                              SafeUserError.messageFor(e),
                              type: FeedbackType.error,
                            );
                          }
                        }
                      },
                      icon: Icon(Icons.chat, color: colorScheme.onPrimary),
                      label: Text(
                        "WhatsApp'tan Yaz",
                        style: TextStyle(color: colorScheme.onPrimary),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.primaryOlive,
                        padding: EdgeInsets.symmetric(
                          horizontal: 24,
                          vertical: 12,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],

            SizedBox(height: 24.h),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () async {
                  const message =
                      'Merhaba, Cleanza canlı destek ekibine bağlanmak istiyorum.';
                  final whatsappUrl =
                      'https://wa.me/$supportWhatsappPhone?text=${Uri.encodeComponent(message)}';

                  try {
                    final url = Uri.parse(whatsappUrl);
                    if (!await launchUrl(
                      url,
                      mode: LaunchMode.externalApplication,
                    )) {
                      if (context.mounted) {
                        showThemedSnackBar(
                          context,
                          'WhatsApp uygulaması bulunamadı.',
                          type: FeedbackType.error,
                        );
                      }
                    }
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(
                        context,
                        SafeUserError.messageFor(e),
                        type: FeedbackType.error,
                      );
                    }
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF25D366),
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(Icons.chat, color: Colors.white),
                    SizedBox(width: 8),
                    Text(
                      "WhatsApp İle Bağlan",
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 16,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            SizedBox(height: 12.h),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () async {
                  final url = Uri(
                    scheme: 'tel',
                    path: LegalCompanyConfig.supportPhoneNormalized,
                  );
                  try {
                    if (!await launchUrl(url)) {
                      if (context.mounted) {
                        showThemedSnackBar(
                          context,
                          'Arama başlatılamadı.',
                          type: FeedbackType.error,
                        );
                      }
                    }
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(
                        context,
                        SafeUserError.messageFor(e),
                        type: FeedbackType.error,
                      );
                    }
                  }
                },
                icon: const Icon(Icons.call),
                label: Text(
                  "Bizi Arayın (${LegalCompanyConfig.supportPhoneDisplay})",
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  side: BorderSide(color: AppTheme.primaryOlive),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
