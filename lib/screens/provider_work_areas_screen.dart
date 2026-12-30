import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../core/errors/safe_user_error.dart';
import '../features/provider_area/provider_service_area.dart';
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
  Set<String> _selectedDistricts = {};
  String? _serviceCity;
  bool _initialized = false;
  bool _isSaving = false;
  ServiceAreaRequest? _request;

  /// The open request of an approved usta. When it cannot be read the page
  /// still works; saving again tells the state.
  Future<void> _loadRequest() async {
    try {
      final request = await ref
          .read(providerServiceAreaServiceProvider)
          .openRequest();
      if (mounted) setState(() => _request = request);
    } catch (e) {
      debugPrint('[WorkAreas] request not read: $e');
    }
  }

  Future<void> _withdraw() async {
    setState(() => _isSaving = true);
    try {
      await ref.read(providerServiceAreaServiceProvider).withdraw();
      if (mounted) setState(() => _request = null);
    } catch (e) {
      if (mounted) _showError(e);
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  void _showError(Object e) => showThemedSnackBar(
    context,
    e is FirebaseFunctionsException
        ? (e.message ?? SafeUserError.generalActionFailure)
        : SafeUserError.messageFor(e),
    type: FeedbackType.error,
  );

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
            _selectedDistricts = knownDistricts(
              _serviceCity,
              user.serviceDistricts,
            );
            if (user.isApprovedProvider) _loadRequest();
          }
          final serviceCity = _serviceCity;
          final savedCity = TurkishCities.normalizeCity(user.serviceCity);
          final needsTeam =
              user.isApprovedProvider &&
              savedCity != null &&
              serviceCity != savedCity;
          final request = _request;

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
                if (request != null) ...[
                  SizedBox(height: 8.h),
                  _RequestCard(
                    request: request,
                    onWithdraw: _isSaving ? null : _withdraw,
                  ),
                ],
                SizedBox(height: 4.h),
                ServiceAreaPicker(
                  city: serviceCity,
                  districts: _selectedDistricts,
                  savedCity: user.serviceCity,
                  onChanged: (city, districts) => setState(() {
                    _serviceCity = city;
                    _selectedDistricts = districts;
                  }),
                ),
                if (needsTeam) ...[
                  SizedBox(height: 12.h),
                  Text(
                    'İl değişikliğini ekibimiz onaylar. Onaya kadar $savedCity '
                    'ilinde çalışmaya devam edersin. Onaylanınca $savedCity için '
                    'yazdığın servis ücretleri kalkar, verdiğin teklifler ve '
                    'aldığın işler aynen sürer.',
                    style: TextStyle(
                      color: colorScheme.onBackground.withOpacity(0.75),
                      fontSize: 13,
                    ),
                  ),
                ],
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
                            "${needsTeam ? 'Onaya gönder' : 'Kaydet'} (${_selectedDistricts.length} seçili)",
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
      final user = ref.read(currentUserModelProvider).value;
      if (user == null) throw Exception("Kullanıcı bulunamadı");

      final districts = _selectedDistricts.toList();
      if (user.isApprovedProvider) {
        // After approval only the server writes the area (firestore.rules).
        final result = await ref
            .read(providerServiceAreaServiceProvider)
            .save(serviceCity, districts);
        if (!mounted) return;
        setState(() => _request = result.request);
        showThemedSnackBar(
          context,
          result.saved
              ? '${districts.length} çalışma bölgesi kaydedildi!'
              : 'Talebin ekibimize iletildi. Onaylanınca bildirim alırsın.',
          type: FeedbackType.success,
        );
        return;
      }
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

      await ref.read(firestoreServiceProvider).updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider);

      if (mounted) {
        showThemedSnackBar(
          context,
          "${districts.length} çalışma bölgesi kaydedildi!",
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) _showError(e);
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }
}

class _RequestCard extends StatelessWidget {
  const _RequestCard({required this.request, required this.onWithdraw});

  final ServiceAreaRequest request;
  final VoidCallback? onWithdraw;

  @override
  Widget build(BuildContext context) => Container(
    key: const Key('service-area-request'),
    width: double.infinity,
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: AppTheme.surfaceOlive,
      borderRadius: BorderRadius.circular(12),
      border: Border.all(color: AppTheme.accentMustard),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Onay bekleyen il değişikliği: ${request.city} '
          '(${request.districts.join(', ')})',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w600,
          ),
        ),
        TextButton(
          onPressed: onWithdraw,
          child: const Text('Talebimi geri al'),
        ),
      ],
    ),
  );
}
