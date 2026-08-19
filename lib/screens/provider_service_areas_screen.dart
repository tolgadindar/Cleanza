import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/marketplace/category_marketplace_rules.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';

class ProviderServiceAreasScreen extends ConsumerStatefulWidget {
  const ProviderServiceAreasScreen({super.key});

  @override
  ConsumerState<ProviderServiceAreasScreen> createState() =>
      _ProviderServiceAreasScreenState();
}

class _ProviderServiceAreasScreenState
    extends ConsumerState<ProviderServiceAreasScreen> {
  Set<String> _selectedCategories = {};
  bool _isSaving = false;
  bool _isRequestingChange = false;

  @override
  void initState() {
    super.initState();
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
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Hizmet Alanlarım',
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

          final isApproved = user.isApprovedProvider;
          final approvedCategories = user.serviceCategories ?? const <String>[];

          if (isApproved &&
              _selectedCategories.isEmpty &&
              approvedCategories.isNotEmpty) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) {
                setState(
                  () => _selectedCategories = approvedCategories.toSet(),
                );
              }
            });
          } else if (!isApproved &&
              user.serviceCategories != null &&
              _selectedCategories.isEmpty) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) {
                setState(
                  () => _selectedCategories = user.serviceCategories!.toSet(),
                );
              }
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
                        isApproved
                            ? "Onaylı Hizmet Alanlarınız"
                            : "Uzmanlık Alanlarınızı Seçin",
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: colorScheme.onBackground,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      Text(
                        isApproved
                            ? "Onaylı hizmet alanlarınız burada görüntülenir. Değişiklik için talep oluşturabilirsiniz."
                            : "Seçtiğiniz kategorilere göre ilanlar size gösterilecek ve müşteriler sizi bulabilecek",
                        style: TextStyle(
                          color: colorScheme.onBackground.withOpacity(0.75),
                          fontSize: 13,
                        ),
                      ),
                      if (isApproved) ...[
                        SizedBox(height: 16.h),
                        Wrap(
                          spacing: 10,
                          runSpacing: 10,
                          children: approvedCategories.map((category) {
                            return Chip(
                              label: Text(category),
                              backgroundColor: AppTheme.surfaceOlive,
                              labelStyle: const TextStyle(
                                color: AppTheme.textCream,
                              ),
                            );
                          }).toList(),
                        ),
                        SizedBox(height: 20.h),
                        SizedBox(
                          width: double.infinity,
                          child: OutlinedButton.icon(
                            onPressed: _isRequestingChange
                                ? null
                                : () => _showChangeRequestDialog(
                                    context,
                                    ref,
                                    user.uid,
                                    approvedCategories,
                                    categoriesAsync.value ?? [],
                                  ),
                            icon: const Icon(Icons.edit_outlined),
                            label: const Text(
                              'Hizmet alanı değişikliği talep et',
                            ),
                          ),
                        ),
                      ] else ...[
                        SizedBox(height: 24.h),
                        categoriesAsync.when(
                          data: (categories) => _buildCategoryPicker(
                            categories,
                            colorScheme,
                            editable: true,
                          ),
                          loading: () => Center(
                            child: Padding(
                              padding: EdgeInsets.all(40.w),
                              child: CircularProgressIndicator(
                                color: AppTheme.textCream,
                              ),
                            ),
                          ),
                          error: (err, stack) => Center(
                            child: Text(
                              'Kategoriler yüklenemedi: $err',
                              style: TextStyle(color: colorScheme.error),
                            ),
                          ),
                        ),
                      ],
                      SizedBox(height: 100.h),
                    ],
                  ),
                ),
              ),
              if (!isApproved)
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
                        onPressed: _isSaving
                            ? null
                            : () => _saveCategories(context, ref, user.uid),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: colorScheme.primary,
                          foregroundColor: colorScheme.onPrimary,
                          padding: const EdgeInsets.symmetric(vertical: 16),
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
                                  valueColor: AlwaysStoppedAnimation<Color>(
                                    AppTheme.textCream,
                                  ),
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
        loading: () =>
            Center(child: CircularProgressIndicator(color: AppTheme.textCream)),
        error: (_, __) => Center(child: Text("Hata oluştu")),
      ),
    );
  }

  Widget _buildCategoryPicker(
    List<Map<String, dynamic>> categories,
    ColorScheme colorScheme, {
    required bool editable,
  }) {
    if (categories.isEmpty) {
      return Center(
        child: Padding(
          padding: EdgeInsets.all(40.w),
          child: Text(
            "Henüz kategori bulunmuyor",
            style: TextStyle(
              color: colorScheme.onBackground.withOpacity(0.8),
              fontSize: 16,
            ),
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
          onTap: editable
              ? () {
                  setState(() {
                    if (isSelected) {
                      _selectedCategories.remove(categoryName);
                    } else if (_selectedCategories.length >=
                        ProviderServiceLimits.maxServiceCategories) {
                      showThemedSnackBar(
                        context,
                        ProviderServiceLimits.limitMessage,
                        type: FeedbackType.warning,
                      );
                    } else {
                      _selectedCategories.add(categoryName);
                    }
                  });
                }
              : null,
          borderRadius: BorderRadius.circular(12),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: isSelected ? colorScheme.primary : AppTheme.surfaceOlive,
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
                  const Icon(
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
  }

  Future<void> _showChangeRequestDialog(
    BuildContext context,
    WidgetRef ref,
    String uid,
    List<String> currentCategories,
    List<Map<String, dynamic>> categories,
  ) async {
    var requested = currentCategories.toSet();

    await showDialog<void>(
      context: context,
      builder: (dialogContext) {
        return StatefulBuilder(
          builder: (context, setDialogState) {
            return AlertDialog(
              title: const Text('Hizmet Alanı Değişikliği'),
              content: SizedBox(
                width: double.maxFinite,
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text(
                        'Talep ettiğiniz hizmet alanlarını seçin. Yönetici onayından sonra güncellenecektir.',
                        style: TextStyle(fontSize: 13),
                      ),
                      const SizedBox(height: 16),
                      Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: categories.map((category) {
                          final name = category['name'] as String? ?? '';
                          if (name.isEmpty) return const SizedBox.shrink();
                          final selected = requested.contains(name);
                          return FilterChip(
                            label: Text(name),
                            selected: selected,
                            onSelected: (value) {
                              setDialogState(() {
                                if (value) {
                                  if (requested.length >=
                                      ProviderServiceLimits
                                          .maxServiceCategories) {
                                    showThemedSnackBar(
                                      dialogContext,
                                      ProviderServiceLimits.limitMessage,
                                      type: FeedbackType.warning,
                                    );
                                    return;
                                  }
                                  requested.add(name);
                                } else {
                                  requested.remove(name);
                                }
                              });
                            },
                          );
                        }).toList(),
                      ),
                    ],
                  ),
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(dialogContext),
                  child: const Text('İptal'),
                ),
                ElevatedButton(
                  onPressed: _isRequestingChange
                      ? null
                      : () async {
                          if (requested.isEmpty) {
                            showThemedSnackBar(
                              dialogContext,
                              'En az 1 hizmet alanı seçmelisiniz.',
                              type: FeedbackType.warning,
                            );
                            return;
                          }
                          if (requested.length >
                              ProviderServiceLimits.maxServiceCategories) {
                            showThemedSnackBar(
                              dialogContext,
                              ProviderServiceLimits.limitMessage,
                              type: FeedbackType.warning,
                            );
                            return;
                          }

                          setState(() => _isRequestingChange = true);
                          try {
                            await ref
                                .read(firestoreServiceProvider)
                                .createProviderServiceChangeRequest(
                                  providerId: uid,
                                  currentServiceIds: currentCategories,
                                  requestedServiceIds: requested.toList(),
                                );
                            if (dialogContext.mounted) {
                              Navigator.pop(dialogContext);
                              showThemedSnackBar(
                                context,
                                'Değişiklik talebiniz alındı. İnceleme sonrası bilgilendirileceksiniz.',
                                type: FeedbackType.success,
                              );
                            }
                          } catch (e) {
                            if (dialogContext.mounted) {
                              showThemedSnackBar(
                                dialogContext,
                                '$e',
                                type: FeedbackType.error,
                              );
                            }
                          } finally {
                            if (mounted)
                              setState(() => _isRequestingChange = false);
                          }
                        },
                  child: const Text('Talep Gönder'),
                ),
              ],
            );
          },
        );
      },
    );
  }

  Future<void> _saveCategories(
    BuildContext context,
    WidgetRef ref,
    String uid,
  ) async {
    if (_selectedCategories.length >
        ProviderServiceLimits.maxServiceCategories) {
      showThemedSnackBar(
        context,
        ProviderServiceLimits.limitMessage,
        type: FeedbackType.warning,
      );
      return;
    }

    setState(() => _isSaving = true);

    try {
      final firestoreService = ref.read(firestoreServiceProvider);
      final user = ref.read(currentUserModelProvider).value;
      if (user == null) throw Exception("Kullanıcı bulunamadı");
      if (user.isApprovedProvider) {
        throw Exception(
          'Onaylı ustalar hizmet alanlarını doğrudan değiştiremez.',
        );
      }

      final updatedUser = user.copyWith(
        serviceCategories: _selectedCategories.toList(),
        updatedAt: DateTime.now(),
      );

      await firestoreService.updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider);

      if (mounted) {
        showThemedSnackBar(
          context,
          "${_selectedCategories.length} hizmet alanı kaydedildi!",
          type: FeedbackType.success,
        );
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted)
        showThemedSnackBar(context, "Hata: $e", type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _isSaving = false);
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
