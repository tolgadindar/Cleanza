import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter/services.dart';
import '../core/constants/app_constants.dart';
import '../core/routing/staff_routing.dart';
import '../core/theme/app_theme.dart';
import 'register_screen.dart';

class RoleSelectionScreen extends ConsumerStatefulWidget {
  const RoleSelectionScreen({super.key});

  @override
  ConsumerState<RoleSelectionScreen> createState() =>
      _RoleSelectionScreenState();
}

class _RoleSelectionScreenState extends ConsumerState<RoleSelectionScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      StaffRouteGuard.redirectIfActiveStaff(
        context,
        ref,
        source: 'RoleSelectionScreen',
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return WillPopScope(
      onWillPop: () async {
        // Back basınca uygulamayı kapat (stack boş olduğu için assertion hatası olmasın)
        await SystemNavigator.pop();
        return false;
      },
      child: Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        body: SafeArea(
          child: LayoutBuilder(
            builder: (context, constraints) {
              final logoSize = (constraints.maxHeight * 0.20).clamp(
                120.0,
                168.0,
              );
              return SingleChildScrollView(
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: constraints.maxHeight),
                  child: Padding(
                    padding: EdgeInsets.symmetric(
                      horizontal: 24.0,
                      vertical: 8.0,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        SizedBox(
                          height: constraints.maxHeight * 0.005,
                        ), // Daha küçük üst boşluk
                        Center(
                          child: Column(
                            children: [
                              Image.asset(
                                AppConstants.logoPath,
                                width: logoSize,
                                height: logoSize,
                                fit: BoxFit.contain,
                                filterQuality: FilterQuality.high,
                              ),
                              SizedBox(height: 12.h),
                              const Text(
                                "Cleanza Platformu'na Hoş Geldin",
                                style: TextStyle(
                                  fontSize: 22, // Biraz küçültüldü
                                  fontWeight: FontWeight.bold,
                                  color: AppTheme.textCream,
                                ),
                                textAlign: TextAlign.center,
                              ),
                              SizedBox(height: 8.h),
                              const Text(
                                "Platformumuz üzerinden bağımsız hizmet sağlayıcılarıyla buluş.",
                                style: TextStyle(
                                  fontSize: 14,
                                  color: AppTheme.textCream,
                                ),
                                textAlign: TextAlign.center,
                              ),
                            ],
                          ),
                        ),
                        SizedBox(
                          height: constraints.maxHeight * 0.02,
                        ), // Daha küçük boşluk
                        // 1. SEÇENEK: HİZMET ALAN (MÜŞTERİ)
                        _buildRoleCard(
                          context,
                          title: "Platform üzerinden hizmet almak istiyorum",
                          subtitle:
                              "Bağımsız hizmet sağlayıcılardan teklif al, öde ve organizasyonu uygulamadan yönet.",
                          icon: Icons.search,
                          color: AppTheme.surfaceOlive,
                          iconColor: AppTheme.accentMustard,
                          onTap: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (context) =>
                                    RegisterScreen(userType: 'customer'),
                              ),
                            );
                          },
                        ),
                        SizedBox(height: 16.h),

                        // 2. SEÇENEK: HİZMET VEREN (USTA)
                        _buildRoleCard(
                          context,
                          title: "Platform üzerinden hizmet vermek istiyorum",
                          subtitle:
                              "Organizasyonu Cleanza sağlar; bağımsız sağlayıcı olarak teklif verip kazanç elde et.",
                          icon: Icons.handyman_rounded,
                          color: AppTheme.primaryOlive,
                          iconColor: AppTheme.textCream,
                          isDark: true,
                          onTap: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (context) =>
                                    RegisterScreen(userType: 'provider'),
                              ),
                            );
                          },
                        ),

                        SizedBox(height: 16.h),
                        const Text(
                          "Cleanza doğrudan hizmet sunmaz; bağımsız sağlayıcıları platformumuz üzerinden eşleştirir.",
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 11,
                          ), // Font küçültüldü
                        ),
                        SizedBox(height: 4.h),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }

  // Helper Widget (Yapısı biraz değişti: destination yerine onTap alıyor)
  Widget _buildRoleCard(
    BuildContext context, {
    required String title,
    required String subtitle,
    required IconData icon,
    required Color color,
    required Color iconColor,
    required VoidCallback onTap, // Tıklama fonksiyonu eklendi
    bool isDark = false,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: EdgeInsets.all(24.w),
        decoration: BoxDecoration(
          color: color,
          borderRadius: BorderRadius.circular(20),
          border: isDark
              ? null
              : Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.18),
              blurRadius: 22,
              offset: const Offset(0, 8),
            ),
          ],
        ),
        child: Row(
          children: [
            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: isDark
                    ? Colors.white.withOpacity(0.12)
                    : AppTheme.textCream.withOpacity(0.08),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, color: iconColor, size: 30),
            ),
            SizedBox(width: 20.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      color: isDark ? AppTheme.textCream : AppTheme.textCream,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    subtitle,
                    style: TextStyle(
                      fontSize: 13,
                      color: isDark
                          ? AppTheme.textCream.withOpacity(0.8)
                          : AppTheme.textCream.withOpacity(0.8),
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              Icons.arrow_forward_ios,
              color: isDark
                  ? AppTheme.textCream.withOpacity(0.7)
                  : AppTheme.textCream.withOpacity(0.7),
              size: 16,
            ),
          ],
        ),
      ),
    );
  }
}
