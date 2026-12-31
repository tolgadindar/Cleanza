import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';

import '../core/services/service_catalog.dart';
import '../features/job_create/job_intake_config.dart';
import '../core/utils/safe_dropdown.dart';
import '../utils/turkish_cities.dart';
import '../core/shell/android_app_promo_banner.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../core/trust/trust_validation.dart';
import '../models/user_model.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import '../widgets/common/use_my_location_button.dart';
import 'provider_home_screen.dart';
import '../widgets/phone_verification_gate.dart';
import '../core/routing/app_mode_navigation.dart';
import '../core/routing/staff_routing.dart';

@visibleForTesting
class ProviderInterviewListTileSurface extends StatelessWidget {
  const ProviderInterviewListTileSurface({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) =>
      Material(color: Colors.transparent, child: child);
}

/// Required fields of the application, in the order they appear on screen.
enum _Field {
  category('Ana uzmanlık'),
  city('İl'),
  districts('İlçe'),
  neighborhoods('Mahalle'),
  ack('Onay kutusu');

  const _Field(this.label);
  final String label;
}

class ProviderInterviewScreen extends ConsumerStatefulWidget {
  final UserModel user;

  /// Widget tests have no Firebase app for the staff redirect to read.
  @visibleForTesting
  final bool checkStaffRedirect;

  const ProviderInterviewScreen({
    super.key,
    required this.user,
    this.checkStaffRedirect = true,
  });

  @override
  ConsumerState<ProviderInterviewScreen> createState() =>
      _ProviderInterviewScreenState();
}

class _ProviderInterviewScreenState
    extends ConsumerState<ProviderInterviewScreen> {
  static const int _maxCategories = 3;
  static const int _maxDistricts = 5;

  static const List<String> _stepTitles = ['Uzmanlık ve Bölge', 'Onay'];

  // Platformun tüm kategorileri (15) — tek kaynak JobIntakeConfig.
  // Önceden burada ayrı, elle yazılmış 12'lik bir kopya vardı (Çilingir, Su
  // Arıtma, Demir Doğrama eksik); provider_quick_lead_screen.dart'ta aynı
  // türden kayma zaten fark edilip düzeltilmişti (2026-10-03) — bu ekran o
  // zaman gözden kaçmış. Gerçek bir usta kayıt akışında "sadece 3 kategori
  // görünüyor" şikayetiyle fark edildi (2026-10-07): bu Wrap (satır ~457),
  // zaten SingleChildScrollView içinde, kaydırılınca tamamı görünüyor — 3
  // görünmesi muhtemelen ilk satırdı. Asıl veri hatası buydu: liste kanonik
  // 15 ile senkron değildi.
  final List<String> _categories = JobIntakeConfig.mainCategoryLabels;

  final PageController _pageController = PageController();
  int _currentStep = 0;
  bool _isSaving = false;
  // Steps the usta has tried to leave: their missing fields are marked.
  final Set<int> _checkedSteps = {};
  final Map<_Field, GlobalKey> _fieldKeys = {
    for (final field in _Field.values) field: GlobalKey(),
  };
  List<String> _visibleCategories = const [];
  bool _phoneNotVerified = false;
  String? _categoryLimitWarning;

  String? _primaryCategory;
  final List<String> _additionalCategories = [];
  // Usta belge sistemi (operatör talebi 2026-08-03): bazı kategoriler
  // (ör. Kombi ve Klima -> Klima / Kombi-Doğalgaz) bağımsız belge
  // gerektiren alt uzmanlıklara ayrılır. Key: resolved serviceId.
  final Map<String, Set<String>> _selectedSubcategoryIds = {};

  // Kayıt sonrası ustayı bloke eden uzun form kaldırıldı (operatör talebi
  // 2026-08-14): teklif verebilmek/Rozetli Usta için gereken kimlik, adres,
  // adli sicil ve kategoriye özel belgeler artık usta profilindeki
  // "Belgelerim" ekranından (bkz. provider_documents_screen.dart) kendi
  // hızında yüklenir — burada tek bir onay yeterli.
  bool _ackConfirmed = false;

  // Null until the usta picks it: a preselected İzmir is easy to miss for
  // someone who works in İstanbul or Ankara.
  String? _serviceCity;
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
      if (!widget.checkStaffRedirect || !mounted) return;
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
    final verification = user.providerVerification ?? {};
    _ackConfirmed = verification['officialInterviewRequired'] == true;

    _serviceCity =
        TurkishCities.normalizeCity(user.serviceCity) ??
        TurkishCities.normalizeCity(user.city);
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
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Kısa Mülakat',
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
    _visibleCategories = categories;
    return Column(
      children: [
        const AndroidAppPromoBanner(
          message:
              "Yeni işlerden anında haberdar olmak için Cleanza Usta'yı Android'e indir.",
        ),
        _buildStepHeader(colorScheme),
        Expanded(
          child: PageView(
            controller: _pageController,
            physics: const NeverScrollableScrollPhysics(),
            onPageChanged: (index) => setState(() => _currentStep = index),
            children: [
              _buildStepOne(colorScheme, categories, loadError),
              _buildStepTwoConfirm(colorScheme),
            ],
          ),
        ),
        _buildBottomActions(colorScheme),
      ],
    );
  }

  Widget _buildStepHeader(ColorScheme colorScheme) {
    final incomplete = [
      for (var step = 0; step < _stepTitles.length; step++)
        if (_checkedSteps.contains(step) && _stepErrors(step).isNotEmpty) step,
    ];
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
            'Adım ${_currentStep + 1}/2',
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
            children: List.generate(2, (index) {
              final active = index <= _currentStep;
              return Expanded(
                child: Container(
                  height: 4.h,
                  margin: EdgeInsets.only(right: index < 1 ? 6.w : 0),
                  decoration: BoxDecoration(
                    color: incomplete.contains(index)
                        ? _errorColor
                        : active
                        ? AppTheme.accentMustard
                        : AppTheme.secondaryGrey.withOpacity(0.35),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              );
            }),
          ),
          for (final step in incomplete)
            InkWell(
              onTap: () => _revealError(step),
              child: Padding(
                padding: EdgeInsets.only(top: 8.h),
                child: Row(
                  children: [
                    Icon(Icons.error_outline, color: _errorColor, size: 18),
                    SizedBox(width: 6.w),
                    Expanded(
                      child: Text(
                        '${step + 1}. adımda eksik: '
                        '${_stepErrors(step).keys.map((f) => f.label).join(', ')}',
                        style: TextStyle(color: _errorColor, fontSize: 13.sp),
                      ),
                    ),
                  ],
                ),
              ),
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

  Widget _buildStepOne(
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
            key: _fieldKeys[_Field.category],
            value: categories.contains(_primaryCategory)
                ? _primaryCategory
                : null,
            decoration: _inputDecoration(
              colorScheme,
              label: 'Ana uzmanlık alanını seç *',
              errorText: _errorFor(0, _Field.category),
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
          SizedBox(height: 28.h),
          Divider(color: AppTheme.secondaryGrey.withOpacity(0.3)),
          SizedBox(height: 20.h),
          ..._buildServiceAreaChildren(colorScheme),
        ],
      ),
    );
  }

  Widget _buildCategoryDocumentPanel(
    ColorScheme colorScheme,
    String categoryName,
  ) {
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
      final selected =
          _selectedSubcategoryIds[config.serviceId] ?? const <String>{};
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
              (s) =>
                  selected.contains(s.id) &&
                  s.requiredProviderDocuments.isNotEmpty,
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

  List<Widget> _buildServiceAreaChildren(ColorScheme colorScheme) {
    return [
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
          border: Border.all(color: AppTheme.accentMustard.withOpacity(0.5)),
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
        key: _fieldKeys[_Field.city],
        name: 'provider-interview-service-city',
        value: _serviceCity,
        normalizeAsCity: true,
        decoration: _inputDecoration(
          colorScheme,
          label: 'Hizmet ili *',
          errorText: _errorFor(0, _Field.city),
        ),
        items: TurkishCities.providerCities,
        onChanged: (val) {
          if (val == null) return;
          setState(() => _changeCity(val));
        },
      ),
      if (_serviceCity != null && _serviceCity != TurkishCities.defaultCity) ...[
        SizedBox(height: 6.h),
        Text(
          'Müşteri taleplerini il il açıyoruz. İlinde henüz açılmadıysa kaydın '
          'hazır bekler.',
          style: TextStyle(
            color: colorScheme.onSurface.withOpacity(0.75),
            fontSize: 13.sp,
          ),
        ),
      ],
      SizedBox(height: 8.h),
      UseMyLocationButton(
        onAccepted: (city, district) {
          setState(() => _changeCity(city));
          _toggleDistrict(district, true);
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
        _serviceCity == null
            ? 'Önce hizmet ilini seç, ilçeler burada açılır.'
            : 'Hizmet verebileceğin en fazla 5 ilçeyi seç. En az 1 ilçe zorunludur.',
        style: TextStyle(
          color: colorScheme.onSurface.withOpacity(0.75),
          fontSize: 13.sp,
        ),
      ),
      SizedBox(height: 12.h),
      _requiredFrame(
        field: _Field.districts,
        error: _errorFor(0, _Field.districts),
        child: Wrap(
          spacing: 10,
          runSpacing: 10,
          children: TurkishCities.districtsForCity(_serviceCity).map((
            district,
          ) {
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
        key: _fieldKeys[_Field.neighborhoods],
        controller: _neighborhoodController,
        maxLines: 3,
        style: TextStyle(color: colorScheme.onSurface),
        onChanged: (_) {
          if (_checkedSteps.isNotEmpty) setState(() {});
        },
        decoration: _inputDecoration(
          colorScheme,
          label: 'Mahalle veya hizmet bölgeleri *',
          hint: switch (_serviceCity) {
            'İstanbul' => 'Örn: Moda, Levent, Florya (virgülle ayırabilirsin)',
            'Ankara' => 'Örn: Kızılay, Çayyolu, Batıkent (virgülle ayırabilirsin)',
            _ => 'Örn: Alsancak, Göztepe, Evka-3 (virgülle ayırabilirsin)',
          },
          errorText: _errorFor(0, _Field.neighborhoods),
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
    ];
  }

  void _changeCity(String city) {
    _serviceCity = city;
    final validDistricts = TurkishCities.districtsForCity(city).toSet();
    _selectedDistricts.removeWhere((d) => !validDistricts.contains(d));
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

  Widget _buildStepTwoConfirm(ColorScheme colorScheme) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Son Adım',
            style: TextStyle(
              color: colorScheme.onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 16.sp,
            ),
          ),
          SizedBox(height: 8.h),
          _buildInfoPanel(
            colorScheme,
            'Başvurun ön incelemeye alınır. Cleanza yetkilisi seninle iletişime geçip hesabını onaylar. '
            'Teklif verebilmek ve Rozetli Usta olabilmek için gereken belgeleri (kimlik, adres, adli sicil ve varsa kategoriye özel belgeler) '
            'istediğin zaman profilindeki "Belgelerim" bölümünden yükleyebilirsin.',
          ),
          SizedBox(height: 20.h),
          _requiredFrame(
            field: _Field.ack,
            error: _errorFor(1, _Field.ack),
            child: _buildDocCheckbox(
              colorScheme,
              title: 'Bilgilerimin doğru olduğunu onaylıyorum',
              subtitle:
                  'Cleanza yetkilisi onay için seninle iletişime geçecek.',
              value: _ackConfirmed,
              onChanged: (v) => setState(() => _ackConfirmed = v ?? false),
              isRequired: true,
            ),
          ),
          if (_phoneNotVerified) ...[
            SizedBox(height: 12.h),
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: _errorColor, width: 1.5),
              ),
              child: Text(
                _phoneMessage,
                style: TextStyle(color: _errorColor, fontSize: 13.sp),
              ),
            ),
          ],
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
          _summaryRow('Hizmet ili', _serviceCity ?? '-'),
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

  static const Color _errorColor = Color(0xFFFF8A80);
  static const String _phoneMessage =
      'Telefon numaran doğrulanmadı. Başvuruyu göndermek için düğmeye tekrar '
      'bas ve SMS kodunu gir.';

  /// Red frame and an explanation under a required field that is still empty.
  Widget _requiredFrame({
    required _Field field,
    required String? error,
    required Widget child,
  }) {
    return Column(
      key: _fieldKeys[field],
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: double.infinity,
          padding: EdgeInsets.all(error == null ? 0 : 10),
          decoration: error == null
              ? null
              : BoxDecoration(
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: _errorColor, width: 1.5),
                ),
          child: child,
        ),
        if (error != null)
          Padding(
            padding: EdgeInsets.only(top: 6.h, left: 4.w),
            child: Text(
              error,
              style: TextStyle(color: _errorColor, fontSize: 13.sp),
            ),
          ),
      ],
    );
  }

  InputDecoration _inputDecoration(
    ColorScheme colorScheme, {
    required String label,
    String? hint,
    String? errorText,
  }) {
    OutlineInputBorder errorBorder(double width) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: BorderSide(color: _errorColor, width: width),
    );
    return InputDecoration(
      labelText: label,
      hintText: hint,
      errorText: errorText,
      errorMaxLines: 3,
      errorStyle: const TextStyle(color: _errorColor, fontSize: 13),
      errorBorder: errorBorder(1.5),
      focusedErrorBorder: errorBorder(2),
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
        borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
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
                  : (_currentStep == 1 ? _saveSurvey : _goNext),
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
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        valueColor: AlwaysStoppedAnimation<Color>(
                          AppTheme.textCream,
                        ),
                      ),
                    )
                  : Text(
                      _currentStep == 1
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
    if (_stepErrors(_currentStep).isNotEmpty) {
      _revealError(_currentStep);
      return;
    }
    _pageController.nextPage(
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeInOut,
    );
  }

  /// What is still missing on a step. Optional fields never appear here.
  Map<_Field, String> _stepErrors(int step) {
    switch (step) {
      case 0:
        return {
          // A category saved earlier that the list no longer offers shows as
          // an empty dropdown, so it counts as missing.
          if (!_visibleCategories.contains(_primaryCategory))
            _Field.category: 'Ana Uzmanlık seçimi zorunludur.'
          else if (_selectedCount > _maxCategories)
            _Field.category:
                'En fazla 3 uzmanlık seçebilirsin. Cleanza kalite için her işi yapan usta kabul etmez.',
          if (_serviceCity == null) _Field.city: 'Hizmet ilini seçmelisin.',
          if (_selectedDistricts.isEmpty)
            _Field.districts: 'En az 1 hizmet ilçesi seçmelisin.'
          else if (_selectedDistricts.length > _maxDistricts)
            _Field.districts:
                'En fazla 5 hizmet bölgesi seçebilirsin. Cleanza kalite ve erişilebilirlik için bölge sınırı uygular.',
          if (_parsedNeighborhoods().isEmpty)
            _Field.neighborhoods:
                'En az 1 mahalle veya hizmet bölgesi girmelisin.',
        };
      case 1:
        return {
          if (!_ackConfirmed)
            _Field.ack: 'Devam etmek için onay kutusunu işaretlemelisin.',
        };
      default:
        return const {};
    }
  }

  String? _errorFor(int step, _Field field) =>
      _checkedSteps.contains(step) ? _stepErrors(step)[field] : null;

  /// Marks the step, goes to it and scrolls to its first missing field.
  Future<void> _revealError(int step) async {
    final errors = _stepErrors(step);
    if (errors.isEmpty) return;
    setState(() => _checkedSteps.add(step));
    if (step != _currentStep) {
      await _pageController.animateToPage(
        step,
        duration: const Duration(milliseconds: 280),
        curve: Curves.easeInOut,
      );
    }
    await WidgetsBinding.instance.endOfFrame;
    final target = _fieldKeys[errors.keys.first]?.currentContext;
    if (target == null || !target.mounted) return;
    await Scrollable.ensureVisible(
      target,
      alignment: 0.2,
      duration: const Duration(milliseconds: 250),
    );
  }

  Future<void> _saveSurvey() async {
    final incomplete = [
      for (var step = 0; step < _stepTitles.length; step++)
        if (_stepErrors(step).isNotEmpty) step,
    ];
    if (incomplete.isNotEmpty) {
      setState(() => _checkedSteps.addAll(incomplete));
      await _revealError(incomplete.first);
      return;
    }

    // Telefon numarası zaten kayıt sırasında gerçek SMS OTP ile doğrulandı
    // (bkz. AuthService.signUpWithEmail) — burada tekrar toplamıyoruz,
    // sadece halihazırda doğrulanmış olduğunu teyit ediyoruz.
    final verified = await requireVerifiedPhoneBefore(
      context: context,
      ref: ref,
      user: widget.user,
      candidatePhone: widget.user.phoneNumber,
      allowAccountSwitch: true,
    );
    if (!mounted) return;
    if (!verified) {
      // Closing the SMS sheet used to end here without a word.
      setState(() => _phoneNotVerified = true);
      showThemedSnackBar(context, _phoneMessage, type: FeedbackType.error);
      return;
    }

    setState(() {
      _phoneNotVerified = false;
      _isSaving = true;
    });
    try {
      final firestore = ref.read(firestoreServiceProvider);
      final selectedCategories = _allSelectedCategories;

      final providerVerification = <String, dynamic>{
        'officialInterviewRequired': _ackConfirmed,
        'submittedAt': FieldValue.serverTimestamp(),
      };

      final neighborhoods = _parsedNeighborhoods();
      final serviceAreas = _selectedDistricts
          .map((d) => '$_serviceCity/$d')
          .toList();

      final updated = widget.user.copyWith(
        serviceCategories: selectedCategories,
        profession: _primaryCategory,
        primaryCategory: _primaryCategory,
        serviceCity: _serviceCity,
        serviceDistricts: List<String>.from(_selectedDistricts),
        serviceNeighborhoods: neighborhoods,
        serviceAreas: serviceAreas,
        city: _serviceCity,
        // "Konak" must not stay next to a new province.
        district:
            TurkishCities.normalizeDistrict(_serviceCity, widget.user.district) ??
            _selectedDistricts.first,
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
}
