import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../core/utils/safe_dropdown.dart';
import '../utils/feedback_utils.dart';
import '../utils/turkish_cities.dart';
import 'address_screen.dart';

class ProviderWorkAreasScreen extends ConsumerStatefulWidget {
  const ProviderWorkAreasScreen({super.key});

  @override
  ConsumerState<ProviderWorkAreasScreen> createState() =>
      _ProviderWorkAreasScreenState();
}

class _ProviderWorkAreasScreenState
    extends ConsumerState<ProviderWorkAreasScreen> {
  static const int _maxDistricts = 5;

  Set<String> _selectedDistricts = {};
  String? _serviceCity;
  bool _initialized = false;
  bool _isSaving = false;

  @override
  Widget build(BuildContext context) {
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
          if (!_initialized) {
            _initialized = true;
            _serviceCity = TurkishCities.normalizeCity(user.serviceCity);
            _selectedDistricts = (user.serviceDistricts ?? const <String>[])
                .toSet();
          }
          final serviceCity = _serviceCity;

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
                SizedBox(height: 4.h),
                SafeDropdownButtonFormField(
                  name: 'provider-work-areas-service-city',
                  value: serviceCity,
                  normalizeAsCity: true,
                  decoration: const InputDecoration(labelText: 'Hizmet ili'),
                  items: TurkishCities.providerCityChoices(user.serviceCity),
                  onChanged: (value) {
                    if (value == null || value == _serviceCity) return;
                    setState(() {
                      _serviceCity = value;
                      // Districts belong to the old province.
                      _selectedDistricts = {};
                    });
                  },
                ),
                SizedBox(height: 12.h),
                Text(
                  "Hizmet verebileceğin en fazla $_maxDistricts ilçeyi seç.",
                  style: TextStyle(
                    color: colorScheme.onBackground.withOpacity(0.75),
                    fontSize: 13,
                  ),
                ),
                SizedBox(height: 12.h),

                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: TurkishCities.districtsForCity(serviceCity).map((
                    district,
                  ) {
                    final selected = _selectedDistricts.contains(district);
                    final atLimit =
                        _selectedDistricts.length >= _maxDistricts &&
                        !selected;
                    return ChoiceChip(
                      label: Text(district),
                      selected: selected,
                      onSelected: atLimit
                          ? null
                          : (value) {
                              setState(() {
                                if (value) {
                                  _selectedDistricts.add(district);
                                } else {
                                  _selectedDistricts.remove(district);
                                }
                              });
                            },
                      selectedColor: AppTheme.accentMustard,
                      disabledColor: AppTheme.surfaceOlive.withOpacity(0.6),
                      labelStyle: TextStyle(
                        color: atLimit
                            ? AppTheme.secondaryGrey
                            : (selected
                                  ? AppTheme.backgroundOlive
                                  : colorScheme.onSurface),
                        fontWeight: FontWeight.w600,
                      ),
                      backgroundColor: AppTheme.surfaceOlive,
                      side: BorderSide(
                        color: selected
                            ? AppTheme.accentMustard
                            : AppTheme.secondaryGrey.withOpacity(
                                atLimit ? 0.2 : 0.4,
                              ),
                      ),
                    );
                  }).toList(),
                ),
                SizedBox(height: 20.h),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: _isSaving
                        ? null
                        : () => _saveDistricts(user.uid, serviceCity),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: colorScheme.primary,
                      foregroundColor: colorScheme.onPrimary,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: _isSaving
                        ? SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              valueColor: AlwaysStoppedAnimation<Color>(
                                colorScheme.onPrimary,
                              ),
                            ),
                          )
                        : Text(
                            "Kaydet (${_selectedDistricts.length} seçili)",
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.bold,
                              color: colorScheme.onPrimary,
                            ),
                          ),
                  ),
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

  Future<void> _saveDistricts(String uid, String? serviceCity) async {
    if (serviceCity == null) {
      showThemedSnackBar(
        context,
        'Önce hizmet ilini seçmelisiniz.',
        type: FeedbackType.warning,
      );
      return;
    }
    if (_selectedDistricts.isEmpty) {
      showThemedSnackBar(
        context,
        'En az 1 ilçe seçmelisiniz.',
        type: FeedbackType.warning,
      );
      return;
    }

    setState(() => _isSaving = true);
    try {
      final firestoreService = ref.read(firestoreServiceProvider);
      final user = ref.read(currentUserModelProvider).value;
      if (user == null) throw Exception("Kullanıcı bulunamadı");

      final districts = _selectedDistricts.toList();
      final serviceAreas = districts.map((d) => '$serviceCity/$d').toList();

      final updatedUser = user.copyWith(
        serviceCity: serviceCity,
        serviceDistricts: districts,
        serviceAreas: serviceAreas,
        // Neighborhoods typed for the old province say nothing about the new one.
        serviceNeighborhoods:
            serviceCity == TurkishCities.normalizeCity(user.serviceCity)
            ? user.serviceNeighborhoods
            : const [],
        updatedAt: DateTime.now(),
      );

      await firestoreService.updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider);

      if (mounted) {
        showThemedSnackBar(
          context,
          "${districts.length} çalışma bölgesi kaydedildi!",
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        // firestore.rules: after approval only the team changes the area.
        showThemedSnackBar(
          context,
          '$e'.contains('permission-denied')
              ? 'Onaylı hesapta hizmet bölgesi buradan değişmiyor. '
                    'Değişiklik için destek ekibimize yazın.'
              : 'Hata: $e',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }
}
