import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/errors/safe_user_error.dart';
import '../core/theme/app_theme.dart';
import 'package:uuid/uuid.dart';
import 'package:image_picker/image_picker.dart';
import 'dart:io';
import 'package:flutter/services.dart';
import '../utils/feedback_utils.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../core/error/error_handler.dart';
import '../core/constants/app_constants.dart';
import '../core/layout/customer_flow_layout.dart';
import '../core/utils/safe_dropdown.dart';
import '../utils/turkish_cities.dart';
import '../widgets/phone_verification_gate.dart';
import '../core/trust/trust_validation.dart';
import '../models/job_card.dart';
import '../services/discovery_service.dart';
import 'home_screen.dart';

class CreateRequestScreen extends ConsumerStatefulWidget {
  final String serviceName; // Örn: "Ev Temizliği"

  const CreateRequestScreen({super.key, required this.serviceName});

  @override
  ConsumerState<CreateRequestScreen> createState() =>
      _CreateRequestScreenState();
}

class _CreateRequestScreenState extends ConsumerState<CreateRequestScreen> {
  // Seçim Durumları
  int _selectedRoomOption = 1; // Varsayılan 2+1
  int _selectedTimeSlot = -1;
  int _selectedDateIndex = 0;
  bool _isLoading = false;
  JobType _selectedJobType = JobType.ariza;
  String? _selectedCategory;
  String? _selectedJobLayer; // Arıza / Onarım / Montaj
  String? _selectedDetail;
  String? _selectedCity;
  String? _selectedDistrict;
  JobUrgency _selectedUrgency = JobUrgency.planli;
  MaterialStatus _selectedMaterial = MaterialStatus.malzemesiz;
  EquipmentNeed _selectedEquipment = EquipmentNeed.gereksiz;
  final Set<String> _selectedRiskTags = {};
  final List<File> _selectedImages = []; // Yüklenen fotoğraflar
  final ImagePicker _imagePicker = ImagePicker();

  // Form controllers
  final _descriptionController = TextEditingController();
  final _budgetMinController = TextEditingController();
  final _budgetMaxController = TextEditingController();
  final _sqmController = TextEditingController();
  final _roomCountController = TextEditingController();
  final _materialQualityController = TextEditingController();
  final _addressController = TextEditingController();
  final _crewController = TextEditingController();
  bool _equipmentProvided = false;
  bool _logisticsProvided = false;
  bool _physicalDiscovery = false;
  bool _isProject = false;
  final double _discoveryFee =
      300; // ücretli fiziki keşif bilgilendirme (varsayılan)
  double? _estimatedPrice;

  // Risk etiketleri
  final List<String> _riskOptions = AppConstants.riskOptions;

  // Keşif Motoru
  final DiscoveryService _discoveryService = const DiscoveryService();

  // Örnek Veriler
  final List<String> _roomOptions = AppConstants.roomOptions;
  final List<String> _timeSlots = AppConstants.timeSlots;
  final Map<String, Map<String, List<String>>> _fallbackHierarchy =
      AppConstants.fallbackHierarchy;
  final List<String> _defaultDetails = AppConstants.defaultJobDetails;

  Map<String, Map<String, List<String>>> _mapServiceTypesToHierarchy(
    List<Map<String, dynamic>> services,
  ) {
    final Map<String, Map<String, List<String>>> result = {};
    for (final service in services) {
      final name = service['name'] as String? ?? '';
      final layers = service['layers'] as List<dynamic>? ?? [];
      final layerMap = <String, List<String>>{};
      for (final layer in layers) {
        final layerName = (layer['name'] as String?) ?? '';
        final details = (layer['details'] as List<dynamic>? ?? [])
            .map((e) => e.toString())
            .toList();
        if (layerName.isNotEmpty) {
          layerMap[layerName] = details.isNotEmpty ? details : _defaultDetails;
        }
      }
      if (name.isNotEmpty) {
        result[name] = layerMap.isNotEmpty
            ? layerMap
            : {"Genel": _defaultDetails};
      }
    }
    return result.isNotEmpty ? result : _fallbackHierarchy;
  }

  // Gelecek 7 günün tarihleri (Dinamik)
  List<String> get _dates {
    final now = DateTime.now();
    final dates = <String>[];
    final weekdays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

    for (int i = 0; i < 7; i++) {
      final date = now.add(Duration(days: i));
      dates.add('${weekdays[date.weekday - 1]}\n${date.day}');
    }
    return dates;
  }

  DateTime get _selectedDateTime {
    final now = DateTime.now();
    final selectedDate = now.add(Duration(days: _selectedDateIndex));
    final timeString = _selectedTimeSlot >= 0
        ? _timeSlots[_selectedTimeSlot]
        : "09:00";
    final timeParts = timeString.split(':');
    return DateTime(
      selectedDate.year,
      selectedDate.month,
      selectedDate.day,
      int.parse(timeParts[0]),
      int.parse(timeParts[1]),
    );
  }

  @override
  void initState() {
    super.initState();
    _selectedCategory = widget.serviceName;
    final userModel = ref.read(currentUserModelProvider).value;
    if (userModel != null) {
      _addressController.text = userModel.address ?? '';
      final location = TurkishCities.normalizeLocationPair(
        city: userModel.city,
        district: userModel.district,
      );
      _selectedCity = location.city;
      _selectedDistrict = location.district;
    }
  }

  @override
  void dispose() {
    _descriptionController.dispose();
    _budgetMinController.dispose();
    _budgetMaxController.dispose();
    _sqmController.dispose();
    _roomCountController.dispose();
    _materialQualityController.dispose();
    _addressController.dispose();
    _crewController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final serviceTypesAsync = ref.watch(serviceTypesProvider);

    final services = serviceTypesAsync.asData?.value ?? [];
    final Map<String, Map<String, List<String>>> serviceHierarchy =
        serviceTypesAsync.when(
          data: (services) => _mapServiceTypesToHierarchy(services),
          loading: () => _fallbackHierarchy,
          error: (_, __) => _fallbackHierarchy,
        );

    return GestureDetector(
      onTap: () => FocusScope.of(context).unfocus(),
      behavior: HitTestBehavior.opaque,
      child: Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.customer,
          title: widget.serviceName,
        ),
        body: Column(
          children: [
            Expanded(
              child: CustomerFlowContent(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Hizmet Seçimi - Çok katmanlı hiyerarşi (Kategori > İş Türü > Detay)
                    Text(
                      "Hizmet seçimi (kategori > iş türü > detay)",
                      style: textTheme.titleMedium?.copyWith(
                        color: colorScheme.primary,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    DropdownButtonFormField<String>(
                      value: _selectedCategory ?? widget.serviceName,
                      decoration: const InputDecoration(labelText: "Kategori"),
                      items: [...serviceHierarchy.keys, widget.serviceName]
                          .toSet()
                          .map((cat) {
                            return DropdownMenuItem(
                              value: cat,
                              child: Text(cat),
                            );
                          })
                          .toList(),
                      onChanged: (val) {
                        setState(() {
                          _selectedCategory = val;
                          _selectedJobLayer = null;
                          _selectedDetail = null;
                          _recalcEstimate(services);
                        });
                      },
                    ),
                    SizedBox(height: 12.h),
                    DropdownButtonFormField<String>(
                      value: _selectedJobLayer,
                      decoration: const InputDecoration(
                        labelText: "İş Türü (Arıza/Onarım/Montaj)",
                      ),
                      items:
                          (serviceHierarchy[_selectedCategory ??
                                          widget.serviceName]
                                      ?.keys ??
                                  _fallbackHierarchy.keys)
                              .map(
                                (v) =>
                                    DropdownMenuItem(value: v, child: Text(v)),
                              )
                              .toList(),
                      onChanged: (val) {
                        setState(() {
                          _selectedJobLayer = val;
                          _selectedDetail = null;
                          if (val == "Arıza") _selectedJobType = JobType.ariza;
                          if (val == "Onarım")
                            _selectedJobType = JobType.onarim;
                          if (val == "Montaj")
                            _selectedJobType = JobType.montaj;
                        });
                      },
                    ),
                    SizedBox(height: 12.h),
                    DropdownButtonFormField<String>(
                      value: _selectedDetail,
                      decoration: const InputDecoration(
                        labelText: "Spesifik Detay",
                      ),
                      items:
                          (serviceHierarchy[_selectedCategory ??
                                      widget.serviceName]?[_selectedJobLayer] ??
                                  _defaultDetails)
                              .toSet()
                              .map(
                                (d) =>
                                    DropdownMenuItem(value: d, child: Text(d)),
                              )
                              .toList(),
                      onChanged: (val) {
                        setState(() => _selectedDetail = val);
                        _recalcEstimate(services);
                      },
                    ),
                    SizedBox(height: 8.h),
                    const Text(
                      "Bu bilgiler fiyatlandırma için zorunludur. Cleanza organizasyon ve yönlendirme sağlar; hizmeti bağımsız sağlayıcılar sunar.",
                      style: TextStyle(fontSize: 12.5),
                    ),
                    SizedBox(height: 24.h),

                    // Konum / Adres (zorunlu)
                    TextField(
                      controller: _addressController,
                      style: TextStyle(color: colorScheme.onSurface),
                      decoration: InputDecoration(
                        labelText: "Adres / Konum",
                        hintText: "Mahalle, sokak, bina no",
                        labelStyle: TextStyle(
                          color: colorScheme.onSurface.withOpacity(0.7),
                        ),
                        filled: true,
                        fillColor: colorScheme.surface,
                        prefixIcon: const Icon(Icons.location_on_outlined),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(
                            color: colorScheme.onSurface.withOpacity(0.25),
                          ),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(
                            color: colorScheme.primary,
                            width: 1.5,
                          ),
                        ),
                      ),
                    ),

                    SizedBox(height: 16.h),
                    SafeDropdownButtonFormField(
                      name: 'create-request-city',
                      value: _selectedCity,
                      normalizeAsCity: true,
                      decoration: InputDecoration(
                        labelText: 'İl',
                        labelStyle: TextStyle(
                          color: colorScheme.onSurface.withOpacity(0.7),
                        ),
                        filled: true,
                        fillColor: colorScheme.surface,
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(
                            color: colorScheme.onSurface.withOpacity(0.25),
                          ),
                        ),
                      ),
                      items: TurkishCities.allCities,
                      onChanged: (city) {
                        setState(() {
                          _selectedCity = city;
                          final districts = TurkishCities.districtsForCity(
                            city,
                          );
                          _selectedDistrict = districts.isNotEmpty
                              ? districts.first
                              : null;
                        });
                      },
                    ),
                    SizedBox(height: 12.h),
                    SafeDropdownButtonFormField(
                      name: 'create-request-district',
                      value: _selectedDistrict,
                      cityForDistrict: _selectedCity,
                      decoration: InputDecoration(
                        labelText: 'İlçe',
                        labelStyle: TextStyle(
                          color: colorScheme.onSurface.withOpacity(0.7),
                        ),
                        filled: true,
                        fillColor: colorScheme.surface,
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(
                            color: colorScheme.onSurface.withOpacity(0.25),
                          ),
                        ),
                      ),
                      items: TurkishCities.districtsForCity(_selectedCity),
                      onChanged: _selectedCity == null
                          ? null
                          : (district) =>
                                setState(() => _selectedDistrict = district),
                    ),

                    SizedBox(height: 24.h),

                    // Metrekare ve Oda sayısı
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _sqmController,
                            keyboardType: TextInputType.number,
                            style: TextStyle(color: AppTheme.textCream),
                            onChanged: (_) => _recalcEstimate(
                              serviceTypesAsync.asData?.value ?? [],
                            ),
                            decoration: InputDecoration(
                              labelText: "Metrekare",
                              hintText: "Örn: 120",
                              labelStyle: TextStyle(
                                color: AppTheme.textCream.withOpacity(0.7),
                              ),
                              filled: true,
                              fillColor: AppTheme.surfaceOlive,
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                                borderSide: BorderSide(
                                  color: AppTheme.secondaryGrey.withOpacity(
                                    0.25,
                                  ),
                                ),
                              ),
                              focusedBorder: const OutlineInputBorder(
                                borderRadius: BorderRadius.all(
                                  Radius.circular(12),
                                ),
                                borderSide: BorderSide(
                                  color: AppTheme.accentMustard,
                                  width: 1.5,
                                ),
                              ),
                            ),
                          ),
                        ),
                        SizedBox(width: 12.w),
                        Expanded(
                          child: TextField(
                            controller: _roomCountController,
                            keyboardType: TextInputType.number,
                            style: TextStyle(color: AppTheme.textCream),
                            onChanged: (_) => _recalcEstimate(
                              serviceTypesAsync.asData?.value ?? [],
                            ),
                            decoration: InputDecoration(
                              labelText: "Oda Sayısı",
                              hintText: "Örn: 3",
                              labelStyle: TextStyle(
                                color: AppTheme.textCream.withOpacity(0.7),
                              ),
                              filled: true,
                              fillColor: AppTheme.surfaceOlive,
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                                borderSide: BorderSide(
                                  color: AppTheme.secondaryGrey.withOpacity(
                                    0.25,
                                  ),
                                ),
                              ),
                              focusedBorder: const OutlineInputBorder(
                                borderRadius: BorderRadius.all(
                                  Radius.circular(12),
                                ),
                                borderSide: BorderSide(
                                  color: AppTheme.accentMustard,
                                  width: 1.5,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),

                    SizedBox(height: 16.h),

                    // Malzeme kalitesi
                    TextField(
                      controller: _materialQualityController,
                      style: TextStyle(color: colorScheme.onSurface),
                      decoration: InputDecoration(
                        labelText: "Malzeme kalitesi / marka tercihi",
                        hintText: "Örn: Orta kalite, X marka",
                        labelStyle: TextStyle(
                          color: colorScheme.onSurface.withOpacity(0.7),
                        ),
                        filled: true,
                        fillColor: colorScheme.surface,
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(
                            color: colorScheme.onSurface.withOpacity(0.25),
                          ),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(
                            color: colorScheme.primary,
                            width: 1.5,
                          ),
                        ),
                      ),
                    ),

                    SizedBox(height: 16.h),

                    // Ekipman ve lojistik
                    Row(
                      children: [
                        Expanded(
                          child: SwitchListTile(
                            title: const Text("Ekipman bende"),
                            value: _equipmentProvided,
                            onChanged: (v) =>
                                setState(() => _equipmentProvided = v),
                            activeColor: AppTheme.accentMustard,
                          ),
                        ),
                        Expanded(
                          child: SwitchListTile(
                            title: const Text("Lojistik sağlarım"),
                            value: _logisticsProvided,
                            onChanged: (v) =>
                                setState(() => _logisticsProvided = v),
                            activeColor: AppTheme.accentMustard,
                          ),
                        ),
                      ],
                    ),

                    SwitchListTile(
                      title: const Text("Fiziki keşif yapılsın"),
                      subtitle: const Text("Usta yerinde inceleme yapsın"),
                      value: _physicalDiscovery,
                      onChanged: (v) => setState(() => _physicalDiscovery = v),
                      activeColor: AppTheme.accentMustard,
                    ),
                    Padding(
                      padding: const EdgeInsets.only(left: 12, bottom: 8),
                      child: Row(
                        children: [
                          Icon(
                            Icons.payments_outlined,
                            size: 18,
                            color: AppTheme.accentMustard,
                          ),
                          SizedBox(width: 6.w),
                          Text(
                            "Ücretli keşif ücreti: ₺${_discoveryFee.toStringAsFixed(0)}",
                            style: TextStyle(
                              color: AppTheme.textCream.withOpacity(0.85),
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          SizedBox(width: 8.w),
                          TextButton(
                            onPressed: () {
                              showThemedDialog(
                                context: context,
                                title: const Text("Ücretli Fiziki Keşif"),
                                content: Text(
                                  "Yerinde keşif ücreti ₺${_discoveryFee.toStringAsFixed(0)} olup, keşif sonrası tekliflendirme netleşir. Foto/video yükleyerek ücretsiz ön değerlendirme de yapabilirsiniz.",
                                  style: TextStyle(
                                    color: AppTheme.textCream.withOpacity(0.9),
                                    height: 1.5,
                                  ),
                                ),
                                actions: [
                                  TextButton(
                                    onPressed: () => Navigator.pop(context),
                                    child: const Text(
                                      "Tamam",
                                      style: TextStyle(
                                        color: AppTheme.textCream,
                                      ),
                                    ),
                                  ),
                                ],
                              );
                            },
                            child: const Text("Detay"),
                          ),
                        ],
                      ),
                    ),

                    SizedBox(height: 12.h),
                    SwitchListTile(
                      title: const Text("Bu iş proje/ekip işi"),
                      subtitle: const Text(
                        "Birden fazla usta/ekip gerektirebilir",
                      ),
                      value: _isProject,
                      onChanged: (v) => setState(() => _isProject = v),
                      activeColor: AppTheme.accentMustard,
                    ),
                    if (_isProject) ...[
                      SizedBox(height: 8.h),
                      TextField(
                        controller: _crewController,
                        keyboardType: TextInputType.number,
                        style: TextStyle(color: colorScheme.onSurface),
                        decoration: InputDecoration(
                          labelText: "Gerekli ekip sayısı",
                          hintText: "Örn: 3",
                          labelStyle: TextStyle(
                            color: colorScheme.onSurface.withOpacity(0.7),
                          ),
                          filled: true,
                          fillColor: colorScheme.surface,
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide(
                              color: colorScheme.onSurface.withOpacity(0.25),
                            ),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide(
                              color: colorScheme.primary,
                              width: 1.5,
                            ),
                          ),
                        ),
                      ),
                    ],

                    // --- 1. Soru Alanı (Armut Tarzı) ---
                    Text(
                      "Evin büyüklüğü nedir?",
                      style: textTheme.titleMedium?.copyWith(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Wrap(
                      spacing: 10,
                      runSpacing: 10,
                      children: List.generate(_roomOptions.length, (index) {
                        final isSelected = _selectedRoomOption == index;
                        return ChoiceChip(
                          label: Text(_roomOptions[index]),
                          selected: isSelected,
                          selectedColor: AppTheme.accentMustard,
                          labelStyle: TextStyle(
                            color: isSelected
                                ? AppTheme.backgroundOlive
                                : AppTheme.textCream,
                            fontWeight: FontWeight.w600,
                          ),
                          backgroundColor: AppTheme.surfaceOlive,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                            side: BorderSide(
                              color: isSelected
                                  ? Colors.transparent
                                  : AppTheme.secondaryGrey.withOpacity(0.2),
                            ),
                          ),
                          onSelected: (bool selected) {
                            setState(() {
                              _selectedRoomOption = index;
                            });
                            _recalcEstimate(services);
                          },
                        );
                      }),
                    ),

                    SizedBox(height: 32.h),

                    // --- 2. Tarih Seçimi ---
                    Text(
                      "Ne zaman gelelim?",
                      style: textTheme.titleMedium?.copyWith(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    SizedBox(
                      height: 70,
                      child: ListView.builder(
                        scrollDirection: Axis.horizontal,
                        itemCount: _dates.length,
                        itemBuilder: (context, index) {
                          final isSelected = _selectedDateIndex == index;
                          return GestureDetector(
                            onTap: () =>
                                setState(() => _selectedDateIndex = index),
                            child: Container(
                              width: 60,
                              margin: const EdgeInsets.only(right: 12),
                              decoration: BoxDecoration(
                                color: isSelected
                                    ? AppTheme.accentMustard
                                    : AppTheme.surfaceOlive,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color: isSelected
                                      ? Colors.transparent
                                      : AppTheme.secondaryGrey.withOpacity(0.2),
                                ),
                              ),
                              child: Center(
                                child: Text(
                                  _dates[index],
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: isSelected
                                        ? AppTheme.backgroundOlive
                                        : AppTheme.textCream,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ),

                    SizedBox(height: 24.h),

                    // --- 3. Saat Seçimi ---
                    Text(
                      "Saat seçimi",
                      style: textTheme.titleMedium?.copyWith(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Wrap(
                      spacing: 12,
                      runSpacing: 12,
                      children: List.generate(_timeSlots.length, (index) {
                        final isSelected = _selectedTimeSlot == index;
                        return GestureDetector(
                          onTap: () =>
                              setState(() => _selectedTimeSlot = index),
                          child: Container(
                            padding: EdgeInsets.symmetric(
                              horizontal: 16,
                              vertical: 10,
                            ),
                            decoration: BoxDecoration(
                              color: isSelected
                                  ? AppTheme.accentMustard
                                  : AppTheme.surfaceOlive,
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(
                                color: isSelected
                                    ? Colors.transparent
                                    : AppTheme.secondaryGrey.withOpacity(0.2),
                              ),
                            ),
                            child: Text(
                              _timeSlots[index],
                              style: TextStyle(
                                color: isSelected
                                    ? AppTheme.backgroundOlive
                                    : AppTheme.textCream,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        );
                      }),
                    ),

                    SizedBox(height: 32.h),

                    // --- 4. İş Türü ---
                    Text(
                      "İş Türü",
                      style: textTheme.titleMedium?.copyWith(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Wrap(
                      spacing: 10,
                      runSpacing: 10,
                      children: JobType.values.map((type) {
                        final isSelected = _selectedJobType == type;
                        return ChoiceChip(
                          label: Text(type.toString().split('.').last),
                          selected: isSelected,
                          selectedColor: AppTheme.accentMustard,
                          labelStyle: TextStyle(
                            color: isSelected
                                ? AppTheme.backgroundOlive
                                : AppTheme.textCream,
                            fontWeight: FontWeight.w600,
                          ),
                          backgroundColor: AppTheme.surfaceOlive,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                            side: BorderSide(
                              color: isSelected
                                  ? Colors.transparent
                                  : AppTheme.secondaryGrey.withOpacity(0.2),
                            ),
                          ),
                          onSelected: (_) {
                            setState(() => _selectedJobType = type);
                            _recalcEstimate(services);
                          },
                        );
                      }).toList(),
                    ),

                    SizedBox(height: 24.h),

                    // --- 5. Aciliyet ---
                    Text(
                      "Aciliyet",
                      style: textTheme.titleMedium?.copyWith(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Wrap(
                      spacing: 10,
                      runSpacing: 10,
                      children: JobUrgency.values.map((urgency) {
                        final isSelected = _selectedUrgency == urgency;
                        return ChoiceChip(
                          label: Text(urgency.toString().split('.').last),
                          selected: isSelected,
                          selectedColor: AppTheme.accentMustard,
                          labelStyle: TextStyle(
                            color: isSelected
                                ? AppTheme.backgroundOlive
                                : AppTheme.textCream,
                            fontWeight: FontWeight.w600,
                          ),
                          backgroundColor: AppTheme.surfaceOlive,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                            side: BorderSide(
                              color: isSelected
                                  ? Colors.transparent
                                  : AppTheme.secondaryGrey.withOpacity(0.2),
                            ),
                          ),
                          onSelected: (_) {
                            setState(() => _selectedUrgency = urgency);
                            _recalcEstimate(services);
                          },
                        );
                      }).toList(),
                    ),

                    SizedBox(height: 24.h),

                    // --- 6. Malzeme Durumu ---
                    Text(
                      "Malzeme Durumu",
                      style: textTheme.titleMedium?.copyWith(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Wrap(
                      spacing: 10,
                      runSpacing: 10,
                      children: MaterialStatus.values.map((mat) {
                        final isSelected = _selectedMaterial == mat;
                        return ChoiceChip(
                          label: Text(mat.toString().split('.').last),
                          selected: isSelected,
                          selectedColor: AppTheme.accentMustard,
                          labelStyle: TextStyle(
                            color: isSelected
                                ? AppTheme.backgroundOlive
                                : AppTheme.textCream,
                            fontWeight: FontWeight.w600,
                          ),
                          backgroundColor: AppTheme.surfaceOlive,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                            side: BorderSide(
                              color: isSelected
                                  ? Colors.transparent
                                  : AppTheme.secondaryGrey.withOpacity(0.2),
                            ),
                          ),
                          onSelected: (_) {
                            setState(() => _selectedMaterial = mat);
                            _recalcEstimate(services);
                          },
                        );
                      }).toList(),
                    ),

                    SizedBox(height: 24.h),

                    // --- 7. Ekipman İhtiyacı ---
                    Text(
                      "Ekipman ihtiyacı",
                      style: textTheme.titleMedium?.copyWith(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Wrap(
                      spacing: 10,
                      runSpacing: 10,
                      children: EquipmentNeed.values.map((eq) {
                        final isSelected = _selectedEquipment == eq;
                        return ChoiceChip(
                          label: Text(eq.toString().split('.').last),
                          selected: isSelected,
                          selectedColor: AppTheme.accentMustard,
                          labelStyle: TextStyle(
                            color: isSelected
                                ? AppTheme.backgroundOlive
                                : AppTheme.textCream,
                            fontWeight: FontWeight.w600,
                          ),
                          backgroundColor: AppTheme.surfaceOlive,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                            side: BorderSide(
                              color: isSelected
                                  ? Colors.transparent
                                  : AppTheme.secondaryGrey.withOpacity(0.2),
                            ),
                          ),
                          onSelected: (_) {
                            setState(() => _selectedEquipment = eq);
                            _recalcEstimate(services);
                          },
                        );
                      }).toList(),
                    ),

                    SizedBox(height: 24.h),

                    // --- 8. Risk Etiketleri ---
                    Text(
                      "Risk etiketleri",
                      style: textTheme.titleMedium?.copyWith(
                        color: colorScheme.primary,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Column(
                      children: _riskOptions.map((risk) {
                        final isChecked = _selectedRiskTags.contains(risk);
                        return CheckboxListTile(
                          value: isChecked,
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          activeColor: colorScheme.primary,
                          title: Text(risk),
                          onChanged: (val) {
                            setState(() {
                              if (val == true) {
                                _selectedRiskTags.add(risk);
                              } else {
                                _selectedRiskTags.remove(risk);
                              }
                            });
                          },
                        );
                      }).toList(),
                    ),

                    SizedBox(height: 24.h),

                    // --- KEŞİF MOTORU (Otomatik Belirlenen Keşif Türü) ---
                    _buildDiscoveryTypeCard(colorScheme, textTheme),

                    SizedBox(height: 24.h),

                    // --- FOTOĞRAF YÜKLEME ---
                    Text(
                      "Fotoğraf Yükle",
                      style: textTheme.titleMedium?.copyWith(
                        color: colorScheme.primary,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    InkWell(
                      onTap: _pickImage,
                      child: Container(
                        height: 120,
                        decoration: BoxDecoration(
                          color: Colors.grey.shade100,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: Colors.grey.shade300,
                            style: BorderStyle.solid,
                          ),
                        ),
                        child: _selectedImages.isEmpty
                            ? Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    Icons.camera_alt,
                                    color: Colors.grey[400],
                                    size: 32,
                                  ),
                                  SizedBox(height: 8.h),
                                  Text(
                                    "Fotoğraf eklemek için dokunun",
                                    style: TextStyle(
                                      color: Colors.grey[600],
                                      fontSize: 12,
                                    ),
                                  ),
                                ],
                              )
                            : GridView.builder(
                                padding: EdgeInsets.all(8.w),
                                gridDelegate:
                                    const SliverGridDelegateWithFixedCrossAxisCount(
                                      crossAxisCount: 3,
                                      crossAxisSpacing: 8,
                                      mainAxisSpacing: 8,
                                    ),
                                itemCount: _selectedImages.length,
                                itemBuilder: (context, index) {
                                  return Stack(
                                    fit: StackFit.expand,
                                    children: [
                                      ClipRRect(
                                        borderRadius: BorderRadius.circular(8),
                                        child: Image.file(
                                          _selectedImages[index],
                                          fit: BoxFit.cover,
                                        ),
                                      ),
                                      Positioned(
                                        top: 4,
                                        right: 4,
                                        child: InkWell(
                                          onTap: () {
                                            setState(() {
                                              _selectedImages.removeAt(index);
                                            });
                                          },
                                          child: Container(
                                            padding: EdgeInsets.all(4.w),
                                            decoration: BoxDecoration(
                                              color: Colors.red,
                                              shape: BoxShape.circle,
                                            ),
                                            child: const Icon(
                                              Icons.close,
                                              color: Colors.white,
                                              size: 16,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ],
                                  );
                                },
                              ),
                      ),
                    ),
                    SizedBox(height: 24.h),

                    // --- 4. Açıklama Alanı ---
                    Text(
                      "Açıklama",
                      style: textTheme.titleMedium?.copyWith(
                        color: colorScheme.primary,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    TextField(
                      controller: _descriptionController,
                      maxLines: 4,
                      decoration: InputDecoration(
                        hintText: "İhtiyacınızı detaylıca açıklayın...",
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        filled: true,
                        fillColor: Colors.white,
                        suffixIcon: IconButton(
                          icon: const Icon(Icons.keyboard_hide),
                          onPressed: () => FocusScope.of(context).unfocus(),
                          tooltip: 'Bitti',
                        ),
                      ),
                    ),

                    SizedBox(height: 24.h),

                    // --- 5. Bütçe Alanı ---
                    Text(
                      "Bütçe (TL)",
                      style: textTheme.titleMedium?.copyWith(
                        color: colorScheme.primary,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Row(
                      children: [
                        Expanded(
                          child: _buildEstimatedPriceCard(
                            colorScheme,
                            textTheme,
                          ),
                        ),
                      ],
                    ),

                    SizedBox(height: 32.h),

                    // --- 6. Adres Kartı ---
                    Text(
                      "Adres",
                      style: textTheme.titleMedium?.copyWith(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    Container(
                      padding: EdgeInsets.all(16.w),
                      decoration: BoxDecoration(
                        color: AppTheme.surfaceOlive,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: AppTheme.secondaryGrey.withOpacity(0.25),
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.location_on_outlined,
                            color: AppTheme.accentMustard,
                            size: 28,
                          ),
                          SizedBox(width: 12.w),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  "Evim (Varsayılan)",
                                  style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    color: AppTheme.textCream,
                                  ),
                                ),
                                Text(
                                  "Atatürk Mah. Çiçek Sok. No:5...",
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    color: AppTheme.textCream.withOpacity(0.7),
                                    fontSize: 13,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          TextButton(
                            onPressed: () {},
                            child: const Text(
                              "Değiştir",
                              style: TextStyle(color: AppTheme.accentMustard),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // --- 5. Alt Bar (Fiyat ve Onay) ---
            CustomerFlowBottomBar(
              backgroundColor: colorScheme.surface,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          "Tahmini Tutar",
                          style: TextStyle(
                            color: colorScheme.onSurface.withValues(alpha: 0.7),
                            fontSize: CustomerFlowLayout.subtitleFontSize(
                              context,
                            ),
                          ),
                        ),
                        Text(
                          _estimatedPrice != null
                              ? "₺${_estimatedPrice!.toStringAsFixed(0)}"
                              : "Hesaplanıyor...",
                          style: textTheme.titleMedium?.copyWith(
                            color: colorScheme.onSurface,
                            fontWeight: FontWeight.bold,
                            fontSize: CustomerFlowLayout.isWide(context)
                                ? 18
                                : null,
                          ),
                        ),
                      ],
                    ),
                  ),
                  SizedBox(
                    width: CustomerFlowLayout.isWide(context) ? 16 : 12.w,
                  ),
                  ElevatedButton(
                    onPressed: _isLoading ? null : _handleCreateJob,
                    style: ElevatedButton.styleFrom(
                      padding: EdgeInsets.symmetric(
                        horizontal: CustomerFlowLayout.isWide(context)
                            ? 24
                            : 24,
                        vertical: CustomerFlowLayout.buttonVerticalPadding(
                          context,
                        ),
                      ),
                      minimumSize: Size(
                        CustomerFlowLayout.isWide(context) ? 140 : 120,
                        44,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: CustomerFlowLayout.buttonRadius(context),
                      ),
                    ),
                    child: _isLoading
                        ? const SizedBox(
                            height: 18,
                            width: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : Text(
                            "Talep Oluştur",
                            style: TextStyle(
                              fontSize: CustomerFlowLayout.buttonFontSize(
                                context,
                              ),
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _handleCreateJob() async {
    if (_selectedCategory == null ||
        _selectedJobLayer == null ||
        _selectedDetail == null) {
      showThemedSnackBar(
        context,
        'Kategori, iş türü ve detay seçimleri zorunludur.',
        type: FeedbackType.error,
      );
      return;
    }
    // Validasyon
    if (_descriptionController.text.trim().isEmpty) {
      showThemedSnackBar(
        context,
        'Lütfen açıklama girin',
        type: FeedbackType.error,
      );
      return;
    }

    if (_selectedTimeSlot < 0) {
      showThemedSnackBar(
        context,
        'Lütfen saat seçin',
        type: FeedbackType.error,
      );
      return;
    }

    // Keşif tipi: Ücretsiz ön inceleme ise foto/video zorunlu
    final discoveryType = _discoveryService.recommend(
      JobCard(
        id: '',
        customerId: '',
        title: '',
        description: '',
        category: _selectedCategory ?? widget.serviceName,
        jobType: _selectedJobType,
        riskTags: _selectedRiskTags.toList(),
        location: '',
        createdAt: DateTime.now(),
      ),
    );
    if (discoveryType == DiscoveryType.ucretsizOnInceleme &&
        _selectedImages.isEmpty) {
      showThemedSnackBar(
        context,
        'Ücretsiz keşif için fotoğraf/video yüklemek zorunlu.',
        type: FeedbackType.error,
      );
      return;
    }

    final currentUserAsync = ref.read(currentUserModelProvider);
    final userModel = currentUserAsync.value;

    if (userModel == null) {
      showThemedSnackBar(
        context,
        'Bu işlem için müşteri hesabı gerekir.',
        type: FeedbackType.error,
      );
      return;
    }

    final refreshedUser =
        ref.read(currentUserModelProvider).valueOrNull ?? userModel;
    final fullAddress = _addressController.text.trim();
    final selectedCategory = _selectedCategory ?? widget.serviceName;

    final payloadError = TrustValidation.validateJobCreatePayload(
      customerId: refreshedUser.uid,
      category: selectedCategory,
      city: _selectedCity,
      district: _selectedDistrict,
      fullAddress: fullAddress,
      description: _descriptionController.text.trim(),
    );
    if (payloadError != null) {
      showThemedSnackBar(context, payloadError, type: FeedbackType.error);
      return;
    }

    final phoneOk = await requireVerifiedPhoneBefore(
      context: context,
      ref: ref,
      user: userModel,
    );
    if (!phoneOk || !context.mounted) return;

    final trustError = TrustValidation.validateCustomerCanCreateJob(
      email: refreshedUser.email,
      phoneNumber: refreshedUser.phoneNumber,
      phoneVerified: refreshedUser.isPhoneVerified,
      city: _selectedCity,
      district: _selectedDistrict,
      fullAddress: fullAddress,
      category: selectedCategory,
      description: _descriptionController.text.trim(),
    );
    if (trustError != null) {
      showThemedSnackBar(context, trustError, type: FeedbackType.error);
      return;
    }

    setState(() => _isLoading = true);

    try {
      final firestoreService = ref.read(firestoreServiceProvider);

      // Resimleri yükle
      List<String>? imageUrls;
      if (_selectedImages.isNotEmpty) {
        // Geçici bir ID oluştur (resim yolları için)
        final tempJobId = const Uuid().v4();

        // Yükleme diyaloğu göster
        if (mounted) {
          showDialog(
            context: context,
            barrierDismissible: false,
            builder: (context) => StatefulBuilder(
              builder: (context, setDialogState) {
                return AlertDialog(
                  backgroundColor: AppTheme.backgroundOlive,
                  title: const Text(
                    "Resimler Yükleniyor",
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                  content: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const LinearProgressIndicator(
                        color: AppTheme.accentMustard,
                      ),
                      SizedBox(height: 16.h),
                      const Text(
                        "Lütfen bekleyin...",
                        style: TextStyle(color: AppTheme.textCream),
                      ),
                    ],
                  ),
                );
              },
            ),
          );
        }

        try {
          imageUrls = await firestoreService.uploadJobImages(
            files: _selectedImages,
            jobId: tempJobId,
          );
        } finally {
          if (mounted) Navigator.pop(context); // Diyaloğu kapat
        }
      }

      final selectedCategory = _selectedCategory ?? widget.serviceName;
      final selectedJobLayer = _selectedJobLayer;
      final selectedDetail = _selectedDetail;

      final extraNotes = StringBuffer();
      // ... (rest of the notes logic)
      if (_sqmController.text.isNotEmpty) {
        extraNotes.writeln("Metrekare: ${_sqmController.text}");
      }
      if (_roomCountController.text.isNotEmpty) {
        extraNotes.writeln("Oda sayısı: ${_roomCountController.text}");
      }
      if (_materialQualityController.text.isNotEmpty) {
        extraNotes.writeln(
          "Malzeme kalitesi/marka: ${_materialQualityController.text}",
        );
      }
      extraNotes.writeln(
        "Ekipman: ${_equipmentProvided ? "Müşteride mevcut" : "Usta getirsin"}",
      );
      extraNotes.writeln(
        "Lojistik: ${_logisticsProvided ? "Müşteri sağlar" : "Usta sağlasın"}",
      );
      extraNotes.writeln(
        "Fiziki keşif: ${_physicalDiscovery ? "Talep ediliyor" : "Opsiyonel"}",
      );

      final fullDescription = [
        _descriptionController.text.trim(),
        extraNotes.toString().trim(),
      ].where((e) => e.isNotEmpty).join("\n\n");

      final newJob = JobCard(
        id: const Uuid().v4(),
        customerId: userModel.uid,
        customerName: refreshedUser.abbreviatedPublicName,
        title:
            "$selectedCategory - ${selectedDetail ?? selectedJobLayer ?? ''}",
        description: fullDescription,
        category: selectedCategory,
        subCategory: selectedDetail ?? selectedJobLayer,
        location: fullAddress,
        fullAddress: fullAddress,
        customerPhone: TrustValidation.normalizeTurkishPhone(
          refreshedUser.phoneNumber,
        ),
        city: _selectedCity,
        district: _selectedDistrict,
        neighborhood: null,
        budgetMin: _budgetMinController.text.isNotEmpty
            ? double.tryParse(_budgetMinController.text)
            : null,
        budgetMax: _budgetMaxController.text.isNotEmpty
            ? double.tryParse(_budgetMaxController.text)
            : null,
        scheduledDate: _selectedDateTime,
        createdAt: DateTime.now(),
        status: JobStatus.pending,
        priority:
            _selectedUrgency == JobUrgency.hemen ||
                _selectedUrgency == JobUrgency.bugun
            ? JobPriority.urgent
            : JobPriority.normal,
        jobType: _isProject ? JobType.proje : _selectedJobType,
        urgency: _selectedUrgency,
        materialStatus: _selectedMaterial,
        equipmentNeed: _selectedEquipment,
        paymentStatus: PaymentStatus.odemeAlinmadi,
        paymentStage: PaymentStage.cleanzaEscrow,
        riskTags: _selectedRiskTags.toList(),
        isProject: _isProject,
        requiredCrew: _isProject && _crewController.text.isNotEmpty
            ? int.tryParse(_crewController.text)
            : null,
        agreedPrice: _estimatedPrice,
        imageUrls: imageUrls,
      );

      await firestoreService.createJob(newJob);

      if (mounted) {
        showThemedSnackBar(
          context,
          'İş talebi oluşturuldu.',
          type: FeedbackType.success,
        );
        // Ana sayfaya dön (stack temizlenir)
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (_) => const HomeScreen()),
          (route) => false,
        );
      }
    } catch (e, stack) {
      if (mounted) {
        GlobalErrorHandler.handleError(e, stack, context: context);
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  // Fotoğraf seçme: kullanıcıya kamera/galeri seçtir, hataları göster
  Future<void> _pickImage() async {
    try {
      final source = await showThemedBottomSheet<ImageSource>(
        context: context,
        builder: (context) => SafeArea(
          child: Wrap(
            children: [
              ListTile(
                leading: const Icon(
                  Icons.camera_alt,
                  color: AppTheme.accentMustard,
                ),
                title: const Text(
                  'Kamera',
                  style: TextStyle(color: AppTheme.textCream),
                ),
                onTap: () => Navigator.pop(context, ImageSource.camera),
              ),
              ListTile(
                leading: const Icon(
                  Icons.photo_library,
                  color: AppTheme.accentMustard,
                ),
                title: const Text(
                  'Galeriden Seç',
                  style: TextStyle(color: AppTheme.textCream),
                ),
                onTap: () => Navigator.pop(context, ImageSource.gallery),
              ),
            ],
          ),
        ),
      );

      if (source == null) return; // Kullanıcı iptal etti

      final XFile? image = await _imagePicker.pickImage(
        source: source,
        imageQuality: 85,
      );

      if (image != null && image.path.isNotEmpty) {
        setState(() {
          _selectedImages.add(File(image.path));
        });
      } else {
        if (mounted) {
          showThemedSnackBar(
            context,
            'Fotoğraf alınamadı.',
            type: FeedbackType.error,
          );
        }
      }
    } on PlatformException catch (_) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Kamera/galeri izni gerekli. Lütfen izin verin.',
          type: FeedbackType.error,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          SafeUserError.messageFor(
            e,
            fallback:
                'Kamera/galeri açılamadı. Lütfen erişim izinlerini kontrol edip tekrar deneyin.',
          ),
          type: FeedbackType.error,
        );
      }
    }
  }

  // Keşif türü kartı (otomatik belirlenen)
  Widget _buildDiscoveryTypeCard(ColorScheme colorScheme, TextTheme textTheme) {
    // Geçici JobCard oluştur (keşif türünü belirlemek için)
    final tempJob = JobCard(
      id: '',
      customerId: '',
      title: '',
      description: '',
      category: widget.serviceName,
      jobType: _selectedJobType,
      riskTags: _selectedRiskTags.toList(),
      location: '',
      createdAt: DateTime.now(),
    );

    final discoveryType = _discoveryService.recommend(tempJob);
    final isPaid = discoveryType == DiscoveryType.yerindeKesif;

    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isPaid
              ? AppTheme.accentMustard.withOpacity(0.6)
              : AppTheme.textCream.withOpacity(0.35),
          width: 1.2,
        ),
      ),
      child: Row(
        children: [
          Container(
            padding: EdgeInsets.all(10.w),
            decoration: BoxDecoration(
              color: isPaid ? Colors.orange.shade100 : Colors.green.shade100,
              shape: BoxShape.circle,
            ),
            child: Icon(
              isPaid ? Icons.search_rounded : Icons.camera_alt_rounded,
              color: isPaid ? Colors.orange.shade700 : Colors.green.shade700,
              size: 24,
            ),
          ),
          SizedBox(width: 16.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  "🎯 Keşif Türü",
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: isPaid
                        ? Colors.orange.shade900
                        : Colors.green.shade900,
                  ),
                ),
                SizedBox(height: 4.h),
                Text(
                  _discoveryService.label(discoveryType),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: isPaid
                        ? Colors.orange.shade800
                        : Colors.green.shade800,
                  ),
                ),
                if (isPaid) ...[
                  SizedBox(height: 4.h),
                  Text(
                    "💵 Keşif ücreti: 200-500 TL (usta teklifinde belirtilir)",
                    style: TextStyle(
                      fontSize: 11,
                      color: Colors.orange.shade700,
                    ),
                  ),
                ] else ...[
                  SizedBox(height: 4.h),
                  Text(
                    "📸 Foto/video yükleyerek usta değerlendirme yapabilir",
                    style: TextStyle(
                      fontSize: 11,
                      color: Colors.green.shade700,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  // --- Fiyat Tahmin Kartı ---
  Widget _buildEstimatedPriceCard(
    ColorScheme colorScheme,
    TextTheme textTheme,
  ) {
    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: colorScheme.primary.withOpacity(0.15)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            "Tahmini Tutar",
            style: textTheme.titleMedium?.copyWith(
              color: colorScheme.onSurface,
              fontWeight: FontWeight.bold,
            ),
          ),
          SizedBox(height: 6.h),
          Text(
            _estimatedPrice != null
                ? "₺${_estimatedPrice!.toStringAsFixed(0)}"
                : "Hesaplanıyor...",
            style: textTheme.headlineSmall?.copyWith(
              color: colorScheme.primary,
              fontWeight: FontWeight.bold,
            ),
          ),
          SizedBox(height: 4.h),
          Text(
            "Alan ve oda sayısına göre dinamik hesaplanır.",
            style: TextStyle(
              color: colorScheme.onSurface.withOpacity(0.7),
              fontSize: 12,
            ),
          ),
        ],
      ),
    );
  }

  void _recalcEstimate(List<Map<String, dynamic>> services) {
    final category = _selectedCategory ?? widget.serviceName;
    final sqm = double.tryParse(_sqmController.text.trim());
    final rooms = int.tryParse(_roomCountController.text.trim());

    final service = services.firstWhere(
      (s) => (s['name'] as String?) == category,
      orElse: () => <String, dynamic>{},
    );

    // Varsayılan değerler
    final double unitPrice = (service['unitPrice'] as num?)?.toDouble() ?? 12.0;
    final double extraPerRoom =
        (service['extraPerRoom'] as num?)?.toDouble() ?? 150.0;

    final double area = sqm ?? 0;
    final int roomCount =
        rooms ?? _selectedRoomOption + 1; // fallback: seçili chip

    if (area <= 0 && roomCount <= 0) {
      setState(() => _estimatedPrice = null);
      return;
    }

    final estimate = (area * unitPrice) + (roomCount * extraPerRoom);
    setState(() => _estimatedPrice = estimate);
  }
}
