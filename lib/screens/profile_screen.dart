import 'package:flutter/material.dart';
import 'dart:io';
import 'package:cloud_firestore/cloud_firestore.dart';


import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:image_picker/image_picker.dart';
import 'favorite_providers_screen.dart';
import 'chat_detail_screen.dart';
import 'role_selection_screen.dart';
import 'login_screen.dart';
import 'contract_screen.dart';
import 'address_screen.dart'; // Yeni eklenen import
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../utils/turkish_cities.dart'; // Türkiye'nin 81 ili
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../config/support_config.dart';

// --- ANA PROFİL EKRANI ---
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const Color kNavyBlue = Color(0xFF0F172A);
    const Color kRed = Color(0xFFEF4444);
    
    Future<void> _pickAndUploadPhoto() async {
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
          // ref.invalidate(currentUserModelProvider); // Stream otomatik günceller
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

    final currentUserAsync = ref.watch(currentUserModelProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        backgroundColor: AppTheme.backgroundOlive,
        foregroundColor: AppTheme.textCream,
        elevation: 0,
        centerTitle: false,
        automaticallyImplyLeading: false, 
        title: const Text(
          "Profilim",
          style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold, fontSize: 24),
        ),
        actions: [
          IconButton(
            onPressed: () {
              Navigator.push(context, MaterialPageRoute(builder: (context) => const NotificationSettingsScreen()));
            }, 
            icon: const Icon(Icons.settings_outlined, color: kNavyBlue),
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
                                    loadingBuilder: (context, child, loadingProgress) {
                                      if (loadingProgress == null) return child;
                                      return Center(
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: AppTheme.accentMustard,
                                        ),
                                      );
                                    },
                                    errorBuilder: (context, error, stackTrace) {
                                      return Icon(Icons.person, size: 40, color: AppTheme.textCream.withOpacity(0.9));
                                    },
                                  )
                                : Icon(Icons.person, size: 40, color: AppTheme.textCream.withOpacity(0.9)),
                          ),
                        ),
                      ),
                      Positioned(
                        bottom: 0,
                        right: 0,
                        child: Container(
                          decoration: BoxDecoration(
                            color: kNavyBlue,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          padding: EdgeInsets.all(4.w),
                          child: const Icon(Icons.camera_alt, size: 14, color: AppTheme.textCream),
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
                            if (userModel?.displayName?.isNotEmpty == true) return userModel!.displayName!;
                            if (authUser?.displayName?.isNotEmpty == true) return authUser!.displayName!;
                            if (authUser?.email?.isNotEmpty == true) return authUser!.email!;
                            return "Kullanıcı";
                          })(),
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppTheme.textCream),
                        ),
                        SizedBox(height: 2.h),
                        Text(
                          currentUserAsync.value?.email ?? "",
                          style: TextStyle(color: AppTheme.textCream.withOpacity(0.85), fontSize: 14),
                        ),
                        SizedBox(height: 2.h),
                        Text(
                          _buildCompactLocation(currentUserAsync.value?.city, currentUserAsync.value?.district),
                          style: TextStyle(color: AppTheme.textCream.withOpacity(0.9), fontSize: 13, fontWeight: FontWeight.w600),
                        ),
                        if (currentUserAsync.value?.phoneNumber != null && currentUserAsync.value!.phoneNumber!.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(
                              currentUserAsync.value!.phoneNumber!,
                              style: TextStyle(color: AppTheme.textCream.withOpacity(0.85), fontSize: 14),
                            ),
                          ),
                        SizedBox(height: 4.h),
                        Container(
                          padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(color: kNavyBlue, borderRadius: BorderRadius.circular(10)),
                          child: const Text(
                            "Doğrulanmış Üye",
                            style: TextStyle(color: AppTheme.textCream, fontSize: 10, fontWeight: FontWeight.bold),
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: Icon(Icons.edit_outlined, color: AppTheme.textCream.withOpacity(0.9)),
                    onPressed: () => _showEditProfileSheet(context, ref),
                  ),
                ],
              ),
            ),

            SizedBox(height: 20.h),

            // Hakkımda (Müşteri)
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
                    style: TextStyle(color: AppTheme.textCream.withOpacity(0.85), fontSize: 13, height: 1.4),
                  ),
                ],
              ),
            ),

            SizedBox(height: 32.h),

            // 2. MENÜLER
            _buildSectionHeader("Hesap Ayarları"),
            
            _buildMenuItem(
              context,
              icon: Icons.location_on_outlined,
              title: "Adreslerim",
              subtitle: "Ev, Ofis",
              color: kNavyBlue,
              destination: const AddressScreen(),
            ),

            
            // TAKİP EDİLEN USTALAR (Artık import edilen dosyadan çalışıyor)
            _buildMenuItem(
              context,
              icon: Icons.favorite_border_rounded,
              title: "Takip Ettiğim Ustalar",
              subtitle: "", // Firestore'dan çekilecek
              color: kNavyBlue,
              destination: const FavoriteProvidersScreen(),
            ),

            _buildMenuItem(
              context,
              icon: Icons.notifications_outlined,
              title: "Bildirimler",
              subtitle: "Açık",
              color: kNavyBlue,
              destination: const NotificationSettingsScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.lock_outline_rounded,
              title: "Gizlilik & Güvenlik",
              subtitle: "",
              color: kNavyBlue,
              destination: const PrivacyPolicyScreen(),
            ),
            _buildMenuItem(
              context,
              icon: Icons.description_outlined,
              title: "Sözleşme / Haklar",
              subtitle: "",
              color: kNavyBlue,
              destination: const ContractScreen(),
            ),

            SizedBox(height: 24.h),

            _buildSectionHeader("Destek"),
            
            _buildMenuItem(
              context,
              icon: Icons.headset_mic_outlined,
              title: "Canlı Destek",
              subtitle: "7/24",
              color: kNavyBlue,
              destination: const SupportScreen(),
            ),
            
            SizedBox(height: 24.h),

            // Çıkış Yap
            ListTile(
              onTap: () => _showLogoutDialog(context, ref),
              contentPadding: EdgeInsets.zero,
              leading: Container(
                padding: EdgeInsets.all(10.w),
                decoration: BoxDecoration(color: kRed.withOpacity(0.1), shape: BoxShape.circle),
                child: Icon(Icons.logout_rounded, color: kRed),
              ),
              title: Text("Çıkış Yap", style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16, color: kRed)),
            ),
            
            SizedBox(height: 16.h),
            Center(
              child: Column(
                children: [
                  Text("Cleanza v1.0.0", style: TextStyle(color: AppTheme.textCream.withOpacity(0.6), fontSize: 12)),
                  SizedBox(height: 8.h),
                  TextButton(
                    onPressed: () async {
                      final uri = Uri.parse("https://birtakimyazilim.com/");
                      try {
                        await launchUrl(uri, mode: LaunchMode.externalApplication);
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
                      foregroundColor: const Color(0xFFA5A58D).withOpacity(0.9),
                      overlayColor: const Color(0xFFA5A58D).withOpacity(0.25),
                    ),
                    child: Text(
                      "© 2026 Bir Takım Yazılım",
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: const Color(0xFFA5A58D).withOpacity(0.9),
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
      showThemedSnackBar(context, "Profil bilgileri yüklenemedi, lütfen tekrar deneyin.", type: FeedbackType.error);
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
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom + 20, 
          left: 20, right: 20, top: 20
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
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
              style: const TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: "Ad Soyad",
                labelStyle: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
                filled: true,
                fillColor: AppTheme.surfaceOlive,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.25)),
                ),
                focusedBorder: const OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(12)),
                  borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
                ),
              ),
            ),
            SizedBox(height: 16.h),
            TextField(
              style: const TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: "E-posta",
                hintText: user.email,
                enabled: false,
                labelStyle: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
                filled: true,
                fillColor: AppTheme.surfaceOlive,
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
            SizedBox(height: 16.h),
            TextField(
              controller: bioController,
              maxLines: 3,
              style: TextStyle(color: colorScheme.onSurface),
              decoration: InputDecoration(
                labelText: "Hakkımda",
                hintText: "Kendinizi kısaca tanıtın...",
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
            SizedBox(height: 20.h),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () async {
                  try {
                    if (displayNameController.text.trim().isEmpty) {
                      showThemedSnackBar(context, "Ad Soyad alanı boş bırakılamaz", type: FeedbackType.error);
                      return;
                    }
                    if (phoneController.text.trim().isEmpty) {
                      showThemedSnackBar(context, "Telefon alanı boş bırakılamaz", type: FeedbackType.error);
                      return;
                    }

                    final firestoreService = ref.read(firestoreServiceProvider);
                    final updatedUser = user.copyWith(
                      displayName: displayNameController.text.trim(),
                      phoneNumber: phoneController.text.trim(),
                      bio: bioController.text.trim().isNotEmpty ? bioController.text.trim() : null,
                      updatedAt: DateTime.now(),
                    );
                    await firestoreService.updateUser(updatedUser);
                    
                    // FirebaseAuth profilini de güncelle (Fallback için ve tutarlılık için)
                    final authUser = FirebaseAuth.instance.currentUser;
                    if (authUser != null) {
                      await authUser.updateDisplayName(displayNameController.text.trim());
                      // E-posta güncelleme işlemi hassastır (re-auth gerekir), o yüzden burada sadece DisplayName
                      await authUser.reload(); 
                    }

                    // Provider'ı yenilemeye gerek yok (Stream otomatik dinliyor), 
                    // invalidate edince loading'e düşüp eski auth verisini gösterebiliyor.
                    // ref.invalidate(currentUserModelProvider);
                    
                    if (context.mounted) {
                      Navigator.pop(context);
                      showThemedSnackBar(context, "Profil güncellendi!", type: FeedbackType.success);
                    }
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(context, "Hata: ${e.toString()}", type: FeedbackType.error);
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
              decoration: BoxDecoration(color: color.withOpacity(0.05), shape: BoxShape.circle),
              child: Icon(icon, color: color, size: 22),
            ),
            SizedBox(width: 16.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16, color: AppTheme.textCream)),
              if (subtitle.isNotEmpty) Text(subtitle, style: TextStyle(color: AppTheme.textCream.withOpacity(0.7), fontSize: 12)),
                ],
              ),
            ),
        Icon(Icons.arrow_forward_ios_rounded, size: 16, color: AppTheme.textCream.withOpacity(0.6)),
          ],
        ),
      ),
    );
  }

  void _showLogoutDialog(BuildContext context, WidgetRef ref) {
    showModalBottomSheet(
      context: context,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (context) => Padding(
        padding: EdgeInsets.all(30.w),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text("Çıkış Yap", style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AppTheme.textCream)),
            SizedBox(height: 10.h),
            Text(
              "Hesabından çıkış yapmak istediğine emin misin?",
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.textCream.withOpacity(0.8)),
            ),
            SizedBox(height: 24.h),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context),
                    style: OutlinedButton.styleFrom(
                      padding: EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      side: BorderSide(color: AppTheme.textCream.withOpacity(0.4)),
                    ),
                    child: const Text("Vazgeç", style: TextStyle(color: AppTheme.textCream)),
                  ),
                ),
                SizedBox(width: 16.w),
                Expanded(
                  child: ElevatedButton(
                    onPressed: () async {
                      Navigator.pop(context); // dialog kapat
                      try {
                        await ref.read(authControllerProvider).signOut();
                        if (context.mounted) {
                          Navigator.pushAndRemoveUntil(
                            context,
                            MaterialPageRoute(builder: (_) => const RoleSelectionScreen()),
                            (route) => false,
                          );
                        }
                      } catch (e) {
                        if (context.mounted) {
                          showThemedSnackBar(context, 'Çıkış yapılamadı: $e', type: FeedbackType.error);
                        }
                      }
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFEF4444),
                      padding: EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
        child: const Text("Çıkış Yap", style: TextStyle(color: AppTheme.textCream)),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

// --- ALT EKRANLAR ---

// 1. ADRESLERİM
// 1. ADRESLERİM (Harici dosya kullanılıyor: address_screen.dart)
// class AddressScreen silindi.

// 2. ÖDEME YÖNTEMLERİ
// 2. ÖDEME YÖNTEMLERİ (Kaldırıldı)
// class PaymentMethodsScreen silindi.

// 3. BİLDİRİM AYARLARI
class NotificationSettingsScreen extends StatefulWidget {
  const NotificationSettingsScreen({super.key});
  @override
  State<NotificationSettingsScreen> createState() => _NotificationSettingsScreenState();
}

class _NotificationSettingsScreenState extends State<NotificationSettingsScreen> {
  bool _pushEnabled = true;
  bool _smsEnabled = false;
  bool _emailEnabled = true;
  bool _isLoading = true;
  final Uri _footerUri = Uri.parse("https://birtakimyazilim.com/");

  @override
  void initState() {
    super.initState();
    _loadSettings();
  }

  Future<void> _loadSettings() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) {
      if (mounted) setState(() => _isLoading = false);
      return;
    }
    
    try {
      final doc = await FirebaseFirestore.instance
          .collection('users')
          .doc(user.uid)
          .collection('settings')
          .doc('notifications')
          .get();
          
      if (doc.exists && doc.data() != null) {
        final data = doc.data()!;
        if (mounted) {
          setState(() {
            _pushEnabled = data['push'] ?? true;
            _smsEnabled = data['sms'] ?? false;
            _emailEnabled = data['email'] ?? true;
          });
        }
      }
    } catch (e) {
      debugPrint("Settings load error: $e");
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _saveSetting(String key, bool value) async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return;
    
    setState(() {
      if (key == 'push') _pushEnabled = value;
      if (key == 'sms') _smsEnabled = value;
      if (key == 'email') _emailEnabled = value;
    });

    try {
      await FirebaseFirestore.instance
          .collection('users')
          .doc(user.uid)
          .collection('settings')
          .doc('notifications')
          .set({
             key: value,
             'updatedAt': FieldValue.serverTimestamp(),
          }, SetOptions(merge: true));
    } catch (e) {
       debugPrint("Settings save error: $e");
    }
  }

  Future<void> _openFooterLink() async {
    try {
      final launched = await launchUrl(_footerUri, mode: LaunchMode.externalApplication);
      if (!launched && mounted) {
        showThemedSnackBar(context, "Bağlantı açılamadı", type: FeedbackType.error);
      }
    } catch (_) {
      if (mounted) {
        showThemedSnackBar(context, "Bağlantı açılamadı", type: FeedbackType.error);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    const footerColor = Color(0xFF6B705C);

    if (_isLoading) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          title: const Text("Bildirimler", style: TextStyle(color: AppTheme.textCream)),
          backgroundColor: AppTheme.backgroundOlive,
          elevation: 0,
          leading: const BackButton(color: AppTheme.textCream),
        ),
        body: const Center(child: CircularProgressIndicator(color: AppTheme.accentMustard)),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text("Bildirimler", style: TextStyle(color: AppTheme.textCream)),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppTheme.textCream),
      ),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 32),
        children: [
          SwitchListTile(
            activeColor: AppTheme.accentMustard,
            title: const Text("Uygulama Bildirimleri", style: TextStyle(color: AppTheme.textCream)),
            subtitle: const Text("Sipariş durumu hakkında anlık bildirim al.", style: TextStyle(color: AppTheme.textCream)),
            value: _pushEnabled,
            onChanged: (val) => _saveSetting('push', val),
          ),
          Divider(color: AppTheme.secondaryGrey.withOpacity(0.4)),
          SwitchListTile(
            activeColor: AppTheme.accentMustard,
            title: const Text("SMS Bildirimleri", style: TextStyle(color: AppTheme.textCream)),
            subtitle: const Text("Acil durumlar için SMS al.", style: TextStyle(color: AppTheme.textCream)),
            value: _smsEnabled,
            onChanged: (val) => _saveSetting('sms', val),
          ),
          Divider(color: AppTheme.secondaryGrey.withOpacity(0.4)),
          SwitchListTile(
            activeColor: AppTheme.accentMustard,
            title: const Text("E-posta Bülteni", style: TextStyle(color: AppTheme.textCream)),
            subtitle: const Text("Kampanya ve indirimlerden haberdar ol.", style: TextStyle(color: AppTheme.textCream)),
            value: _emailEnabled,
            onChanged: (val) => _saveSetting('email', val),
          ),
          SizedBox(height: 40.h),
          Center(
            child: TextButton(
              onPressed: _openFooterLink,
              style: TextButton.styleFrom(
                padding: EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                minimumSize: Size.zero,
                foregroundColor: footerColor.withOpacity(0.7),
                overlayColor: footerColor.withOpacity(0.2),
              ),
              child: Text(
                "© 2026 Bir Takım Yazılım",
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w300,
                  color: footerColor.withOpacity(0.7),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// 4. GİZLİLİK POLİTİKASI
class PrivacyPolicyScreen extends StatelessWidget {
  const PrivacyPolicyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    
    Widget sectionTitle(String text) {
      return Padding(
        padding: const EdgeInsets.only(top: 24, bottom: 8),
        child: Text(
          text,
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: colorScheme.onBackground),
        ),
      );
    }
    
    Widget paragraph(String text) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Text(
          text,
          style: TextStyle(color: colorScheme.onBackground.withOpacity(0.85), height: 1.6, fontSize: 14),
        ),
      );
    }
    
    Widget bulletPoint(String text) {
      return Padding(
        padding: const EdgeInsets.only(left: 16, bottom: 6),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text("• ", style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.bold)),
            Expanded(child: Text(text, style: TextStyle(color: colorScheme.onBackground.withOpacity(0.85), height: 1.5, fontSize: 14))),
          ],
        ),
      );
    }
    
    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: Text("Gizlilik Politikası", style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.bold)),
        backgroundColor: colorScheme.background,
        elevation: 0,
        iconTheme: IconThemeData(color: colorScheme.onBackground),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Başlık ve Son Güncelleme
            Container(
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text("CLEANZA GİZLİLİK POLİTİKASI", style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: colorScheme.onBackground)),
                  SizedBox(height: 8.h),
                  Text("Son Güncelleme: 17 Ocak 2026", style: TextStyle(color: colorScheme.onBackground.withOpacity(0.7), fontSize: 12)),
                  SizedBox(height: 12.h),
                  Text(
                    "Bu Gizlilik Politikası, Cleanza mobil uygulaması ve web hizmetleri ('Platform') aracılığıyla toplanan, işlenen ve saklanan kişisel verilerinizin nasıl kullanıldığını açıklamaktadır.",
                    style: TextStyle(color: colorScheme.onBackground.withOpacity(0.85), height: 1.5, fontSize: 14),
                  ),
                ],
              ),
            ),
            
            sectionTitle("1. VERİ SORUMLUSU"),
            paragraph("Bir Takım Yazılım Ltd. Şti. ('Şirket') olarak, 6698 sayılı Kişisel Verilerin Korunması Kanunu ('KVKK') kapsamında veri sorumlusu sıfatıyla kişisel verilerinizi işlemekteyiz."),
            paragraph("İletişim: cleanza.app@gmail.com"),
            
            sectionTitle("2. TOPLANAN KİŞİSEL VERİLER"),
            paragraph("Platform üzerinden aşağıdaki kişisel veriler toplanabilir:"),
            bulletPoint("Kimlik Bilgileri: Ad, soyad, T.C. kimlik numarası (hizmet sağlayıcılar için)"),
            bulletPoint("İletişim Bilgileri: E-posta adresi, telefon numarası, adres"),
            bulletPoint("Finansal Bilgiler: IBAN, ödeme geçmişi, fatura bilgileri"),
            bulletPoint("Konum Verileri: Hizmet eşleşmesi için yaklaşık veya kesin konum"),
            bulletPoint("Cihaz Bilgileri: IP adresi, cihaz modeli, işletim sistemi, uygulama sürümü"),
            bulletPoint("Kullanım Verileri: Uygulama içi etkileşimler, arama geçmişi, tercihler"),
            bulletPoint("Görsel Veriler: Profil fotoğrafı, portfolyo görselleri, iş fotoğrafları"),
            
            sectionTitle("3. VERİLERİN İŞLENME AMAÇLARI"),
            paragraph("Kişisel verileriniz aşağıdaki amaçlarla işlenmektedir:"),
            bulletPoint("Hesap oluşturma ve kimlik doğrulama işlemleri"),
            bulletPoint("Müşteri ile hizmet sağlayıcı eşleşmesi"),
            bulletPoint("Ödeme işlemlerinin gerçekleştirilmesi ve takibi"),
            bulletPoint("Güvenli platform deneyimi sağlanması"),
            bulletPoint("Yasal yükümlülüklerin yerine getirilmesi (vergi, fatura vb.)"),
            bulletPoint("Hizmet kalitesinin iyileştirilmesi ve analiz"),
            bulletPoint("İletişim ve bildirim gönderimi"),
            bulletPoint("Uyuşmazlık çözümü ve müşteri destek hizmetleri"),
            
            sectionTitle("4. KONUM VERİLERİ VE GÜVENLİK"),
            paragraph("Konum verileriniz, size en yakın hizmet sağlayıcıları önermek ve hizmet teslimatını kolaylaştırmak amacıyla kullanılır."),
            paragraph("Güvenlik Önlemleri:"),
            bulletPoint("Ödeme yapılmadan önce kesin adres bilgisi hizmet sağlayıcıyla paylaşılmaz."),
            bulletPoint("Teklif aşamasında yalnızca yaklaşık konum (ilçe/mahalle düzeyinde) gösterilir."),
            bulletPoint("Ödeme onaylandıktan sonra detaylı adres bilgisi açılır."),
            bulletPoint("Konum verileri şifreli olarak saklanır ve yalnızca gerekli süre boyunca tutulur."),
            
            sectionTitle("5. ÖDEME VE FİNANSAL VERİLER"),
            paragraph("Ödeme işlemleri, PCI-DSS uyumlu ödeme altyapı sağlayıcısı iyzico aracılığıyla gerçekleştirilir."),
            bulletPoint("Kredi kartı bilgileriniz Cleanza sunucularında saklanmaz."),
            bulletPoint("Ödeme verileri SSL/TLS şifrelemesi ile korunur."),
            bulletPoint("Hizmet sağlayıcıların komisyon düşülmüş ödemeleri escrow (emanet) sisteminde saklanır ve iş tamamlandığında aktarılır."),
            bulletPoint("IBAN ve vergi bilgileri yasal yükümlülükler için saklanır."),
            
            sectionTitle("6. VERİ PAYLAŞIMI"),
            paragraph("Kişisel verileriniz aşağıdaki durumlar dışında üçüncü taraflarla paylaşılmaz:"),
            bulletPoint("Hizmet Sağlayıcılar: İşin gerçekleştirilmesi için gerekli bilgiler (ödeme sonrası)"),
            bulletPoint("Ödeme İşlemcileri: iyzico ile ödeme işlemleri için"),
            bulletPoint("Yasal Zorunluluklar: Mahkeme kararı, resmi kurum talepleri"),
            bulletPoint("Alt Yükleniciler: Hosting, analitik, bildirim servisleri (veri işleme sözleşmeleri kapsamında)"),
            paragraph("Verileriniz Türkiye dışına aktarılmaz. Tüm sunucular Türkiye'de konuşlandırılmıştır."),
            
            sectionTitle("7. VERİ SAKLAMA SÜRESİ"),
            paragraph("Kişisel verileriniz, işleme amacının gerektirdiği süre boyunca veya yasal zorunluluklar çerçevesinde saklanır:"),
            bulletPoint("Hesap bilgileri: Hesap aktif olduğu sürece ve silinme talebinden 30 gün sonra"),
            bulletPoint("İşlem kayıtları: 10 yıl (Vergi Usul Kanunu)"),
            bulletPoint("Ödeme verileri: 10 yıl (Türk Ticaret Kanunu)"),
            bulletPoint("İletişim kayıtları: 3 yıl"),
            bulletPoint("Konum verileri: İş tamamlandıktan 90 gün sonra anonim hale getirilir"),
            
            sectionTitle("8. HAKLARINIZ (KVKK Madde 11)"),
            paragraph("6698 sayılı KVKK kapsamında aşağıdaki haklara sahipsiniz:"),
            bulletPoint("Kişisel verilerinizin işlenip işlenmediğini öğrenme"),
            bulletPoint("İşlenmişse buna ilişkin bilgi talep etme"),
            bulletPoint("İşlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme"),
            bulletPoint("Yurt içinde/dışında aktarıldığı üçüncü kişileri bilme"),
            bulletPoint("Eksik veya yanlış işlenmişse düzeltilmesini isteme"),
            bulletPoint("KVKK Madde 7 şartları sağlandığında silinmesini/yok edilmesini isteme"),
            bulletPoint("Düzeltme/silme işlemlerinin üçüncü kişilere bildirilmesini isteme"),
            bulletPoint("Otomatik analiz ile aleyhinize bir sonucun çıkmasına itiraz etme"),
            bulletPoint("Kanuna aykırı işleme sebebiyle zarara uğramanız halinde zararın giderilmesini talep etme"),
            
            sectionTitle("9. ÇEREZLER VE İZLEME"),
            paragraph("Web sitemiz ve uygulamamız, kullanıcı deneyimini iyileştirmek amacıyla çerez ve benzer teknolojiler kullanabilir:"),
            bulletPoint("Zorunlu Çerezler: Oturum yönetimi, güvenlik"),
            bulletPoint("Analitik Çerezler: Kullanım istatistikleri (Firebase Analytics)"),
            bulletPoint("Tercih Çerezleri: Dil ve görünüm tercihleri"),
            paragraph("Çerez tercihlerinizi tarayıcı ayarlarından yönetebilirsiniz."),
            
            sectionTitle("10. GÜVENLİK ÖNLEMLERİ"),
            paragraph("Verilerinizi korumak için aşağıdaki önlemler alınmaktadır:"),
            bulletPoint("SSL/TLS şifrelemeli veri iletimi"),
            bulletPoint("Firebase Authentication ile güvenli kimlik doğrulama"),
            bulletPoint("Firestore güvenlik kuralları ile erişim kontrolü"),
            bulletPoint("Düzenli güvenlik denetimleri"),
            bulletPoint("Çalışan erişim yetkilendirmesi ve gizlilik eğitimleri"),
            bulletPoint("Veri yedekleme ve felaket kurtarma prosedürleri"),
            
            sectionTitle("11. ÇOCUKLARIN GİZLİLİĞİ"),
            paragraph("Platform, 18 yaşından küçük bireylerin kullanımına yönelik değildir. Bilerek 18 yaş altı bireylerin verilerini toplamıyoruz. Bu tür bir durumun tespiti halinde veriler derhal silinir."),
            
            sectionTitle("12. POLİTİKA DEĞİŞİKLİKLERİ"),
            paragraph("Bu Gizlilik Politikası zaman zaman güncellenebilir. Önemli değişiklikler için uygulama içi bildirim ve/veya e-posta yoluyla bilgilendirileceksiniz. Güncel politika her zaman uygulama içinden erişilebilir olacaktır."),
            
            sectionTitle("13. İLETİŞİM"),
            paragraph("Gizlilik politikamız veya kişisel verilerinizle ilgili sorularınız için:"),
            bulletPoint("E-posta: cleanza.app@gmail.com"),
            bulletPoint("Uygulama içi destek: Profil > Canlı Destek"),
            paragraph("KVKK kapsamındaki talepleriniz için yazılı başvurularınızı yukarıdaki e-posta adresine iletebilirsiniz. Başvurularınız en geç 30 gün içinde yanıtlanacaktır."),
            
            SizedBox(height: 40.h),
            
            // Alt Bilgi
            Container(
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.accentMustard.withOpacity(0.1),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.accentMustard.withOpacity(0.3)),
              ),
              child: Row(
                children: [
                  Icon(Icons.shield_outlined, color: AppTheme.accentMustard, size: 32),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text("Gizliliğiniz Bizim İçin Önemli", style: TextStyle(fontWeight: FontWeight.bold, color: colorScheme.onBackground)),
                        SizedBox(height: 4.h),
                        Text(
                          "Cleanza olarak verilerinizin güvenliği ve gizliliği konusunda en yüksek standartları uygulamayı taahhüt ediyoruz.",
                          style: TextStyle(color: colorScheme.onBackground.withOpacity(0.8), fontSize: 12, height: 1.4),
                        ),
                      ],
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
}

// 5. CANLI DESTEK
class SupportScreen extends ConsumerStatefulWidget {
  const SupportScreen({super.key});

  @override
  ConsumerState<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends ConsumerState<SupportScreen> {
  // Hazır cevaplar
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
      'answer': 'Acil Usta Lazım bölümünden en yakın ustayı çağırabilirsiniz.',
    },
  ];

  String? _selectedQuestion;
  bool _showWhatsApp = false; // Soru seçilince WhatsApp butonu gösterilecek

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: Text(
          "Canlı Destek",
          style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.bold),
        ),
        backgroundColor: colorScheme.background,
        elevation: 0,
        iconTheme: IconThemeData(color: colorScheme.onBackground),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Başlık
            Text(
              "Size nasıl yardımcı olabiliriz?",
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: colorScheme.onBackground,
              ),
            ),
            SizedBox(height: 24.h),

            // Hazır Cevaplar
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
                      border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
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
                        Icon(Icons.chevron_right, color: colorScheme.onSurface.withOpacity(0.7)),
                      ],
                    ),
                  ),
                ),
              );
            }).toList(),

            // Seçilen soru ve cevabı
            if (_selectedQuestion != null) ...[
              SizedBox(height: 24.h),
              Container(
                padding: EdgeInsets.all(16.w),
                decoration: BoxDecoration(
                  color: colorScheme.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.accentMustard.withOpacity(0.6)),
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
                      _quickReplies.firstWhere((r) => r['question'] == _selectedQuestion)['answer']!,
                      style: TextStyle(
                        color: colorScheme.onSurface.withOpacity(0.85),
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
              ),
            ],

            // WhatsApp'a yönlendirme (soru seçilince)
            if (_showWhatsApp) ...[
              SizedBox(height: 24.h),
              Container(
                padding: EdgeInsets.all(16.w),
                decoration: BoxDecoration(
                  color: AppTheme.primaryOlive.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.accentMustard.withOpacity(0.6)),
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
                        const message = 'Merhaba, Cleanza destek ekibine ulaşmak istiyorum.';
                        final whatsappUrl = 'https://wa.me/${supportWhatsappPhone}?text=${Uri.encodeComponent(message)}';
                        
                        try {
                          final url = Uri.parse(whatsappUrl);
                          if (await canLaunchUrl(url)) {
                            await launchUrl(url);
                          } else {
                            if (context.mounted) {
                              showThemedSnackBar(context, 'WhatsApp açılamadı', type: FeedbackType.error);
                            }
                          }
                        } catch (e) {
                          if (context.mounted) {
                            showThemedSnackBar(context, 'Hata: $e', type: FeedbackType.error);
                          }
                        }
                      },
                      icon: Icon(Icons.chat, color: colorScheme.onPrimary),
                      label: Text("WhatsApp'tan Yaz", style: TextStyle(color: colorScheme.onPrimary)),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.primaryOlive,
                        padding: EdgeInsets.symmetric(horizontal: 24, vertical: 12),
                      ),
                    ),
                  ],
                ),
              ),
            ],

            // Doğrudan sohbet başlat
            SizedBox(height: 24.h),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () async {
                  const message = 'Merhaba, Cleanza canlı destek ekibine bağlanmak istiyorum.';
                  final whatsappUrl = 'https://wa.me/$supportWhatsappPhone?text=${Uri.encodeComponent(message)}';
                  
                  try {
                    final url = Uri.parse(whatsappUrl);
                    // mode: LaunchMode.externalApplication is critical for WhatsApp
                    if (!await launchUrl(url, mode: LaunchMode.externalApplication)) { 
                        if (context.mounted) {
                           showThemedSnackBar(context, 'WhatsApp uygulaması bulunamadı.', type: FeedbackType.error);
                        }
                    }
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(context, 'Hata: $e', type: FeedbackType.error);
                    }
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF25D366), // WhatsApp Brand Color
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: const Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(Icons.chat, color: Colors.white),
                    SizedBox(width: 8),
                    Text("WhatsApp İle Bağlan", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}


// NOT: Favori Ustalar Sınıfı Buradan Kaldırıldı, Çünkü Ayrı Dosyada Var.