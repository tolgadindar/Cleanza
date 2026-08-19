import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import 'address_screen.dart';

class ProviderWorkAreasScreen extends ConsumerWidget {
  const ProviderWorkAreasScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colorScheme = Theme.of(context).colorScheme;
    final currentUserAsync = ref.watch(currentUserModelProvider);

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Çalışma Bölgeleri',
      ),
      body: currentUserAsync.when(
        data: (user) {
          if (user == null) {
            return Center(
              child: Text(
                "Giriş yapmalısınız",
                style: TextStyle(color: colorScheme.onBackground),
              ),
            );
          }

          final city = user.city ?? "";
          final district = user.district ?? "";
          final address = user.address ?? "";
          final serviceAreas = user.serviceAreas ?? [];

          return SingleChildScrollView(
            padding: EdgeInsets.all(24.w),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  "Hizmet Verdiğiniz Bölgeler",
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                    color: colorScheme.onBackground,
                  ),
                ),
                SizedBox(height: 8.h),
                Text(
                  "Ana adresiniz ve çalıştığınız bölgeler müşteriler tarafından görülebilir",
                  style: TextStyle(
                    color: colorScheme.onBackground.withOpacity(0.75),
                    fontSize: 13,
                  ),
                ),
                SizedBox(height: 24.h),

                // Ana Adres Kartı
                Container(
                  padding: EdgeInsets.all(16.w),
                  decoration: BoxDecoration(
                    color: AppTheme.surfaceOlive,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: AppTheme.secondaryGrey.withOpacity(0.3),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            Icons.home,
                            color: AppTheme.accentMustard,
                            size: 20,
                          ),
                          SizedBox(width: 8.w),
                          Text(
                            "Ana Adres",
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 14,
                              color: colorScheme.onSurface,
                            ),
                          ),
                        ],
                      ),
                      SizedBox(height: 12.h),
                      if (city.isNotEmpty || district.isNotEmpty)
                        Text(
                          "$district${district.isNotEmpty && city.isNotEmpty ? ', ' : ''}$city",
                          style: TextStyle(
                            fontSize: 14,
                            color: colorScheme.onSurface,
                          ),
                        ),
                      if (address.isNotEmpty) ...[
                        SizedBox(height: 4.h),
                        Text(
                          address,
                          style: TextStyle(
                            fontSize: 13,
                            color: colorScheme.onSurface.withOpacity(0.8),
                          ),
                        ),
                      ],
                      if (city.isEmpty && district.isEmpty && address.isEmpty)
                        Text(
                          "Henüz adres eklenmemiş",
                          style: TextStyle(
                            fontSize: 13,
                            color: colorScheme.onSurface.withOpacity(0.6),
                            fontStyle: FontStyle.italic,
                          ),
                        ),
                    ],
                  ),
                ),
                SizedBox(height: 16.h),

                // Adres Güncelle Butonu
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (context) => const AddressScreen(),
                        ),
                      );
                    },
                    icon: Icon(
                      Icons.edit_location_alt,
                      color: colorScheme.onPrimary,
                    ),
                    label: Text(
                      "Adres Güncelle",
                      style: TextStyle(
                        color: colorScheme.onPrimary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: colorScheme.primary,
                      padding: EdgeInsets.symmetric(vertical: 14),
                      side: BorderSide(
                        color: colorScheme.primary.withOpacity(0.6),
                        width: 1.5,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                  ),
                ),
                SizedBox(height: 32.h),

                // Çalışma Bölgeleri Listesi
                Text(
                  "Çalıştığınız Bölgeler",
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: colorScheme.onBackground,
                  ),
                ),
                SizedBox(height: 12.h),

                if (serviceAreas.isEmpty)
                  Container(
                    padding: EdgeInsets.all(24.w),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppTheme.secondaryGrey.withOpacity(0.3),
                      ),
                    ),
                    child: Column(
                      children: [
                        Icon(
                          Icons.location_off,
                          size: 48,
                          color: AppTheme.secondaryGrey,
                        ),
                        SizedBox(height: 12.h),
                        Text(
                          "Henüz çalışma bölgesi eklenmemiş",
                          style: TextStyle(
                            color: colorScheme.onSurface.withOpacity(0.8),
                            fontSize: 14,
                          ),
                          textAlign: TextAlign.center,
                        ),
                        SizedBox(height: 8.h),
                        Text(
                          "Ana adresiniz çalışma bölgeniz olarak kullanılacak",
                          style: TextStyle(
                            color: colorScheme.onSurface.withOpacity(0.6),
                            fontSize: 12,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ],
                    ),
                  )
                else
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: serviceAreas.map((area) {
                      return Chip(
                        label: Text(area),
                        backgroundColor: AppTheme.primaryOlive.withOpacity(
                          0.18,
                        ),
                        labelStyle: TextStyle(
                          color: colorScheme.onSurface,
                          fontWeight: FontWeight.w600,
                          fontSize: 13,
                        ),
                        padding: EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(20),
                          side: BorderSide(
                            color: AppTheme.accentMustard.withOpacity(0.5),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
              ],
            ),
          );
        },
        loading: () => Center(child: CircularProgressIndicator()),
        error: (_, __) => Center(child: Text("Hata oluştu")),
      ),
    );
  }
}
