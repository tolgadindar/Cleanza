import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/theme/app_theme.dart';
import '../core/users/public_display_name.dart';
import '../utils/feedback_utils.dart';
import 'chat_detail_screen.dart';
import '../features/auth/controller/firestore_provider.dart';

/// Müşterinin usta profiline baktığı ekran.
/// Tüm bilgiler Firestore'dan gelen gerçek kullanıcı verisiyle doldurulur.
class ProProfileScreen extends ConsumerWidget {
  final String providerId;
  const ProProfileScreen({super.key, required this.providerId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final providerAsync = ref.watch(userByIdProvider(providerId));

    return providerAsync.when(
      data: (provider) {
        if (provider == null) {
          return Scaffold(
            backgroundColor: AppTheme.backgroundOlive,
            appBar: AppBar(
              backgroundColor: AppTheme.backgroundOlive,
              foregroundColor: AppTheme.textCream,
              title: const Text("Usta Bulunamadı"),
            ),
            body: Center(
              child: Text(
                "Usta bilgisi bulunamadı",
                style: TextStyle(color: AppTheme.textCream),
              ),
            ),
          );
        }

        final name = PublicDisplayName.forProvider(provider);
        final ratingText = provider.rating != null ? provider.rating!.toStringAsFixed(1) : "--";
        final jobsText = provider.totalJobs?.toString() ?? "--";
        final services = provider.serviceCategories ?? [];
        final bio = provider.bio ?? "";

        return Scaffold(
          backgroundColor: AppTheme.backgroundOlive,
          body: CustomScrollView(
            slivers: [
              SliverAppBar(
                expandedHeight: 200,
                pinned: true,
                backgroundColor: AppTheme.backgroundOlive,
                leading: IconButton(
                  icon: const Icon(Icons.arrow_back_ios_new_rounded, color: AppTheme.textCream),
                  onPressed: () => Navigator.pop(context),
                ),
                flexibleSpace: FlexibleSpaceBar(
                  background: Container(
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(
                        colors: [AppTheme.backgroundOlive, AppTheme.surfaceOlive],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                    ),
                    child: Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          SizedBox(height: 40.h),
                          CircleAvatar(
                            radius: 45,
                            backgroundColor: AppTheme.surfaceOlive,
                            backgroundImage: provider.photoUrl != null ? NetworkImage(provider.photoUrl!) : null,
                            child: provider.photoUrl == null
                                ? Icon(Icons.person, size: 45, color: AppTheme.textCream.withOpacity(0.7))
                                : null,
                          ),
                          SizedBox(height: 12.h),
                          Text(
                            name,
                            style: const TextStyle(color: AppTheme.textCream, fontSize: 22, fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.all(24.w),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceAround,
                        children: [
                          _buildStat(ratingText, "Puan", AppTheme.accentMustard, Icons.star_rounded),
                          _buildStat(jobsText, "İş", AppTheme.textCream, Icons.work_outline_rounded),
                          _buildStat("-", "Deneyim", AppTheme.textCream, Icons.history_rounded),
                        ],
                      ),
                      SizedBox(height: 32.h),
                      Divider(color: AppTheme.secondaryGrey.withOpacity(0.25)),
                      SizedBox(height: 24.h),
                      const Text("Hakkında", style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.textCream)),
                      SizedBox(height: 12.h),
                      Text(
                        bio.isNotEmpty ? bio : "Usta henüz kendini tanıtmadı.",
                        style: TextStyle(color: AppTheme.textCream.withOpacity(0.75), height: 1.5, fontSize: 14),
                      ),
                      SizedBox(height: 32.h),
                      const Text("Hizmetler", style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.textCream)),
                      SizedBox(height: 12.h),
                      services.isNotEmpty
                          ? Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: services.map((s) => _buildChip(s)).toList(),
                            )
                          : Text("Hizmet alanı belirtilmedi", style: TextStyle(color: AppTheme.textCream.withOpacity(0.7))),
                      SizedBox(height: 32.h),
                      const Text("Tamamlanan İşler", style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.textCream)),
                      SizedBox(height: 12.h),
                      Text("Portfolyo eklenmedi.", style: TextStyle(color: AppTheme.textCream.withOpacity(0.7))),
                      SizedBox(height: 32.h),
                      const Text("Müşteri Yorumları", style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.textCream)),
                      SizedBox(height: 12.h),
                      Center(
                        child: Padding(
                          padding: EdgeInsets.all(20.w),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.reviews_outlined, size: 50, color: AppTheme.textCream.withOpacity(0.7)),
                              SizedBox(height: 12.h),
                              Text("Henüz yorum yok", style: TextStyle(color: AppTheme.textCream.withOpacity(0.85), fontSize: 14)),
                            ],
                          ),
                        ),
                      ),
                      SizedBox(height: 80.h),
                    ],
                  ),
                ),
              ),
            ],
          ),
          // İletişim butonları kaldırıldı (Gizlilik ve Akış gereği)
          // bottomNavigationBar: Container(...),
        );
      },
      loading: () => const Scaffold(body: Center(child: CircularProgressIndicator())),
      error: (err, _) => Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(backgroundColor: AppTheme.backgroundOlive, foregroundColor: AppTheme.textCream, title: const Text("Usta Profili")),
        body: Center(child: Text("Hata: $err", style: const TextStyle(color: AppTheme.textCream))),
      ),
    );
  }

  Widget _buildStat(String value, String label, Color color, IconData icon) {
    return Column(
      children: [
        Container(
          padding: EdgeInsets.all(10.w),
          decoration: BoxDecoration(
            color: color.withOpacity(0.1),
            shape: BoxShape.circle,
          ),
          child: Icon(icon, color: color, size: 22),
        ),
        SizedBox(height: 8.h),
        Text(value, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppTheme.textCream)),
        Text(label, style: TextStyle(fontSize: 12, color: AppTheme.textCream.withOpacity(0.7))),
      ],
    );
  }

  Widget _buildChip(String text) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
      ),
      child: Text(text, style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w600)),
    );
  }
}