import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../utils/feedback_utils.dart';
import '../widgets/common/media_source_sheet.dart';
import 'profile_screen.dart'; // Ortak sayfalar (Address, Privacy vs.)
import 'notification_settings_screen.dart';
import 'provider_reviews_screen.dart'; // Yorum Sayfası
import 'tax_settings_screen.dart'; // YENİ: Vergi Ayarları Ekranı
import 'provider_equipment_screen.dart';
import 'provider_documents_screen.dart';
import 'referral_invite_screen.dart';
import 'provider_service_areas_screen.dart'; // Hizmet Alanlarım
import 'provider_work_areas_screen.dart'; // Çalışma Bölgeleri
import 'provider_portfolio_screen.dart'; // Portfolyo Yönetimi
import 'provider_job_history_screen.dart';
import 'pro_profile_screen.dart';
import 'contract_screen.dart';
import 'legal/public_legal_documents_screen.dart';
import 'legal/my_legal_documents_screen.dart';
import 'legal/prohibited_conduct_policy_screen.dart';
import '../widgets/account/account_mode_switcher.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/fixed_prices/my_fixed_prices_screen.dart';
import '../core/auth/auth_session_service.dart';
import '../widgets/profile_edit_sheet.dart';
import '../core/theme/app_theme.dart';
import 'teams/team_create_wizard_screen.dart';
import 'teams/team_invitations_screen.dart';
import 'teams/team_workspace_screen.dart';
import '../widgets/account/super_test_persona_section.dart';

class ProviderProfileScreen extends ConsumerWidget {
  const ProviderProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const Color kRed = Color(0xFFEF4444);
    const footerColor = Color(0xFF3D4F3C);
    final Uri footerUri = Uri.parse("https://cleanza.com.tr/");

    final currentUserAsync = ref.watch(currentUserModelProvider);

    return Container(
      color: AppTheme.backgroundOlive,
      child: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          children: [
            // 1. PROFİL KARTI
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
                  GestureDetector(
                    onTap: () => _pickAndUploadPhoto(context, ref),
                    child: Stack(
                      children: [
                        CircleAvatar(
                          radius: 35,
                          backgroundColor: AppTheme.backgroundOlive,
                          backgroundImage:
                              currentUserAsync.value?.photoUrl != null
                              ? NetworkImage(currentUserAsync.value!.photoUrl!)
                              : null,
                          child: currentUserAsync.value?.photoUrl == null
                              ? Icon(
                                  Icons.person,
                                  size: 40,
                                  color: AppTheme.textCream,
                                )
                              : null,
                        ),
                        Positioned(
                          bottom: 0,
                          right: 0,
                          child: Container(
                            decoration: BoxDecoration(
                              color: AppTheme.accentMustard,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            padding: EdgeInsets.all(4.w),
                            child: Icon(
                              Icons.camera_alt,
                              size: 14,
                              color: AppTheme.textCream,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  SizedBox(width: 20.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          currentUserAsync.value?.legalFullName ?? "Usta",
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.textCream,
                          ),
                        ),
                        SizedBox(height: 4.h),
                        Text(
                          currentUserAsync.value?.serviceCategories?.join(
                                ", ",
                              ) ??
                              "Hizmet alanı seçilmedi",
                          style: TextStyle(
                            color: AppTheme.textCream.withOpacity(0.8),
                            fontSize: 14,
                          ),
                        ),
                      ],
                    ),
                  ),
                  InkWell(
                    onTap: () {
                      final user = ref.read(currentUserModelProvider).value;
                      if (user == null) return;
                      showProfileEditSheet(
                        context: context,
                        ref: ref,
                        user: user,
                        title: 'Usta Bilgilerini Düzenle',
                        showBio: true,
                        showLocation: false,
                      );
                    },
                    child: Icon(Icons.edit_outlined, color: AppTheme.textCream),
                  ),
                ],
              ),
            ),

            SizedBox(height: 20.h),

            const AccountModeSwitcher(),

            SizedBox(height: 20.h),

            // --- HAKKIMDA (BIO) ---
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
                      color: AppTheme.textCream,
                      fontSize: 13,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),

            SizedBox(height: 20.h),

            // --- PERFORMANS & YORUM KARTI (Firebase'den) ---
            Builder(
              builder: (context) {
                final currentUser = FirebaseAuth.instance.currentUser;
                if (currentUser == null) {
                  return const SizedBox.shrink();
                }

                final reviewsAsync = ref.watch(
                  providerReviewsProvider(currentUser.uid),
                );

                return InkWell(
                  onTap: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (context) => const ProviderReviewsScreen(),
                      ),
                    );
                  },
                  borderRadius: BorderRadius.circular(16),
                  child: Container(
                    padding: EdgeInsets.symmetric(vertical: 16, horizontal: 20),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: AppTheme.secondaryGrey.withOpacity(0.3),
                      ),
                    ),
                    child: reviewsAsync.when(
                      data: (reviews) {
                        if (reviews.isEmpty) {
                          return Row(
                            children: [
                              Icon(
                                Icons.star_border,
                                color: AppTheme.accentMustard,
                                size: 32,
                              ),
                              SizedBox(width: 12.w),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      "Henüz puanın yok",
                                      style: TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 16,
                                        color: AppTheme.textCream,
                                      ),
                                    ),
                                    Text(
                                      "İlk işini tamamla, harika puanlarla öne çık! ⭐",
                                      style: TextStyle(
                                        color: AppTheme.textCream.withOpacity(
                                          0.8,
                                        ),
                                        fontSize: 11,
                                      ),
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ],
                                ),
                              ),
                              Icon(
                                Icons.arrow_forward_ios,
                                size: 16,
                                color: AppTheme.accentMustard,
                              ),
                            ],
                          );
                        }

                        // Ortalama puanı reviews içinden hesapla
                        final total = reviews.fold<double>(
                          0,
                          (sum, r) => sum + r.rating,
                        );
                        final avg = total / reviews.length;

                        return Row(
                          children: [
                            Icon(
                              Icons.star_rounded,
                              color: AppTheme.accentMustard,
                              size: 32,
                            ),
                            SizedBox(width: 12.w),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    "Güncel Puanın: ${avg.toStringAsFixed(1)}",
                                    style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      fontSize: 16,
                                      color: AppTheme.textCream,
                                    ),
                                  ),
                                  Text(
                                    "${reviews.length} Yorumu Gör",
                                    style: TextStyle(
                                      color: AppTheme.textCream.withOpacity(
                                        0.75,
                                      ),
                                      fontSize: 12,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Icon(
                              Icons.arrow_forward_ios,
                              size: 16,
                              color: AppTheme.accentMustard,
                            ),
                          ],
                        );
                      },
                      loading: () => Row(
                        children: [
                          CircularProgressIndicator(color: AppTheme.textCream),
                          SizedBox(width: 12),
                          Text(
                            "Yükleniyor...",
                            style: TextStyle(color: AppTheme.textCream),
                          ),
                        ],
                      ),
                      error: (err, _) => Row(
                        children: [
                          Icon(
                            Icons.star_border,
                            color: AppTheme.accentMustard,
                            size: 32,
                          ),
                          SizedBox(width: 12.w),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  "Henüz Değerlendirme Yok",
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 16,
                                    color: AppTheme.textCream,
                                  ),
                                ),
                                Text(
                                  "Yorumlar yüklenemedi: $err",
                                  style: TextStyle(
                                    color: AppTheme.textCream.withOpacity(0.8),
                                    fontSize: 11,
                                  ),
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),

            SizedBox(height: 32.h),

            // 2. MENÜLER
            _buildSectionHeader("Hizmet Ayarları"),

            _buildMenuItem(
              context,
              icon: Icons.history_rounded,
              title: "İş Geçmişim",
              subtitle: "Tamamlanan işler, kanıtlar ve puanlar",
              color: AppTheme.textCream,
              destination: const ProviderJobHistoryScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.work_outline,
              title: "Hizmet Alanlarım",
              subtitle: "Uzmanlık alanlarınızı seçin",
              color: AppTheme.textCream,
              destination: const ProviderServiceAreasScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.location_on_outlined,
              title: "Çalışma Bölgeleri",
              subtitle: "Hizmet verdiğiniz bölgeler",
              color: AppTheme.textCream,
              destination: const ProviderWorkAreasScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.sell_outlined,
              title: "Fiyatlarım",
              subtitle: "İş fiyatlarınız ve ilçe servis ücretleriniz",
              color: AppTheme.textCream,
              destination: const MyFixedPricesScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.photo_library_outlined,
              title: "İş Fotoğraflarım",
              subtitle: "Tek fotoğraf veya öncesi ve sonrası ekleyin",
              color: AppTheme.textCream,
              destination: const ProviderPortfolioScreen(),
            ),
            Builder(
              builder: (context) {
                final uid = FirebaseAuth.instance.currentUser?.uid ?? '';
                if (uid.isEmpty) return const SizedBox.shrink();
                return _buildMenuItem(
                  context,
                  icon: Icons.visibility_outlined,
                  title: "Müşterinin Gördüğü Profil",
                  subtitle: "Portfolyo, fiyatlar ve yorumları ön izle",
                  color: AppTheme.textCream,
                  destination: ProProfileScreen(providerId: uid, isPreview: true),
                );
              },
            ),
            _buildMenuItem(
              context,
              icon: Icons.groups_outlined,
              title: "Ekip Oluştur",
              subtitle: "Onaylı ekip kaydı ve çalışma alanı",
              color: AppTheme.textCream,
              destination: const TeamCreateWizardScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.handshake_outlined,
              title: "Ekip Çalışma Alanı",
              subtitle: "Projeler, teklifler, üyeler",
              color: AppTheme.textCream,
              destination: const TeamWorkspaceScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.mail_outline,
              title: "Ekip Davetlerim",
              subtitle: "Gelen ekip davetlerini yanıtla",
              color: AppTheme.textCream,
              destination: const TeamInvitationsScreen(),
            ),

            SizedBox(height: 24.h),

            const SuperTestPersonaSection(),

            SizedBox(height: 24.h),

            _buildSectionHeader("Hesap & Ödeme"),

            // --- YENİ EKLENEN KRİTİK BUTON: VERGİ AYARLARI ---
            _buildMenuItem(
              context,
              icon: Icons.account_balance,
              title: "Vergi & Ödeme Bilgileri",
              subtitle: "IBAN, Vergi Levhası",
              color: AppTheme.textCream,
              destination: const TaxSettingsScreen(), // Yeni sayfaya gider
            ),
            _buildMenuItem(
              context,
              icon: Icons.build_outlined,
              title: "Ekipmanlarım",
              subtitle: "Sahip olduğunuz ekipmanı işaretleyin",
              color: AppTheme.textCream,
              destination: const ProviderEquipmentScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.badge_outlined,
              title: "Belgelerim",
              subtitle: "Teklif ve Rozetli Usta için belgelerinizi yükleyin",
              color: AppTheme.textCream,
              destination: const ProviderDocumentsScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.card_giftcard_outlined,
              title: "Arkadaşını Davet Et",
              subtitle: "Referans kodunu paylaş",
              color: AppTheme.textCream,
              destination: const ReferralInviteScreen(),
            ),

            // -------------------------------------------------
            _buildMenuItem(
              context,
              icon: Icons.notifications_outlined,
              title: "Bildirim Ayarları",
              subtitle: "Tercihlerinizi yönetin",
              color: AppTheme.textCream,
              destination: const NotificationSettingsScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.lock_outline,
              title: "Gizlilik Politikası",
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
                initialRoleHint: 'provider',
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
            _buildMenuItem(
              context,
              icon: Icons.headset_mic_outlined,
              title: "Canlı Destek",
              subtitle: "",
              color: AppTheme.textCream,
              destination: const SupportScreen(),
            ),

            SizedBox(height: 24.h),

            // Çıkış Yap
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
            SizedBox(height: 20.h),
            TextButton(
              onPressed: () async {
                try {
                  await launchUrl(
                    footerUri,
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
                padding: EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                minimumSize: Size.zero,
                foregroundColor: footerColor.withOpacity(0.9),
                overlayColor: footerColor.withOpacity(0.2),
              ),
              child: Text(
                "© 2026 Cleanza",
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: footerColor.withOpacity(0.9),
                ),
              ),
            ),
            SizedBox(height: 30.h),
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
            color: Colors.grey[400],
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
                color: AppTheme.accentMustard.withOpacity(0.18),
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
                        color: AppTheme.textCream.withOpacity(0.8),
                        fontSize: 12,
                      ),
                    ),
                ],
              ),
            ),
            Icon(
              Icons.arrow_forward_ios_rounded,
              size: 16,
              color: AppTheme.textCream,
            ),
          ],
        ),
      ),
    );
  }

  // Fotoğraf yükleme fonksiyonu
  Future<void> _pickAndUploadPhoto(BuildContext context, WidgetRef ref) async {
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
    final picked = await pickMediaFromSourceChoice(
      context,
      picker: picker,
      imageQuality: 80,
    );
    if (picked == null) return;

    try {
      final bytes = await picked.readAsBytes();
      final url = await ref
          .read(firestoreServiceProvider)
          .uploadProfilePhoto(
            uid: user.uid,
            bytes: bytes,
            contentType: 'image/jpeg',
          );

      await user.updatePhotoURL(url);

      final current = await ref.read(currentUserModelProvider.future);
      if (current != null) {
        final updated = current.copyWith(
          photoUrl: url,
          updatedAt: DateTime.now(),
        );
        await ref.read(firestoreServiceProvider).updateUser(updated);
        ref.invalidate(currentUserModelProvider);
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
          "Yükleme hatası: ${e.code} ${e.message}",
          type: FeedbackType.error,
        );
      }
    } catch (e) {
      if (context.mounted) {
        showThemedSnackBar(
          context,
          "Yükleme hatası: $e",
          type: FeedbackType.error,
        );
      }
    }
  }
}
