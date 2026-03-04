import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';

class ProviderServiceAreasScreen extends ConsumerStatefulWidget {
  const ProviderServiceAreasScreen({super.key});

  @override
  ConsumerState<ProviderServiceAreasScreen> createState() => _ProviderServiceAreasScreenState();
}

class _ProviderServiceAreasScreenState extends ConsumerState<ProviderServiceAreasScreen> {
  Set<String> _selectedCategories = {};
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    // Mevcut kategorileri yükle
    final currentUser = ref.read(currentUserModelProvider).value;
    if (currentUser?.serviceCategories != null) {
      _selectedCategories = currentUser!.serviceCategories!.toSet();
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final currentUserAsync = ref.watch(currentUserModelProvider);
    final categoriesAsync = ref.watch(categoriesProvider);

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: Text("Hizmet Alanlarım", style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.bold)),
        backgroundColor: colorScheme.background,
        elevation: 0,
        iconTheme: IconThemeData(color: colorScheme.onBackground),
      ),
      body: currentUserAsync.when(
        data: (user) {
          if (user == null) {
            return Center(child: Text("Giriş yapmalısınız", style: TextStyle(color: colorScheme.onBackground)));
          }

          // Mevcut seçili kategorileri güncelle
          if (user.serviceCategories != null && _selectedCategories.isEmpty) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              setState(() {
                _selectedCategories = user.serviceCategories!.toSet();
              });
            });
          }

          return Column(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  padding: EdgeInsets.all(24.w),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        "Uzmanlık Alanlarınızı Seçin",
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: colorScheme.onBackground,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      Text(
                        "Seçtiğiniz kategorilere göre ilanlar size gösterilecek ve müşteriler sizi bulabilecek",
                        style: TextStyle(
                          color: colorScheme.onBackground.withOpacity(0.75),
                          fontSize: 13,
                        ),
                      ),
                      SizedBox(height: 24.h),
                      categoriesAsync.when(
                        data: (categories) {
                          if (categories.isEmpty) {
                            return Center(
                              child: Padding(
                                padding: EdgeInsets.all(40.w),
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Icon(Icons.category_outlined, size: 60, color: AppTheme.secondaryGrey),
                                    SizedBox(height: 16.h),
                                    Text(
                                      "Henüz kategori bulunmuyor",
                                      style: TextStyle(color: colorScheme.onBackground.withOpacity(0.8), fontSize: 16),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          }

                          return Wrap(
                            spacing: 12,
                            runSpacing: 12,
                            children: categories.map((category) {
                              final categoryName = category['name'] as String? ?? '';
                              final categoryIcon = category['icon'] as String? ?? '';
                              final isSelected = _selectedCategories.contains(categoryName);

                              return InkWell(
                                onTap: () {
                                  setState(() {
                                    if (isSelected) {
                                      _selectedCategories.remove(categoryName);
                                    } else {
                                      _selectedCategories.add(categoryName);
                                    }
                                  });
                                },
                                borderRadius: BorderRadius.circular(12),
                                child: Container(
                                  padding: EdgeInsets.symmetric(
                                    horizontal: 16,
                                    vertical: 12,
                                  ),
                                  decoration: BoxDecoration(
                                    color: isSelected
                                        ? colorScheme.primary
                                        : AppTheme.surfaceOlive,
                                    borderRadius: BorderRadius.circular(12),
                                    border: Border.all(
                                      color: isSelected
                                          ? AppTheme.accentMustard
                                          : AppTheme.secondaryGrey.withOpacity(0.3),
                                      width: isSelected ? 2 : 1,
                                    ),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        _getIconFromString(categoryIcon),
                                        color: isSelected
                                            ? AppTheme.textCream
                                            : AppTheme.accentMustard,
                                        size: 20,
                                      ),
                                      SizedBox(width: 8.w),
                                      Text(
                                        categoryName,
                                        style: TextStyle(
                                          color: isSelected
                                              ? AppTheme.textCream
                                              : colorScheme.onSurface,
                                          fontWeight: FontWeight.w600,
                                          fontSize: 14,
                                        ),
                                      ),
                                      if (isSelected) ...[
                                        SizedBox(width: 8.w),
                                        Icon(
                                          Icons.check_circle,
                                            color: AppTheme.textCream,
                                          size: 18,
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              );
                            }).toList(),
                          );
                        },
                        loading: () => Center(
                          child: Padding(
                            padding: EdgeInsets.all(40.w),
                            child: CircularProgressIndicator(color: AppTheme.textCream),
                          ),
                        ),
                        error: (err, stack) => Center(
                          child: Padding(
                            padding: EdgeInsets.all(40.w),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(Icons.error_outline, size: 60, color: colorScheme.error),
                                SizedBox(height: 16.h),
                                Text(
                                  "Kategoriler yüklenemedi",
                                  style: TextStyle(color: colorScheme.error, fontSize: 16),
                                ),
                                SizedBox(height: 8.h),
                                Text(
                                  err.toString(),
                                  style: TextStyle(color: colorScheme.onBackground.withOpacity(0.7), fontSize: 12),
                                  textAlign: TextAlign.center,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      SizedBox(height: 100.h), // Alt buton için boşluk
                    ],
                  ),
                ),
              ),
              // Kaydet Butonu
              Container(
                padding: EdgeInsets.all(24.w),
                decoration: BoxDecoration(
                  color: colorScheme.surface,
                  boxShadow: [
                    BoxShadow(
                      color: colorScheme.shadow,
                      blurRadius: 10,
                      offset: const Offset(0, -5),
                    ),
                  ],
                ),
                child: SafeArea(
                  child: SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: _isSaving ? null : () => _saveCategories(context, ref, user.uid),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: colorScheme.primary,
                        foregroundColor: colorScheme.onPrimary,
                        padding: EdgeInsets.symmetric(vertical: 16),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      child: _isSaving
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                valueColor: AlwaysStoppedAnimation<Color>(AppTheme.textCream),
                              ),
                            )
                          : Text(
                              "Kaydet (${_selectedCategories.length} seçili)",
                              style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                                color: colorScheme.onPrimary,
                              ),
                            ),
                    ),
                  ),
                ),
              ),
            ],
          );
        },
        loading: () => Center(child: CircularProgressIndicator(color: AppTheme.textCream)),
        error: (_, __) => Center(child: Text("Hata oluştu")),
      ),
    );
  }

  Future<void> _saveCategories(BuildContext context, WidgetRef ref, String uid) async {
    setState(() {
      _isSaving = true;
    });

    try {
      final firestoreService = ref.read(firestoreServiceProvider);
      final currentUserAsync = ref.read(currentUserModelProvider);
      final user = currentUserAsync.value;

      if (user == null) {
        throw Exception("Kullanıcı bulunamadı");
      }

      final updatedUser = user.copyWith(
        serviceCategories: _selectedCategories.toList(),
        updatedAt: DateTime.now(),
      );

      await firestoreService.updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider);

      if (mounted) {
        showThemedSnackBar(context, "${_selectedCategories.length} hizmet alanı kaydedildi!", type: FeedbackType.success);
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, "Hata: $e", type: FeedbackType.error);
      }
    } finally {
      if (mounted) {
        setState(() {
          _isSaving = false;
        });
      }
    }
  }

  IconData _getIconFromString(String iconName) {
    switch (iconName) {
      case 'water_drop_outlined':
        return Icons.water_drop_outlined;
      case 'bolt_outlined':
        return Icons.bolt_outlined;
      case 'fire_extinguisher_outlined':
        return Icons.fire_extinguisher_outlined;
      case 'plumbing_outlined':
        return Icons.plumbing_outlined;
      case 'format_paint_outlined':
        return Icons.format_paint_outlined;
      case 'grid_view_outlined':
        return Icons.grid_view_outlined;
      case 'cleaning_services_outlined':
        return Icons.cleaning_services_outlined;
      case 'handyman_outlined':
        return Icons.handyman_outlined;
      case 'window_outlined':
        return Icons.window_outlined;
      case 'construction_outlined':
        return Icons.construction_outlined;
      case 'local_shipping_outlined':
        return Icons.local_shipping_outlined;
      case 'more_horiz_outlined':
        return Icons.more_horiz_outlined;
      default:
        return Icons.category_outlined;
    }
  }
}

