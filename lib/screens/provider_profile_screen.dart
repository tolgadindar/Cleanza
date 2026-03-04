import 'package:flutter/material.dart';
import 'dart:io';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../utils/feedback_utils.dart';
import 'role_selection_screen.dart'; // Çıkış sonrası seçim
import 'profile_screen.dart'; // Ortak sayfalar (Address, Notification vs.)
import 'provider_reviews_screen.dart'; // Yorum Sayfası
import 'tax_settings_screen.dart'; // YENİ: Vergi Ayarları Ekranı
import 'provider_service_areas_screen.dart'; // Hizmet Alanlarım
import 'provider_work_areas_screen.dart'; // Çalışma Bölgeleri
import 'provider_portfolio_screen.dart'; // Portfolyo Yönetimi
import 'contract_screen.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../core/theme/app_theme.dart';

class ProviderProfileScreen extends ConsumerWidget {
  const ProviderProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const Color kNavyBlue = AppTheme.textCream;
    const Color kRed = Color(0xFFEF4444);
    const footerColor = Color(0xFF6B705C);
    final Uri footerUri = Uri.parse("https://birtakimyazilim.com/");
    
    final currentUserAsync = ref.watch(currentUserModelProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        centerTitle: false,
        automaticallyImplyLeading: false,
        title: const Text(
          "Profilim",
          style: TextStyle(color: kNavyBlue, fontWeight: FontWeight.bold, fontSize: 24),
        ),
        actions: [
          IconButton(
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (context) => const NotificationSettingsScreen())),
            icon: const Icon(Icons.settings_outlined, color: AppTheme.textCream),
          ),
        ],
      ),

      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          children: [
            // 1. PROFİL KARTI
            Container(
              padding: EdgeInsets.all(20.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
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
                          backgroundImage: currentUserAsync.value?.photoUrl != null
                              ? NetworkImage(currentUserAsync.value!.photoUrl!)
                              : null,
                          child: currentUserAsync.value?.photoUrl == null
                              ? const Icon(Icons.person, size: 40, color: AppTheme.textCream)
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
                            child: const Icon(Icons.camera_alt, size: 14, color: AppTheme.textCream),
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
                          currentUserAsync.value?.displayName ?? "Usta",
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.textCream),
                        ),
                        SizedBox(height: 4.h),
                        Text(
                          currentUserAsync.value?.serviceCategories?.join(", ") ?? "Hizmet alanı seçilmedi",
                          style: TextStyle(color: AppTheme.textCream.withOpacity(0.8), fontSize: 14),
                        ),
                      ],
                    ),
                  ),
                  InkWell(
                    onTap: () => _showEditProfileSheet(context, ref),
                    child: const Icon(Icons.edit_outlined, color: AppTheme.textCream),
                  ),
                ],
              ),
            ),

            SizedBox(height: 20.h),

            // --- HAKKIMDA (BIO) ---
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text("Hakkımda", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: AppTheme.textCream)),
                  SizedBox(height: 8.h),
                  Text(
                    (currentUserAsync.value?.bio ?? "").isNotEmpty
                        ? currentUserAsync.value!.bio!
                        : "Henüz kendinizi tanıtmadınız.",
                    style: const TextStyle(color: AppTheme.textCream, fontSize: 13, height: 1.4),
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
                
                final reviewsAsync = ref.watch(providerReviewsProvider(currentUser.uid));
                
                return InkWell(
                  onTap: () {
                    Navigator.push(context, MaterialPageRoute(builder: (context) => const ProviderReviewsScreen()));
                  },
                  borderRadius: BorderRadius.circular(16),
                  child: Container(
                    padding: EdgeInsets.symmetric(vertical: 16, horizontal: 20),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
                    ),
                    child: reviewsAsync.when(
                      data: (reviews) {
                        if (reviews.isEmpty) {
                          return Row(
                            children: [
                              Icon(Icons.star_border, color: AppTheme.accentMustard, size: 32),
                              SizedBox(width: 12.w),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      "Henüz puanın yok",
                                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AppTheme.textCream),
                                    ),
                                    Text(
                                      "İlk işini tamamla, harika puanlarla öne çık! ⭐",
                                      style: TextStyle(color: AppTheme.textCream.withOpacity(0.8), fontSize: 11),
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ],
                                ),
                              ),
                              const Icon(Icons.arrow_forward_ios, size: 16, color: AppTheme.accentMustard),
                            ],
                          );
                        }

                        // Ortalama puanı reviews içinden hesapla
                        final total = reviews.fold<double>(0, (sum, r) => sum + r.rating);
                        final avg = total / reviews.length;

                        return Row(
                          children: [
                            const Icon(Icons.star_rounded, color: AppTheme.accentMustard, size: 32),
                            SizedBox(width: 12.w),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    "Güncel Puanın: ${avg.toStringAsFixed(1)}",
                                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AppTheme.textCream),
                                  ),
                                  Text(
                                    "${reviews.length} Yorumu Gör",
                                    style: TextStyle(color: AppTheme.textCream.withOpacity(0.75), fontSize: 12),
                                  ),
                                ],
                              ),
                            ),
                            const Icon(Icons.arrow_forward_ios, size: 16, color: AppTheme.accentMustard),
                          ],
                        );
                      },
                      loading: () => Row(
                        children: const [
                          CircularProgressIndicator(color: AppTheme.textCream),
                          SizedBox(width: 12),
                          Text("Yükleniyor...", style: TextStyle(color: AppTheme.textCream)),
                        ],
                      ),
                      error: (err, _) => Row(
                        children: [
                          const Icon(Icons.star_border, color: AppTheme.accentMustard, size: 32),
                          SizedBox(width: 12.w),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text(
                                  "Henüz Değerlendirme Yok",
                                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AppTheme.textCream),
                                ),
                                Text(
                                  "Yorumlar yüklenemedi: $err",
                                  style: TextStyle(color: AppTheme.textCream.withOpacity(0.8), fontSize: 11),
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
            
            _buildMenuItem(context, icon: Icons.work_outline, title: "Hizmet Alanlarım", subtitle: "Uzmanlık alanlarınızı seçin", color: AppTheme.textCream, destination: const ProviderServiceAreasScreen()), 
            _buildMenuItem(context, icon: Icons.location_on_outlined, title: "Çalışma Bölgeleri", subtitle: "Hizmet verdiğiniz bölgeler", color: AppTheme.textCream, destination: const ProviderWorkAreasScreen()),
            _buildMenuItem(context, icon: Icons.photo_library_outlined, title: "Portfolyo Yönetimi", subtitle: "Çalışmalarınızı paylaşın", color: AppTheme.textCream, destination: const ProviderPortfolioScreen()),
            
            SizedBox(height: 24.h),

            _buildSectionHeader("Hesap & Ödeme"),
            
            // --- YENİ EKLENEN KRİTİK BUTON: VERGİ AYARLARI ---
            _buildMenuItem(
              context, 
              icon: Icons.account_balance, 
              title: "Vergi & Ödeme Bilgileri", 
              subtitle: "IBAN, Vergi Levhası", 
              color: AppTheme.textCream, 
              destination: const TaxSettingsScreen() // Yeni sayfaya gider
            ),
            // -------------------------------------------------

            _buildMenuItem(context, icon: Icons.notifications_outlined, title: "Bildirim Ayarları", subtitle: "Açık", color: AppTheme.textCream, destination: const NotificationSettingsScreen()),
            _buildMenuItem(context, icon: Icons.lock_outline, title: "Gizlilik Politikası", subtitle: "", color: AppTheme.textCream, destination: const PrivacyPolicyScreen()),
            _buildMenuItem(context, icon: Icons.description_outlined, title: "Sözleşme / Haklar", subtitle: "", color: AppTheme.textCream, destination: const ContractScreen()),
            _buildMenuItem(context, icon: Icons.headset_mic_outlined, title: "Canlı Destek", subtitle: "", color: AppTheme.textCream, destination: const SupportScreen()),

            SizedBox(height: 24.h),

            // Çıkış Yap
            ListTile(
              onTap: () {
                Navigator.pushAndRemoveUntil(
                  context,
                  MaterialPageRoute(builder: (context) => const RoleSelectionScreen()),
                  (route) => false,
                );
              },
              contentPadding: EdgeInsets.zero,
              leading: Container(
                padding: EdgeInsets.all(10.w),
                decoration: BoxDecoration(color: kRed.withOpacity(0.1), shape: BoxShape.circle),
                child: Icon(Icons.logout_rounded, color: kRed),
              ),
              title: Text("Çıkış Yap", style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16, color: kRed)),
            ),
            SizedBox(height: 20.h),
            TextButton(
              onPressed: () async {
                try {
                  await launchUrl(footerUri, mode: LaunchMode.externalApplication);
                } catch (_) {
                  if (context.mounted) {
                    showThemedSnackBar(context, "Bağlantı açılamadı", type: FeedbackType.error);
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
                "© 2026 Bir Takım Yazılım",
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
        child: Text(title, style: TextStyle(color: Colors.grey[400], fontWeight: FontWeight.bold, fontSize: 12)),
      ),
    );
  }

  Widget _buildMenuItem(BuildContext context, {required IconData icon, required String title, required String subtitle, required Color color, required Widget destination}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: InkWell(
        onTap: () {
          Navigator.push(context, MaterialPageRoute(builder: (context) => destination));
        },
        borderRadius: BorderRadius.circular(16),
        child: Row(
          children: [
            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(color: AppTheme.accentMustard.withOpacity(0.18), shape: BoxShape.circle),
              child: Icon(icon, color: color, size: 22),
            ),
            SizedBox(width: 16.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16, color: AppTheme.textCream)),
                  if (subtitle.isNotEmpty) Text(subtitle, style: TextStyle(color: AppTheme.textCream.withOpacity(0.8), fontSize: 12)),
                ],
              ),
            ),
            const Icon(Icons.arrow_forward_ios_rounded, size: 16, color: AppTheme.textCream),
          ],
        ),
      ),
    );
  }

  // Profil Düzenleme Sheet'i
  void _showEditProfileSheet(BuildContext context, WidgetRef ref) async {
    final currentUserAsync = ref.read(currentUserModelProvider);
    final user = currentUserAsync.value;
    if (user == null) return;

    final displayNameController = TextEditingController(text: user.displayName);
    final phoneController = TextEditingController(text: user.phoneNumber);
    final bioController = TextEditingController(text: user.bio);
    final colorScheme = Theme.of(context).colorScheme;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: colorScheme.surface,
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
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: colorScheme.onSurface),
            ),
            SizedBox(height: 20.h),
            TextField(
              controller: displayNameController,
              style: TextStyle(color: colorScheme.onSurface),
              decoration: InputDecoration(
                labelText: "Ad Soyad (İsim değiştirmek için)",
                helperText: "Not: İsim değişikliği yılda 3 kez yapılabilir",
                labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.75)),
                helperStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.6)),
                filled: true,
                fillColor: colorScheme.surface,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: colorScheme.onSurface.withOpacity(0.25)),
                ),
                focusedBorder: const OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(12)),
                  borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
                ),
              ),
            ),
            SizedBox(height: 16.h),
            TextField(
              style: TextStyle(color: colorScheme.onSurface),
              decoration: InputDecoration(
                labelText: "E-posta",
                hintText: user.email,
                enabled: false,
                labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                hintStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.5)),
                filled: true,
                fillColor: colorScheme.surface,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
            SizedBox(height: 16.h),
            TextField(
              controller: phoneController,
              style: TextStyle(color: colorScheme.onSurface),
              decoration: InputDecoration(
                labelText: "Telefon",
                hintText: "+90 5XX XXX XX XX",
                labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                hintStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.5)),
                filled: true,
                fillColor: colorScheme.surface,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: colorScheme.onSurface.withOpacity(0.25)),
                ),
                focusedBorder: const OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(12)),
                  borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
                ),
              ),
              keyboardType: TextInputType.phone,
            ),
            if (user.userType == 'provider') ...[
              SizedBox(height: 16.h),
              TextField(
                controller: bioController,
                maxLines: 3,
                style: TextStyle(color: colorScheme.onSurface),
                decoration: InputDecoration(
                  labelText: "Biyografi",
                  hintText: "Hakkınızda kısa bilgi...",
                  labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                  hintStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.5)),
                  filled: true,
                  fillColor: colorScheme.surface,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: BorderSide(color: colorScheme.onSurface.withOpacity(0.25)),
                  ),
                  focusedBorder: const OutlineInputBorder(
                    borderRadius: BorderRadius.all(Radius.circular(12)),
                    borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
                  ),
                ),
              ),
            ],
            SizedBox(height: 20.h),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () async {
                  try {
                    final firestoreService = ref.read(firestoreServiceProvider);
                    final updatedUser = user.copyWith(
                      displayName: displayNameController.text.trim(),
                      phoneNumber: phoneController.text.trim().isNotEmpty ? phoneController.text.trim() : null,
                      bio: bioController.text.trim().isNotEmpty ? bioController.text.trim() : null,
                      updatedAt: DateTime.now(),
                    );
                    await firestoreService.updateUser(updatedUser);
                    
                    ref.invalidate(currentUserModelProvider);
                    
                    if (context.mounted) {
                      Navigator.pop(context);
                      showThemedSnackBar(context, "Profil güncellendi!", type: FeedbackType.success);
                    }
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(context, "Profil güncellenirken hata oluştu: $e", type: FeedbackType.error);
                    }
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: colorScheme.primary,
                  foregroundColor: colorScheme.onPrimary,
                  padding: EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: const Text("Değişiklikleri Kaydet"),
              ),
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
      showThemedSnackBar(context, "Giriş yapmalısınız", type: FeedbackType.error);
      return;
    }

    final picker = ImagePicker();
    final picked = await picker.pickImage(source: ImageSource.gallery, imageQuality: 80);
    if (picked == null) return;

    try {
      final file = File(picked.path);
      final storageRef = FirebaseStorage.instance.ref().child('users/${user.uid}/profile.jpg');
      final uploadTask = storageRef.putFile(
        file,
        SettableMetadata(contentType: 'image/jpeg'),
      );
      final snapshot = await uploadTask.whenComplete(() {});
      final url = await snapshot.ref.getDownloadURL();

      await user.updatePhotoURL(url);

      final current = await ref.read(currentUserModelProvider.future);
      if (current != null) {
        final updated = current.copyWith(photoUrl: url, updatedAt: DateTime.now());
        await ref.read(firestoreServiceProvider).updateUser(updated);
        ref.invalidate(currentUserModelProvider);
      }

      if (context.mounted) {
        showThemedSnackBar(context, "Profil fotoğrafı güncellendi", type: FeedbackType.success);
      }
    } on FirebaseException catch (e) {
      if (context.mounted) {
        showThemedSnackBar(context, "Yükleme hatası: ${e.code} ${e.message}", type: FeedbackType.error);
      }
    } catch (e) {
      if (context.mounted) {
        showThemedSnackBar(context, "Yükleme hatası: $e", type: FeedbackType.error);
      }
    }
  }
}