import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';

import '../core/services/service_catalog.dart';
import '../core/utils/safe_dropdown.dart';
import '../utils/turkish_cities.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../core/trust/trust_validation.dart';
import '../models/user_model.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import 'provider_home_screen.dart';
import '../widgets/phone_verification_gate.dart';
import '../core/routing/app_mode_navigation.dart';
import '../core/auth/auth_session_service.dart';
import '../core/routing/staff_routing.dart';

@visibleForTesting
class ProviderInterviewListTileSurface extends StatelessWidget {
  const ProviderInterviewListTileSurface({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) =>
      Material(color: Colors.transparent, child: child);
}

class ProviderInterviewScreen extends ConsumerStatefulWidget {
  final UserModel user;
  const ProviderInterviewScreen({super.key, required this.user});

  @override
  ConsumerState<ProviderInterviewScreen> createState() =>
      _ProviderInterviewScreenState();
}

class _ProviderInterviewScreenState
    extends ConsumerState<ProviderInterviewScreen> {
  static const int _maxCategories = 3;
  static const int _minBioLength = 30;
  static const int _maxDistricts = 5;
  static const String _defaultCity = 'İzmir';
  static const List<String> _izmirDistricts = [
    'Konak',
    'Bornova',
    'Karşıyaka',
    'Buca',
    'Bayraklı',
    'Karabağlar',
    'Balçova',
    'Narlıdere',
    'Güzelbahçe',
    'Çiğli',
    'Gaziemir',
  ];

  static const List<String> _stepTitles = [
    'Uzmanlık Seçimi',
    'Deneyim ve Tanıtım',
    'Belge ve Referans',
    'Hizmet Bölgesi',
    'Yetkili İnceleme',
  ];

  final List<String> _categories = const [
    'Temizlik',
    'Su Tesisatı',
    'Elektrik',
    'Boya/Badana',
    'Montaj',
    'Tadilat',
    'Beyaz Eşya',
    'Kombi ve Klima',
    'Peyzaj',
    'Kapı / Pencere',
    'İlaçlama',
    'Periyodik Bakım',
  ];

  final PageController _pageController = PageController();
  int _currentStep = 0;
  bool _isSaving = false;
  String? _categoryLimitWarning;

  String? _primaryCategory;
  final List<String> _additionalCategories = [];
  // Usta belge sistemi (operatör talebi 2026-08-03): bazı kategoriler
  // (ör. Kombi ve Klima -> Klima / Kombi-Doğalgaz) bağımsız belge
  // gerektiren alt uzmanlıklara ayrılır. Key: resolved serviceId.
  final Map<String, Set<String>> _selectedSubcategoryIds = {};
  final TextEditingController _experienceController = TextEditingController();
  final TextEditingController _bioController = TextEditingController();
  final TextEditingController _referenceNameController =
      TextEditingController();
  final TextEditingController _referencePhoneController =
      TextEditingController();
  final TextEditingController _phoneController = TextEditingController();

  bool _hasQualificationDoc = false;
  bool _hasIdentityDoc = false;
  bool _hasPortfolioPhotos = false;
  bool _hasCriminalRecordDoc = false;
  bool _hasTaxPlate = false;
  bool _hasChamberRegistration = false;

  bool _ackOfficialInterview = false;
  bool _ackDocumentCheck = false;
  bool _ackReferenceCheck = false;

  String _serviceCity = _defaultCity;
  final List<String> _selectedDistricts = [];
  final TextEditingController _neighborhoodController = TextEditingController();
  bool _acceptsEmergencyJobs = false;
  bool _acceptsDiscoveryJobs = false;
  bool _acceptsScheduledJobs = true;
  String? _districtLimitWarning;

  int get _selectedCount {
    var count = _primaryCategory != null ? 1 : 0;
    count += _additionalCategories.length;
    return count;
  }

  List<String> get _allSelectedCategories {
    final list = <String>[];
    if (_primaryCategory != null) list.add(_primaryCategory!);
    list.addAll(_additionalCategories);
    return list;
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      StaffRouteGuard.redirectIfActiveStaff(
        context,
        ref,
        source: 'ProviderInterviewScreen',
      );
    });
    final user = widget.user;
    _primaryCategory = user.primaryCategory ?? user.profession;
    final existing = user.serviceCategories ?? [];
    if (_primaryCategory != null) {
      _additionalCategories.addAll(
        existing.where((c) => c != _primaryCategory).take(_maxCategories - 1),
      );
    } else if (existing.isNotEmpty) {
      _primaryCategory = existing.first;
      _additionalCategories.addAll(existing.skip(1).take(_maxCategories - 1));
    }
    if (user.experienceYears != null) {
      _experienceController.text = user.experienceYears.toString();
    }
    if (user.bio != null && user.bio!.trim().isNotEmpty) {
      _bioController.text = user.bio!.trim();
    }
    if (user.phoneNumber != null && user.phoneNumber!.trim().isNotEmpty) {
      _phoneController.text = user.phoneNumber!.trim();
    }
    final docs = user.providerDocuments ?? {};
    _hasQualificationDoc = docs['qualificationCertificateConfirmed'] == true;
    _hasIdentityDoc = docs['identityDocumentConfirmed'] == true;
    _hasPortfolioPhotos = docs['portfolioPhotosConfirmed'] == true;
    _hasCriminalRecordDoc = docs['criminalRecordConfirmed'] == true;
    _hasTaxPlate = docs['taxPlateProvided'] == true;
    _hasChamberRegistration = docs['chamberRegistrationProvided'] == true;
    _referenceNameController.text = docs['referenceName']?.toString() ?? '';
    _referencePhoneController.text = docs['referencePhone']?.toString() ?? '';
    final verification = user.providerVerification ?? {};
    _ackOfficialInterview = verification['officialInterviewRequired'] == true;
    _ackDocumentCheck = verification['documentCheckRequired'] == true;
    _ackReferenceCheck = verification['referenceCheckRequired'] == true;

    _serviceCity =
        TurkishCities.normalizeCity(user.serviceCity) ?? _defaultCity;
    if (user.serviceDistricts != null && user.serviceDistricts!.isNotEmpty) {
      final validDistricts = TurkishCities.districtsForCity(_serviceCity);
      for (final district in user.serviceDistricts!.take(_maxDistricts)) {
        final normalized = TurkishCities.normalizeDistrict(
          _serviceCity,
          district,
        );
        if (normalized != null && validDistricts.contains(normalized)) {
          _selectedDistricts.add(normalized);
        }
      }
    }
    if (user.serviceNeighborhoods != null &&
        user.serviceNeighborhoods!.isNotEmpty) {
      _neighborhoodController.text = user.serviceNeighborhoods!.join(', ');
    }
    _acceptsEmergencyJobs = user.acceptsEmergencyJobs ?? false;
    _acceptsDiscoveryJobs = user.acceptsDiscoveryJobs ?? false;
    _acceptsScheduledJobs = user.acceptsScheduledJobs ?? true;
  }

  @override
  void dispose() {
    _pageController.dispose();
    _experienceController.dispose();
    _bioController.dispose();
    _referenceNameController.dispose();
    _referencePhoneController.dispose();
    _phoneController.dispose();
    _neighborhoodController.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> _effectiveServiceTypes(
    List<Map<String, dynamic>> serviceTypes,
  ) {
    if (serviceTypes.isNotEmpty) return serviceTypes;
    return _categories.map((name) => {'name': name}).toList();
  }

  List<String> _categoryNames(List<Map<String, dynamic>> serviceTypes) {
    if (serviceTypes.isEmpty) return List<String>.from(_categories);
    return serviceTypes
        .map((e) => e['name'] as String? ?? '')
        .where((name) => name.isNotEmpty)
        .toList();
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final serviceTypesAsync = ref.watch(serviceTypesProvider);

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: const Text('Kısa Mülakat'),
        backgroundColor: colorScheme.background,
        foregroundColor: colorScheme.onBackground,
        elevation: 0,
        actions: [
          IconButton(
            tooltip: 'Müşteri modu',
            onPressed: () => AppModeNavigation.openCustomerMode(
              context,
              ref,
              user: widget.user,
            ),
            icon: const Icon(Icons.home_outlined),
          ),
          IconButton(
            tooltip: 'Çıkış Yap',
            onPressed: () =>
                AuthSessionService.confirmSignOut(context: context, ref: ref),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: serviceTypesAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, stack) => _buildShell(
          colorScheme: colorScheme,
          categories: _categoryNames(_effectiveServiceTypes(const [])),
          loadError: err.toString(),
        ),
        data: (serviceTypes) => _buildShell(
          colorScheme: colorScheme,
          categories: _categoryNames(_effectiveServiceTypes(serviceTypes)),
        ),
      ),
    );
  }

  Widget _buildShell({
    required ColorScheme colorScheme,
    required List<String> categories,
    String? loadError,
  }) {
    return Column(
      children: [
        _buildStepHeader(colorScheme),
        Expanded(
          child: PageView(
            controller: _pageController,
            physics: const NeverScrollableScrollPhysics(),
            onPageChanged: (index) => setState(() => _currentStep = index),
            children: [
              _buildStep1Categories(colorScheme, categories, loadError),
              _buildStep2Experience(colorScheme),
              _buildStep3Documents(colorScheme),
              _buildStep4ServiceArea(colorScheme),
              _buildStep5Review(colorScheme),
            ],
          ),
        ),
        _buildBottomActions(colorScheme),
      ],
    );
  }

  Widget _buildStepHeader(ColorScheme colorScheme) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(20.w, 8.h, 20.w, 16.h),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        border: Border(
          bottom: BorderSide(color: AppTheme.accentMustard.withOpacity(0.35)),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Adım ${_currentStep + 1}/5',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
              fontSize: 13.sp,
              letterSpacing: 0.5,
            ),
          ),
          SizedBox(height: 4.h),
          Text(
            _stepTitles[_currentStep],
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 20.sp,
            ),
          ),
          SizedBox(height: 12.h),
          Row(
            children: List.generate(5, (index) {
              final active = index <= _currentStep;
              return Expanded(
                child: Container(
                  height: 4.h,
                  margin: EdgeInsets.only(right: index < 4 ? 6.w : 0),
                  decoration: BoxDecoration(
                    color: active
                        ? AppTheme.accentMustard
                        : AppTheme.secondaryGrey.withOpacity(0.35),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              );
            }),
          ),
        ],
      ),
    );
  }

  Widget _buildInfoPanel(ColorScheme colorScheme, String text) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withOpacity(0.12),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.45)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.verified_user_outlined,
            color: AppTheme.accentMustard,
            size: 22.sp,
          ),
          SizedBox(width: 10.w),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                color: colorScheme.onBackground.withOpacity(0.92),
                fontSize: 13.sp,
                height: 1.45,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStep1Categories(
    ColorScheme colorScheme,
    List<String> categories,
    String? loadError,
  ) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (loadError != null)
            Padding(
              padding: EdgeInsets.only(bottom: 12.h),
              child: Text(
                'Kategoriler yüklenemedi, varsayılan liste kullanılıyor.',
                style: TextStyle(color: colorScheme.error, fontSize: 13),
              ),
            ),
          _buildInfoPanel(
            colorScheme,
            'Cleanza kalite odaklıdır. En fazla 3 uzmanlık alanı seçebilir ve birini ana uzmanlık olarak belirleyebilirsin.',
          ),
          SizedBox(height: 16.h),
          Container(
            padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 10.h),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(
                color: AppTheme.accentMustard.withOpacity(0.5),
              ),
            ),
            child: Row(
              children: [
                Icon(
                  Icons.category_outlined,
                  color: AppTheme.accentMustard,
                  size: 20.sp,
                ),
                SizedBox(width: 8.w),
                Text(
                  '$_selectedCount/$_maxCategories uzmanlık seçildi',
                  style: TextStyle(
                    color: colorScheme.onBackground,
                    fontWeight: FontWeight.w700,
                    fontSize: 14.sp,
                  ),
                ),
              ],
            ),
          ),
          if (_categoryLimitWarning != null) ...[
            SizedBox(height: 12.h),
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: Colors.red.withOpacity(0.12),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: Colors.red.withOpacity(0.45)),
              ),
              child: Text(
                _categoryLimitWarning!,
                style: TextStyle(
                  color: Colors.red.shade200,
                  fontSize: 13.sp,
                  height: 1.4,
                ),
              ),
            ),
          ],
          SizedBox(height: 20.h),
          Text(
            'Ana Uzmanlık',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 8.h),
          DropdownButtonFormField<String>(
            value: categories.contains(_primaryCategory)
                ? _primaryCategory
                : null,
            decoration: _inputDecoration(
              colorScheme,
              label: 'Ana uzmanlık alanını seç *',
            ),
            items: categories
                .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                .toList(),
            onChanged: (val) {
              setState(() {
                _categoryLimitWarning = null;
                if (val != null && _additionalCategories.contains(val)) {
                  _additionalCategories.remove(val);
                }
                _primaryCategory = val;
              });
            },
          ),
          SizedBox(height: 20.h),
          Text(
            'Ek Uzmanlıklar',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 4.h),
          Text(
            'Ana uzmanlığa ek en fazla 2 alan seçebilirsin.',
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.7),
              fontSize: 13.sp,
            ),
          ),
          SizedBox(height: 12.h),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: categories.map((cat) {
              if (cat == _primaryCategory) return const SizedBox.shrink();
              final selected = _additionalCategories.contains(cat);
              final atLimit = _selectedCount >= _maxCategories && !selected;
              return ChoiceChip(
                label: Text(cat),
                selected: selected,
                onSelected: atLimit
                    ? null
                    : (val) => _toggleAdditionalCategory(cat, val),
                selectedColor: AppTheme.accentMustard,
                disabledColor: AppTheme.surfaceOlive.withOpacity(0.6),
                labelStyle: TextStyle(
                  color: atLimit
                      ? AppTheme.secondaryGrey
                      : (selected
                            ? AppTheme.backgroundOlive
                            : AppTheme.textCream),
                  fontWeight: FontWeight.w600,
                ),
                backgroundColor: AppTheme.surfaceOlive,
                side: BorderSide(
                  color: selected
                      ? AppTheme.accentMustard
                      : AppTheme.secondaryGrey.withOpacity(atLimit ? 0.2 : 0.4),
                ),
              );
            }).toList(),
          ),
          if (_allSelectedCategories.isNotEmpty) ...[
            SizedBox(height: 24.h),
            Text(
              'Gerekli Belgeler',
              style: TextStyle(
                color: colorScheme.onBackground,
                fontWeight: FontWeight.bold,
                fontSize: 16.sp,
              ),
            ),
            SizedBox(height: 4.h),
            Text(
              'Seçtiğin uzmanlıklara göre hangi belgelerin isteneceğini aşağıda görebilirsin. '
              'Değerlendirme şimdilik Cleanza ekibi tarafından manuel yapılır.',
              style: TextStyle(
                color: colorScheme.onSurface.withOpacity(0.7),
                fontSize: 13.sp,
              ),
            ),
            SizedBox(height: 12.h),
            ..._allSelectedCategories.map(
              (cat) => _buildCategoryDocumentPanel(colorScheme, cat),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildCategoryDocumentPanel(ColorScheme colorScheme, String categoryName) {
    final config = ServiceCatalog.resolve(serviceName: categoryName);
    if (config == null) {
      return const SizedBox.shrink();
    }
    final subcategories = config.regulatedSubcategories;

    Widget panel({required Widget child}) => Container(
      margin: EdgeInsets.only(bottom: 10.h),
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
      ),
      child: child,
    );

    Widget title() => Text(
      categoryName,
      style: TextStyle(
        color: colorScheme.onBackground,
        fontWeight: FontWeight.w700,
        fontSize: 13.5.sp,
      ),
    );

    if (subcategories.isNotEmpty) {
      final selected = _selectedSubcategoryIds[config.serviceId] ?? const <String>{};
      return panel(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            title(),
            SizedBox(height: 4.h),
            Text(
              'Bu kategori alt uzmanlıklara ayrılır — çalıştığın alan(lar)ı seç.',
              style: TextStyle(
                color: colorScheme.onSurface.withOpacity(0.65),
                fontSize: 12.sp,
              ),
            ),
            SizedBox(height: 8.h),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: subcategories.map((sub) {
                final isSelected = selected.contains(sub.id);
                return FilterChip(
                  label: Text(sub.label),
                  selected: isSelected,
                  onSelected: (val) => setState(() {
                    final set = _selectedSubcategoryIds.putIfAbsent(
                      config.serviceId,
                      () => <String>{},
                    );
                    if (val) {
                      set.add(sub.id);
                    } else {
                      set.remove(sub.id);
                    }
                  }),
                  selectedColor: AppTheme.accentMustard,
                  labelStyle: TextStyle(
                    color: isSelected
                        ? AppTheme.backgroundOlive
                        : AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                    fontSize: 12.sp,
                  ),
                  backgroundColor: AppTheme.backgroundOlive,
                );
              }).toList(),
            ),
            for (final sub in subcategories.where(
              (s) => selected.contains(s.id) && s.requiredProviderDocuments.isNotEmpty,
            )) ...[
              SizedBox(height: 8.h),
              Text(
                '${sub.label}: ${_docLabels(sub.requiredProviderDocuments)}',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontSize: 12.sp,
                  height: 1.4,
                ),
              ),
            ],
          ],
        ),
      );
    }

    if (config.requiredProviderDocuments.isNotEmpty) {
      return panel(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            title(),
            SizedBox(height: 4.h),
            Text(
              'Gerekli belge: ${_docLabels(config.requiredProviderDocuments)}',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontSize: 12.sp,
                height: 1.4,
              ),
            ),
          ],
        ),
      );
    }

    return panel(
      child: Row(
        children: [
          Expanded(child: title()),
          Text(
            'Temel belgeler yeterli',
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.6),
              fontSize: 12.sp,
            ),
          ),
        ],
      ),
    );
  }

  static String _docLabels(List<String> ids) =>
      ids.map((id) => id.replaceAll('_', ' ')).join(', ');

  void _toggleAdditionalCategory(String cat, bool select) {
    setState(() {
      _categoryLimitWarning = null;
      if (select) {
        if (_selectedCount >= _maxCategories) {
          _categoryLimitWarning =
              'En fazla 3 uzmanlık seçebilirsin. Cleanza kalite için her işi yapan usta kabul etmez.';
          return;
        }
        if (!_additionalCategories.contains(cat)) {
          _additionalCategories.add(cat);
        }
      } else {
        _additionalCategories.remove(cat);
      }
    });
  }

  Widget _buildStep2Experience(ColorScheme colorScheme) {
    final bioLength = _bioController.text.trim().length;
    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Deneyim ve Tanıtım',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 18.sp,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            'Profesyonel geçmişini net ve güven verici şekilde paylaş.',
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.75),
              fontSize: 13.sp,
            ),
          ),
          SizedBox(height: 20.h),
          TextField(
            controller: _experienceController,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            style: TextStyle(color: colorScheme.onSurface),
            decoration: _inputDecoration(
              colorScheme,
              label: 'Deneyim yılı *',
              hint: 'Örn: 8',
            ),
          ),
          SizedBox(height: 16.h),
          TextField(
            controller: _phoneController,
            keyboardType: TextInputType.phone,
            style: TextStyle(color: colorScheme.onSurface),
            decoration: _inputDecoration(
              colorScheme,
              label: 'Cep telefonu *',
              hint: '05xx xxx xx xx',
            ),
          ),
          Padding(
            padding: EdgeInsets.only(top: 6.h),
            child: Text(
              'Telefon doğrulaması yakında / doğrulama bekliyor',
              style: TextStyle(
                color: colorScheme.onSurface.withOpacity(0.65),
                fontSize: 11.sp,
              ),
            ),
          ),
          SizedBox(height: 16.h),
          TextField(
            controller: _bioController,
            maxLines: 5,
            onChanged: (_) => setState(() {}),
            style: TextStyle(color: colorScheme.onSurface),
            decoration: _inputDecoration(
              colorScheme,
              label: 'Kısa profesyonel tanıtım *',
              hint:
                  'Uzmanlık alanın, çalışma tarzın ve deneyiminden bahset (en az 30 karakter).',
            ),
          ),
          SizedBox(height: 6.h),
          Text(
            '$bioLength / $_minBioLength karakter (minimum)',
            style: TextStyle(
              color: bioLength >= _minBioLength
                  ? AppTheme.accentMustard
                  : colorScheme.onSurface.withOpacity(0.6),
              fontSize: 12.sp,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStep3Documents(ColorScheme colorScheme) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Zorunlu Belgeler',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            'Belge yükleme altyapısı hazırlanıyor. Şimdilik belgelerin elinde olduğunu onaylaman yeterli.',
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.75),
              fontSize: 13.sp,
            ),
          ),
          SizedBox(height: 12.h),
          _buildDocCheckbox(
            colorScheme,
            title: 'Mesleki yeterlilik / ustalık belgesi / sertifika',
            subtitle: 'Zorunlu — başvuru için gerekli',
            helperText:
                'MYK belgesi, ustalık/kalfalık belgesi, halk eğitim/mesleki eğitim sertifikası veya bağlı olduğun meslek odasından alınan belge kabul edilir.',
            isRequired: true,
            value: _hasQualificationDoc,
            onChanged: (v) => setState(() => _hasQualificationDoc = v ?? false),
          ),
          _buildDocCheckbox(
            colorScheme,
            title: 'Kimlik doğrulama belgesi',
            subtitle: 'Zorunlu — başvuru için gerekli',
            helperText:
                'T.C. kimlik kartı, ehliyet veya e-Devlet üzerinden alınmış barkodlu kimlik/doğrulama belgesi kullanılabilir. Belgeler yalnızca yetkili incelemesi için istenir.',
            isRequired: true,
            value: _hasIdentityDoc,
            onChanged: (v) => setState(() => _hasIdentityDoc = v ?? false),
          ),
          _buildDocCheckbox(
            colorScheme,
            title: 'Önceki iş fotoğrafları veya portföy',
            subtitle: 'Zorunlu — başvuru için gerekli',
            helperText:
                'Daha önce tamamladığın işlerin önce/sonra fotoğraflarını, portföy görsellerini veya müşteriye teslim edilmiş iş örneklerini ekle.',
            isRequired: true,
            value: _hasPortfolioPhotos,
            onChanged: (v) => setState(() => _hasPortfolioPhotos = v ?? false),
          ),
          _buildDocCheckbox(
            colorScheme,
            title: 'Adli sicil kaydı',
            subtitle: 'Zorunlu — başvuru için gerekli',
            helperText:
                'e-Devlet üzerinden alınan adli sicil kaydı belgesi (arşiv kaydı dahil) her usta için zorunludur.',
            isRequired: true,
            value: _hasCriminalRecordDoc,
            onChanged: (v) =>
                setState(() => _hasCriminalRecordDoc = v ?? false),
          ),
          SizedBox(height: 24.h),
          Text(
            'Referans Bilgileri',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            'Opsiyonel — ek güven için referans bilgisi paylaşabilirsin.',
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.75),
              fontSize: 13.sp,
            ),
          ),
          SizedBox(height: 12.h),
          _buildDocCheckbox(
            colorScheme,
            title: 'Vergi levhası',
            subtitle: 'Opsiyonel',
            helperText:
                'Şirketin veya şahıs işletmen varsa vergi levhanı Gelir İdaresi/e-Devlet üzerinden temin edebilirsin.',
            value: _hasTaxPlate,
            onChanged: (v) => setState(() => _hasTaxPlate = v ?? false),
          ),
          _buildDocCheckbox(
            colorScheme,
            title: 'Oda kaydı',
            subtitle: 'Opsiyonel',
            helperText:
                'Esnaf odası, sanatkârlar odası veya bağlı olduğun meslek odasından alınan kayıt belgesi kullanılabilir.',
            value: _hasChamberRegistration,
            onChanged: (v) =>
                setState(() => _hasChamberRegistration = v ?? false),
          ),
          SizedBox(height: 12.h),
          TextField(
            controller: _referenceNameController,
            style: TextStyle(color: colorScheme.onSurface),
            decoration: _inputDecoration(
              colorScheme,
              label: 'Referans kişi adı (opsiyonel)',
            ),
          ),
          _buildFieldHelper(
            colorScheme,
            'Daha önce iş yaptığın müşteri, müteahhit, site yöneticisi, işletme sahibi veya birlikte çalıştığın usta referans olabilir.',
          ),
          SizedBox(height: 12.h),
          TextField(
            controller: _referencePhoneController,
            keyboardType: TextInputType.phone,
            style: TextStyle(color: colorScheme.onSurface),
            decoration: _inputDecoration(
              colorScheme,
              label: 'Referans kişi telefon numarası (opsiyonel)',
            ),
          ),
          _buildFieldHelper(
            colorScheme,
            'Referans kişinin aranabilir aktif telefon numarasını yaz. Cleanza yetkilisi gerekli görürse doğrulama yapar.',
          ),
        ],
      ),
    );
  }

  Widget _buildStep4ServiceArea(ColorScheme colorScheme) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildInfoPanel(
            colorScheme,
            'Ustalar yalnızca seçtikleri hizmet bölgelerinde ve onaylı uzmanlıklarında iş alabilir.',
          ),
          SizedBox(height: 16.h),
          Container(
            padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 10.h),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(
                color: AppTheme.accentMustard.withOpacity(0.5),
              ),
            ),
            child: Row(
              children: [
                Icon(
                  Icons.map_outlined,
                  color: AppTheme.accentMustard,
                  size: 20.sp,
                ),
                SizedBox(width: 8.w),
                Text(
                  '${_selectedDistricts.length}/$_maxDistricts ilçe seçildi',
                  style: TextStyle(
                    color: colorScheme.onBackground,
                    fontWeight: FontWeight.w700,
                    fontSize: 14.sp,
                  ),
                ),
              ],
            ),
          ),
          if (_districtLimitWarning != null) ...[
            SizedBox(height: 12.h),
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: Colors.red.withOpacity(0.12),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: Colors.red.withOpacity(0.45)),
              ),
              child: Text(
                _districtLimitWarning!,
                style: TextStyle(
                  color: Colors.red.shade200,
                  fontSize: 13.sp,
                  height: 1.4,
                ),
              ),
            ),
          ],
          SizedBox(height: 20.h),
          Text(
            'İl',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 8.h),
          SafeDropdownButtonFormField(
            name: 'provider-interview-service-city',
            value: _serviceCity,
            normalizeAsCity: true,
            fallbackToFirstItem: true,
            decoration: _inputDecoration(colorScheme, label: 'Hizmet ili *'),
            items: const [TurkishCities.defaultCity],
            onChanged: (val) {
              if (val == null) return;
              setState(() {
                _serviceCity = val;
                final validDistricts = TurkishCities.districtsForCity(
                  val,
                ).toSet();
                _selectedDistricts.removeWhere(
                  (d) => !validDistricts.contains(d),
                );
              });
            },
          ),
          SizedBox(height: 20.h),
          Text(
            'İlçe',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 4.h),
          Text(
            'Hizmet verebileceğin en fazla 5 ilçeyi seç. En az 1 ilçe zorunludur.',
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.75),
              fontSize: 13.sp,
            ),
          ),
          SizedBox(height: 12.h),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: _izmirDistricts.map((district) {
              final selected = _selectedDistricts.contains(district);
              final atLimit =
                  _selectedDistricts.length >= _maxDistricts && !selected;
              return ChoiceChip(
                label: Text(district),
                selected: selected,
                onSelected: atLimit
                    ? null
                    : (val) => _toggleDistrict(district, val),
                selectedColor: AppTheme.accentMustard,
                disabledColor: AppTheme.surfaceOlive.withOpacity(0.6),
                labelStyle: TextStyle(
                  color: atLimit
                      ? AppTheme.secondaryGrey
                      : (selected
                            ? AppTheme.backgroundOlive
                            : AppTheme.textCream),
                  fontWeight: FontWeight.w600,
                ),
                backgroundColor: AppTheme.surfaceOlive,
                side: BorderSide(
                  color: selected
                      ? AppTheme.accentMustard
                      : AppTheme.secondaryGrey.withOpacity(atLimit ? 0.2 : 0.4),
                ),
              );
            }).toList(),
          ),
          SizedBox(height: 20.h),
          Text(
            'Mahalle / Hizmet Bölgesi',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 8.h),
          TextField(
            controller: _neighborhoodController,
            maxLines: 3,
            style: TextStyle(color: colorScheme.onSurface),
            decoration: _inputDecoration(
              colorScheme,
              label: 'Mahalle veya hizmet bölgeleri *',
              hint: 'Örn: Alsancak, Göztepe, Evka-3 (virgülle ayırabilirsin)',
            ),
          ),
          _buildFieldHelper(
            colorScheme,
            'Gerçekten hizmet verebildiğin mahalle veya bölgeleri yaz. Cleanza eşleştirmeyi bu bilgiye göre yapar.',
            isRequired: true,
          ),
          SizedBox(height: 20.h),
          Text(
            'Kabul Ettiğin İş Türleri',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 8.h),
          _buildJobTypeSwitch(
            colorScheme,
            title: 'Acil işler',
            subtitle: 'Aynı gün veya acil müdahale gerektiren işler',
            value: _acceptsEmergencyJobs,
            onChanged: (v) => setState(() => _acceptsEmergencyJobs = v),
          ),
          _buildJobTypeSwitch(
            colorScheme,
            title: 'Keşif işleri',
            subtitle: 'Yerinde keşif ve fiyatlandırma gerektiren işler',
            value: _acceptsDiscoveryJobs,
            onChanged: (v) => setState(() => _acceptsDiscoveryJobs = v),
          ),
          _buildJobTypeSwitch(
            colorScheme,
            title: 'Sadece planlı işler',
            subtitle: 'Randevulu, önceden planlanmış işler',
            value: _acceptsScheduledJobs,
            onChanged: (v) => setState(() => _acceptsScheduledJobs = v),
          ),
        ],
      ),
    );
  }

  void _toggleDistrict(String district, bool select) {
    setState(() {
      _districtLimitWarning = null;
      if (select) {
        if (_selectedDistricts.length >= _maxDistricts) {
          _districtLimitWarning =
              'En fazla 5 hizmet bölgesi seçebilirsin. Cleanza kalite ve erişilebilirlik için bölge sınırı uygular.';
          return;
        }
        if (!_selectedDistricts.contains(district)) {
          _selectedDistricts.add(district);
        }
      } else {
        _selectedDistricts.remove(district);
      }
    });
  }

  List<String> _parsedNeighborhoods() {
    return _neighborhoodController.text
        .split(',')
        .map((part) => part.trim())
        .where((part) => part.isNotEmpty)
        .toList();
  }

  Widget _buildJobTypeSwitch(
    ColorScheme colorScheme, {
    required String title,
    required String subtitle,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    return Container(
      margin: EdgeInsets.only(bottom: 8.h),
      decoration: BoxDecoration(
        color: value
            ? AppTheme.accentMustard.withOpacity(0.08)
            : AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: value
              ? AppTheme.accentMustard.withOpacity(0.45)
              : AppTheme.secondaryGrey.withOpacity(0.3),
        ),
      ),
      child: ProviderInterviewListTileSurface(
        child: SwitchListTile(
          value: value,
          onChanged: onChanged,
          activeThumbColor: AppTheme.backgroundOlive,
          activeTrackColor: AppTheme.accentMustard,
          title: Text(
            title,
            style: TextStyle(
              color: colorScheme.onSurface,
              fontWeight: FontWeight.w600,
              fontSize: 14.sp,
            ),
          ),
          subtitle: Text(
            subtitle,
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.65),
              fontSize: 12.sp,
            ),
          ),
          contentPadding: EdgeInsets.symmetric(horizontal: 12.w),
        ),
      ),
    );
  }

  Widget _buildStep5Review(ColorScheme colorScheme) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Yetkili İncelemesi',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            'Başvurun Cleanza yetkilisi tarafından incelenecektir. Aşağıdaki kontroller zorunludur.',
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.75),
              fontSize: 13.sp,
            ),
          ),
          SizedBox(height: 16.h),
          _buildDocCheckbox(
            colorScheme,
            title: 'Yetkili görüşmesi zorunlu',
            subtitle: 'Onay sürecinde Cleanza yetkilisi seninle görüşecek',
            value: _ackOfficialInterview,
            onChanged: (v) =>
                setState(() => _ackOfficialInterview = v ?? false),
          ),
          _buildDocCheckbox(
            colorScheme,
            title: 'Belge kontrolü zorunlu',
            subtitle: 'Yüklediğin / onayladığın belgeler doğrulanacak',
            value: _ackDocumentCheck,
            onChanged: (v) => setState(() => _ackDocumentCheck = v ?? false),
          ),
          _buildDocCheckbox(
            colorScheme,
            title: 'Referans kontrolü zorunlu',
            subtitle: 'Referans bilgilerin doğrulanabilir',
            value: _ackReferenceCheck,
            onChanged: (v) => setState(() => _ackReferenceCheck = v ?? false),
          ),
          SizedBox(height: 20.h),
          _buildInfoPanel(
            colorScheme,
            'Başvurun ön incelemeye alınır. Cleanza yetkilisi belge, referans ve hizmet kalitesi kontrolünden sonra hesabını onaylar.',
          ),
          SizedBox(height: 20.h),
          _buildSummaryCard(colorScheme),
        ],
      ),
    );
  }

  Widget _buildSummaryCard(ColorScheme colorScheme) {
    return Container(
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
          Text(
            'Başvuru özeti',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.bold,
            ),
          ),
          SizedBox(height: 10.h),
          _summaryRow('Ana uzmanlık', _primaryCategory ?? '—'),
          _summaryRow(
            'Ek uzmanlıklar',
            _additionalCategories.isEmpty
                ? '—'
                : _additionalCategories.join(', '),
          ),
          _summaryRow(
            'Deneyim',
            _experienceController.text.trim().isEmpty
                ? '—'
                : '${_experienceController.text.trim()} yıl',
          ),
          _summaryRow('Hizmet ili', _serviceCity),
          _summaryRow(
            'Hizmet ilçeleri',
            _selectedDistricts.isEmpty ? '—' : _selectedDistricts.join(', '),
          ),
          _summaryRow(
            'Mahalle / bölge',
            _parsedNeighborhoods().isEmpty
                ? '—'
                : _parsedNeighborhoods().join(', '),
          ),
          _summaryRow(
            'Zorunlu belgeler',
            _requiredDocsComplete ? 'Tamamlandı' : 'Eksik',
          ),
        ],
      ),
    );
  }

  Widget _summaryRow(String label, String value) {
    return Padding(
      padding: EdgeInsets.only(bottom: 6.h),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120.w,
            child: Text(
              label,
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13.sp),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 13.sp,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }

  bool get _requiredDocsComplete =>
      _hasQualificationDoc &&
      _hasIdentityDoc &&
      _hasPortfolioPhotos &&
      _hasCriminalRecordDoc;

  Widget _buildFieldHelper(
    ColorScheme colorScheme,
    String text, {
    bool isRequired = false,
  }) {
    return Padding(
      padding: EdgeInsets.only(left: 4.w, top: 6.h, bottom: 2.h),
      child: Text(
        text,
        style: TextStyle(
          color: isRequired
              ? colorScheme.onSurface.withOpacity(0.72)
              : colorScheme.onSurface.withOpacity(0.58),
          fontSize: 11.5.sp,
          height: 1.45,
        ),
      ),
    );
  }

  Widget _buildDocCheckbox(
    ColorScheme colorScheme, {
    required String title,
    required String subtitle,
    required bool value,
    required ValueChanged<bool?> onChanged,
    String? helperText,
    bool isRequired = false,
  }) {
    final borderColor = isRequired
        ? (value
              ? AppTheme.accentMustard.withOpacity(0.55)
              : AppTheme.accentMustard.withOpacity(0.28))
        : (value
              ? AppTheme.accentMustard.withOpacity(0.55)
              : AppTheme.secondaryGrey.withOpacity(0.3));

    return Container(
      margin: EdgeInsets.only(bottom: isRequired ? 12.h : 10.h),
      decoration: BoxDecoration(
        color: value
            ? AppTheme.accentMustard.withOpacity(isRequired ? 0.1 : 0.08)
            : AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: borderColor, width: isRequired ? 1.2 : 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ProviderInterviewListTileSurface(
            child: CheckboxListTile(
              value: value,
              onChanged: onChanged,
              activeColor: AppTheme.accentMustard,
              checkColor: AppTheme.backgroundOlive,
              title: Text(
                title,
                style: TextStyle(
                  color: colorScheme.onSurface,
                  fontWeight: isRequired ? FontWeight.w700 : FontWeight.w600,
                  fontSize: 14.sp,
                ),
              ),
              subtitle: Text(
                subtitle,
                style: TextStyle(
                  color: isRequired
                      ? AppTheme.accentMustard.withOpacity(0.85)
                      : colorScheme.onSurface.withOpacity(0.65),
                  fontSize: 12.sp,
                  fontWeight: isRequired ? FontWeight.w600 : FontWeight.normal,
                ),
              ),
              controlAffinity: ListTileControlAffinity.leading,
              contentPadding: EdgeInsets.symmetric(horizontal: 8.w),
            ),
          ),
          if (helperText != null)
            Padding(
              padding: EdgeInsets.fromLTRB(52.w, 0, 14.w, 12.h),
              child: _buildFieldHelper(
                colorScheme,
                helperText,
                isRequired: isRequired,
              ),
            ),
        ],
      ),
    );
  }

  InputDecoration _inputDecoration(
    ColorScheme colorScheme, {
    required String label,
    String? hint,
  }) {
    return InputDecoration(
      labelText: label,
      hintText: hint,
      labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.8)),
      hintStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.45)),
      filled: true,
      fillColor: colorScheme.surface,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: colorScheme.onSurface.withOpacity(0.25)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppTheme.accentMustard, width: 1.5),
      ),
    );
  }

  Widget _buildBottomActions(ColorScheme colorScheme) {
    return Container(
      padding: EdgeInsets.fromLTRB(20.w, 12.h, 20.w, 20.h),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        border: Border(
          top: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.25)),
        ),
      ),
      child: Row(
        children: [
          if (_currentStep > 0)
            Expanded(
              child: OutlinedButton(
                onPressed: _isSaving ? null : _goBack,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.textCream,
                  side: BorderSide(
                    color: AppTheme.secondaryGrey.withOpacity(0.5),
                  ),
                  padding: EdgeInsets.symmetric(vertical: 14.h),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text('Geri'),
              ),
            ),
          if (_currentStep > 0) SizedBox(width: 12.w),
          Expanded(
            flex: _currentStep == 0 ? 1 : 2,
            child: ElevatedButton(
              onPressed: _isSaving
                  ? null
                  : (_currentStep == 4 ? _saveSurvey : _goNext),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
                padding: EdgeInsets.symmetric(vertical: 14.h),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              child: _isSaving
                  ? SizedBox(
                      height: 20.h,
                      width: 20.w,
                      child: const CircularProgressIndicator(
                        strokeWidth: 2,
                        valueColor: AlwaysStoppedAnimation<Color>(
                          AppTheme.textCream,
                        ),
                      ),
                    )
                  : Text(
                      _currentStep == 4
                          ? 'Başvuruyu Ön İncelemeye Gönder'
                          : 'Devam Et',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
            ),
          ),
        ],
      ),
    );
  }

  void _goBack() {
    if (_currentStep <= 0) return;
    _pageController.previousPage(
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeInOut,
    );
  }

  void _goNext() {
    final error = _validateStep(_currentStep);
    if (error != null) {
      showThemedSnackBar(context, error, type: FeedbackType.error);
      return;
    }
    _pageController.nextPage(
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeInOut,
    );
  }

  String? _validateStep(int step) {
    switch (step) {
      case 0:
        if (_primaryCategory == null) {
          return 'Ana Uzmanlık seçimi zorunludur.';
        }
        if (_selectedCount < 1) {
          return 'En az 1 uzmanlık alanı seçmelisin.';
        }
        if (_selectedCount > _maxCategories) {
          return 'En fazla 3 uzmanlık seçebilirsin. Cleanza kalite için her işi yapan usta kabul etmez.';
        }
        return null;
      case 1:
        final phoneError = TrustValidation.validateTurkishPhone(
          _phoneController.text.trim(),
        );
        if (phoneError != null) return phoneError;
        final expText = _experienceController.text.trim();
        if (expText.isEmpty) {
          return 'Deneyim yılı zorunludur.';
        }
        final exp = int.tryParse(expText);
        if (exp == null) {
          return 'Deneyim yılı sayısal olmalıdır.';
        }
        if (exp < 0 || exp > 50) {
          return 'Deneyim yılı 0 ile 50 arasında olmalıdır.';
        }
        final bio = _bioController.text.trim();
        if (bio.isEmpty) {
          return 'Kısa profesyonel tanıtım zorunludur.';
        }
        if (bio.length < _minBioLength) {
          return 'Tanıtım en az $_minBioLength karakter olmalıdır.';
        }
        return null;
      case 2:
        if (!_hasQualificationDoc) {
          return 'Mesleki yeterlilik / ustalık belgesi onayı zorunludur.';
        }
        if (!_hasIdentityDoc) {
          return 'Kimlik doğrulama belgesi onayı zorunludur.';
        }
        if (!_hasPortfolioPhotos) {
          return 'Önceki iş fotoğrafları veya portföy onayı zorunludur.';
        }
        if (!_hasCriminalRecordDoc) {
          return 'Adli sicil kaydı onayı zorunludur.';
        }
        return null;
      case 3:
        if (_selectedDistricts.isEmpty) {
          return 'En az 1 hizmet ilçesi seçmelisin.';
        }
        if (_selectedDistricts.length > _maxDistricts) {
          return 'En fazla 5 hizmet bölgesi seçebilirsin. Cleanza kalite ve erişilebilirlik için bölge sınırı uygular.';
        }
        if (_parsedNeighborhoods().isEmpty) {
          return 'En az 1 mahalle veya hizmet bölgesi girmelisin.';
        }
        return null;
      case 4:
        if (!_ackOfficialInterview) {
          return 'Yetkili görüşmesi onayı zorunludur.';
        }
        if (!_ackDocumentCheck) {
          return 'Belge kontrolü onayı zorunludur.';
        }
        if (!_ackReferenceCheck) {
          return 'Referans kontrolü onayı zorunludur.';
        }
        return null;
      default:
        return null;
    }
  }

  Future<void> _saveSurvey() async {
    for (var step = 0; step <= 4; step++) {
      final error = _validateStep(step);
      if (error != null) {
        showThemedSnackBar(context, error, type: FeedbackType.error);
        if (step != _currentStep) {
          _pageController.animateToPage(
            step,
            duration: const Duration(milliseconds: 280),
            curve: Curves.easeInOut,
          );
        }
        return;
      }
    }

    final verified = await requireVerifiedPhoneBefore(
      context: context,
      ref: ref,
      user: widget.user,
      candidatePhone: _phoneController.text.trim(),
    );
    if (!verified || !mounted) return;

    setState(() => _isSaving = true);
    try {
      final firestore = ref.read(firestoreServiceProvider);
      final selectedCategories = _allSelectedCategories;
      final experienceYears = int.parse(_experienceController.text.trim());
      final bio = _bioController.text.trim();

      final providerDocuments = <String, dynamic>{
        'qualificationCertificateConfirmed': _hasQualificationDoc,
        'identityDocumentConfirmed': _hasIdentityDoc,
        'portfolioPhotosConfirmed': _hasPortfolioPhotos,
        'criminalRecordConfirmed': _hasCriminalRecordDoc,
        'taxPlateProvided': _hasTaxPlate,
        'chamberRegistrationProvided': _hasChamberRegistration,
        if (_referenceNameController.text.trim().isNotEmpty)
          'referenceName': _referenceNameController.text.trim(),
        if (_referencePhoneController.text.trim().isNotEmpty)
          'referencePhone': _referencePhoneController.text.trim(),
      };

      final providerVerification = <String, dynamic>{
        'officialInterviewRequired': _ackOfficialInterview,
        'documentCheckRequired': _ackDocumentCheck,
        'referenceCheckRequired': _ackReferenceCheck,
        'submittedAt': FieldValue.serverTimestamp(),
      };

      final neighborhoods = _parsedNeighborhoods();
      final serviceAreas = _selectedDistricts
          .map((d) => '$_serviceCity/$d')
          .toList();
      final refreshedUser =
          ref.read(currentUserModelProvider).valueOrNull ?? widget.user;
      final normalizedPhone = TrustValidation.normalizeTurkishPhone(
        _phoneController.text.trim(),
      );
      final storedPhone = TrustValidation.normalizeTurkishPhone(
        refreshedUser.phoneNumber,
      );
      final phoneChanged =
          normalizedPhone != null &&
          storedPhone != null &&
          normalizedPhone != storedPhone;

      final updated = widget.user.copyWith(
        phoneNumber: normalizedPhone ?? refreshedUser.phoneNumber,
        phoneVerified: phoneChanged ? false : true,
        phoneVerifiedAt: phoneChanged
            ? null
            : (refreshedUser.phoneVerifiedAt ?? DateTime.now()),
        serviceCategories: selectedCategories,
        profession: _primaryCategory,
        primaryCategory: _primaryCategory,
        bio: bio,
        experienceYears: experienceYears,
        serviceCity: _serviceCity,
        serviceDistricts: List<String>.from(_selectedDistricts),
        serviceNeighborhoods: neighborhoods,
        serviceAreas: serviceAreas,
        city: _serviceCity,
        acceptsEmergencyJobs: _acceptsEmergencyJobs,
        acceptsDiscoveryJobs: _acceptsDiscoveryJobs,
        acceptsScheduledJobs: _acceptsScheduledJobs,
        isProvider: true,
        isProviderApproved: false,
        providerStatus: 'pending_review',
        providerTier: ProviderTier.applicant,
        canBid: false,
        canDoDiscovery: false,
        canReceiveEmergencyJobs: false,
        canReceiveScheduledJobs: false,
        documentsRequired: true,
        interviewCompleted: true,
        providerDocuments: providerDocuments,
        providerVerification: providerVerification,
        updatedAt: DateTime.now(),
      );

      await firestore.updateUser(updated);

      await FirebaseFirestore.instance
          .collection('users')
          .doc(widget.user.uid)
          .set({
            'selectedCategories': selectedCategories,
            'serviceCity': _serviceCity,
            'serviceDistricts': _selectedDistricts,
            'serviceNeighborhoods': neighborhoods,
            'serviceAreas': serviceAreas,
            'acceptsEmergencyJobs': _acceptsEmergencyJobs,
            'acceptsDiscoveryJobs': _acceptsDiscoveryJobs,
            'acceptsScheduledJobs': _acceptsScheduledJobs,
            'roles': FieldValue.arrayUnion(['provider']),
            'isProvider': true,
            'isProviderApproved': false,
            'providerStatus': 'pending_review',
            'providerTier': ProviderTier.applicant,
            'canBid': false,
            'canDoDiscovery': false,
            'canReceiveEmergencyJobs': false,
            'canReceiveScheduledJobs': false,
            'documentsRequired': true,
            'interviewCompleted': true,
          }, SetOptions(merge: true));

      // Usta belge sistemi (operatör onayı 2026-08-03): seçilen
      // kategorilerden herhangi biri mesleki belge zorunlu tutuyorsa
      // (bkz. ServiceCatalog.requiredProviderDocuments) ve usta "belgem
      // var" onay kutusunu işaretlediyse, admin incelemesine düşecek bir
      // "pending" yeterlilik kaydı oluştur. Onaylanana kadar bu kategoride
      // riskli işlere teklif veremez — bkz. regulated_work_gate.ts.
      if (_hasQualificationDoc) {
        await _submitRegulatedCapabilityRequests(selectedCategories);
      }

      if (mounted) {
        showThemedSnackBar(
          context,
          'Başvurun ön incelemeye alındı. Onay sonrası iş alabileceksin.',
          type: FeedbackType.success,
        );
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (_) => const ProviderHomeScreen()),
          (route) => false,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Başvuru kaydedilemedi: $e',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  /// Selected categories that require a professional document (per
  /// ServiceCatalog matrix) each get a 'pending' providerCapabilities
  /// record submitted for admin review. Best-effort: a failure here must
  /// not block the provider application itself, which already succeeded.
  Future<void> _submitRegulatedCapabilityRequests(
    List<String> selectedCategoryNames,
  ) async {
    final callable = FirebaseFunctions.instanceFor(
      region: 'us-central1',
    ).httpsCallable('submitProviderCapabilityRequest');
    final requestedKeys = <String>{};
    for (final categoryName in selectedCategoryNames) {
      // Selected categories are display names ('Elektrik', 'Kombi ve
      // Klima') — resolve to the catalog serviceId ('elektrik', 'klima')
      // before checking requiredProviderDocuments.
      final config = ServiceCatalog.resolve(serviceName: categoryName);
      if (config == null) continue;

      if (config.regulatedSubcategories.isNotEmpty) {
        final selectedSubIds =
            _selectedSubcategoryIds[config.serviceId] ?? const <String>{};
        for (final sub in config.regulatedSubcategories) {
          if (!selectedSubIds.contains(sub.id)) continue;
          if (sub.requiredProviderDocuments.isEmpty) continue;
          final key = '${config.serviceId}_${sub.id}';
          if (!requestedKeys.add(key)) continue;
          try {
            await callable.call(<String, dynamic>{
              'categoryId': config.serviceId,
              'subcategoryId': sub.id,
            });
          } catch (_) {
            // Best-effort — provider can resubmit later from their
            // profile; don't block the application flow on this.
          }
        }
        continue;
      }

      if (config.requiredProviderDocuments.isEmpty) continue;
      if (!requestedKeys.add(config.serviceId)) continue;
      try {
        await callable.call(<String, dynamic>{
          'categoryId': config.serviceId,
        });
      } catch (_) {
        // Best-effort — provider can resubmit later from their profile;
        // don't block the application flow on this.
      }
    }
  }
}
