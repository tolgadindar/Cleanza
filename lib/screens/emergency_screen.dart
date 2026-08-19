import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'dart:async';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:geolocator/geolocator.dart';
import '../widgets/location/safe_location_map_preview.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/job_create/models/job_media_models.dart';
import '../features/job_create/widgets/intake_media_step.dart';
import '../core/layout/customer_flow_layout.dart';
import '../core/marketplace/emergency_job_categories.dart';
import '../core/marketplace/emergency_job_ux.dart';
import '../core/marketplace/emergency_request_builder.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../widgets/marketplace/job_form_section.dart';
import '../widgets/marketplace/structured_address_fields.dart';
import 'emergency_job_waiting_screen.dart';

class EmergencyScreen extends ConsumerStatefulWidget {
  const EmergencyScreen({super.key});

  @override
  ConsumerState<EmergencyScreen> createState() => _EmergencyScreenState();
}

class _EmergencyScreenState extends ConsumerState<EmergencyScreen>
    with TickerProviderStateMixin {
  int _currentPhase = 0;

  final _formKey = GlobalKey<FormState>();
  final _descriptionController = TextEditingController();
  final _notesController = TextEditingController();
  String? _selectedCategory;
  List<PendingJobMedia> _pendingMedia = [];
  StructuredAddressSelection _addressSelection =
      const StructuredAddressSelection();

  Position? _currentPosition;
  bool _isLoadingLocation = true;
  String? _locationError;

  int _searchStep = 0;
  late AnimationController _pulseController;
  Timer? _transitionTimer;
  String? _jobId;
  bool _isSubmitting = false;
  String? _lastLocationText;

  @override
  void initState() {
    super.initState();
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 2),
    )..repeat(reverse: true);
    _getCurrentLocation();
  }

  @override
  void dispose() {
    _pulseController.dispose();
    _transitionTimer?.cancel();
    _descriptionController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  Future<void> _getCurrentLocation() async {
    setState(() => _isLoadingLocation = true);
    try {
      final position = await _getPositionWithPermission();
      if (mounted) {
        setState(() {
          _currentPosition = position;
          _isLoadingLocation = false;
          _locationError = position == null
              ? (_locationError ?? 'Konum alınamadı')
              : null;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _isLoadingLocation = false;
          _locationError = 'Konum alınamadı';
        });
      }
    }
  }

  Future<Position?> _getPositionWithPermission() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      _locationError = 'Konum servisleri kapalı';
      await Geolocator.openLocationSettings();
      return null;
    }

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.deniedForever ||
        permission == LocationPermission.denied) {
      _locationError = permission == LocationPermission.deniedForever
          ? 'Konum izni kalıcı olarak reddedildi'
          : 'Konum izni reddedildi';
      await Geolocator.openAppSettings();
      return null;
    }

    try {
      return await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
        timeLimit: const Duration(seconds: 10),
      );
    } catch (e) {
      final lastKnown = await Geolocator.getLastKnownPosition();
      if (lastKnown != null) return lastKnown;
      _locationError = 'Konum alınamadı';
      return null;
    }
  }

  void _startSearch() async {
    if (_isSubmitting || _jobId != null) return;
    if (!_formKey.currentState!.validate()) return;
    if (_selectedCategory == null) {
      showThemedSnackBar(
        context,
        'Lütfen kategori seçin',
        type: FeedbackType.error,
      );
      return;
    }
    final addressError = _addressSelection.validate(requireFullAddress: true);
    if (addressError != null) {
      showThemedSnackBar(context, addressError, type: FeedbackType.error);
      return;
    }

    setState(() {
      _currentPhase = 1;
      _isSubmitting = true;
      _searchStep = 0;
    });

    try {
      _updateStep(0);
      final currentUser = FirebaseAuth.instance.currentUser;
      if (currentUser == null) {
        _resetSearchState();
        _showError('Giriş yapmalısınız');
        return;
      }

      final userModel = await ref.read(currentUserModelProvider.future);
      if (userModel == null) {
        _resetSearchState();
        _showError('Kullanıcı bilgisi alınamadı');
        return;
      }

      _updateStep(1);
      final emergencyService = ref.read(emergencyRequestServiceProvider);
      final description = _descriptionController.text.trim();
      final notes = _notesController.text.trim();

      _lastLocationText = EmergencyRequestBuilder.resolveLocation(
        user: userModel,
        latitude: _currentPosition?.latitude,
        longitude: _currentPosition?.longitude,
        city: _addressSelection.city,
        district: _addressSelection.district,
        neighborhood: _addressSelection.neighborhood,
        fullAddress: _addressSelection.fullAddress,
      ).publicLocationText;

      _updateStep(2);
      final result = await emergencyService.submitEmergencyRequest(
        user: userModel,
        category: _selectedCategory!,
        description: description,
        city: _addressSelection.city,
        district: _addressSelection.district,
        neighborhood: _addressSelection.neighborhood,
        fullAddress: _addressSelection.fullAddress,
        extraNotes: notes.isEmpty ? null : notes,
        latitude: _currentPosition?.latitude,
        longitude: _currentPosition?.longitude,
        pendingMedia: _pendingMedia,
      );

      _jobId = result.jobId;
      _updateStep(EmergencyJobUx.searchStatusMessages.length - 1);

      if (!mounted) return;
      _transitionTimer?.cancel();
      _transitionTimer = Timer(EmergencyJobUx.searchAnimationDuration, () {
        if (!mounted || _jobId == null) return;
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(
            builder: (_) => EmergencyJobWaitingScreen(jobId: _jobId!),
          ),
        );
      });
    } on FirebaseException catch (e, stack) {
      EmergencyCreateLogger.failure(e, stack);
      _resetSearchState();
      _showError(EmergencyRequestBuilder.userMessageForError(e));
    } catch (e, stack) {
      EmergencyCreateLogger.failure(e, stack);
      _resetSearchState();
      _showError(EmergencyRequestBuilder.userMessageForError(e));
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  void _resetSearchState() {
    _transitionTimer?.cancel();
    setState(() {
      _currentPhase = 0;
      _searchStep = 0;
    });
  }

  void _handleClose() {
    _transitionTimer?.cancel();
    if (!mounted) return;
    Navigator.pop(context);
  }

  void _updateStep(int step) {
    if (mounted) setState(() => _searchStep = step);
  }

  void _showError(String message) {
    if (!mounted) return;
    showThemedDialog(
      context: context,
      title: const Text('Hata'),
      content: Text(message),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text(
            'Tamam',
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: _currentPhase == 0 ? 'Acil Usta Çağır' : 'Usta Aranıyor',
        showBack: false,
        actions: [
          IconButton(
            tooltip: 'Kapat',
            icon: const Icon(Icons.close_rounded),
            onPressed: _handleClose,
          ),
        ],
      ),
      body: _currentPhase == 0 ? _buildFormPhase() : _buildSearchPhase(),
    );
  }

  Widget _buildFormPhase() {
    return SafeArea(
      child: Column(
        children: [
          Expanded(
            child: Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 860),
                child: SingleChildScrollView(
                  padding: CustomerFlowLayout.contentPadding(context),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: AppTheme.surfaceOlive,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: AppTheme.accentMustard.withValues(
                                alpha: 0.35,
                              ),
                            ),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Icon(
                                Icons.flash_on_rounded,
                                color: AppTheme.accentMustard,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  EmergencyJobCategories.explanation,
                                  style: TextStyle(
                                    color: AppTheme.textCream.withValues(
                                      alpha: 0.88,
                                    ),
                                    height: 1.45,
                                    fontSize: 13,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 24),
                        JobFormSection(
                          title: 'Hizmet Kategorisi',
                          helperText:
                              'Acil müdahale için uygun kategoriler listelenir.',
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            decoration: BoxDecoration(
                              color: AppTheme.surfaceOlive,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: AppTheme.secondaryGrey.withValues(
                                  alpha: 0.35,
                                ),
                              ),
                            ),
                            child: DropdownButtonHideUnderline(
                              child: DropdownButton<String>(
                                value: _selectedCategory,
                                hint: Text(
                                  'Kategori seçin',
                                  style: TextStyle(
                                    color: AppTheme.textCream.withValues(
                                      alpha: 0.5,
                                    ),
                                  ),
                                ),
                                isExpanded: true,
                                dropdownColor: AppTheme.surfaceOlive,
                                icon: const Icon(
                                  Icons.keyboard_arrow_down,
                                  color: AppTheme.textCream,
                                ),
                                items: EmergencyJobCategories.allowed
                                    .map(
                                      (category) => DropdownMenuItem<String>(
                                        value: category,
                                        child: Text(
                                          category,
                                          style: const TextStyle(
                                            color: AppTheme.textCream,
                                          ),
                                        ),
                                      ),
                                    )
                                    .toList(),
                                onChanged: (value) =>
                                    setState(() => _selectedCategory = value),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 20),
                        JobFormSection(
                          title: 'Açıklama',
                          helperText:
                              'Sorunu kısaca anlatın; usta doğru teklif verebilsin.',
                          child: TextFormField(
                            controller: _descriptionController,
                            maxLines: 4,
                            style: const TextStyle(color: AppTheme.textCream),
                            decoration: InputDecoration(
                              hintText: 'Örn: Sigorta attı, priz yanıyor',
                              hintStyle: TextStyle(
                                color: AppTheme.textCream.withValues(
                                  alpha: 0.5,
                                ),
                              ),
                              filled: true,
                              fillColor: AppTheme.surfaceOlive,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                                borderSide: BorderSide.none,
                              ),
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                                borderSide: BorderSide(
                                  color: AppTheme.secondaryGrey.withValues(
                                    alpha: 0.35,
                                  ),
                                ),
                              ),
                              focusedBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                                borderSide: const BorderSide(
                                  color: AppTheme.accentMustard,
                                ),
                              ),
                            ),
                            validator: (value) {
                              if (value == null || value.trim().length < 8) {
                                return 'Lütfen sorunu kısaca açıklayın';
                              }
                              return null;
                            },
                          ),
                        ),
                        const SizedBox(height: 20),
                        JobFormSection(
                          title: 'Fotoğraf / Video',
                          helperText:
                              'Ustanın durumu görmesi için fotoğraf veya video ekleyebilirsiniz.',
                          child: IntakeMediaStep(
                            media: _pendingMedia,
                            onChanged: (items) =>
                                setState(() => _pendingMedia = items),
                          ),
                        ),
                        const SizedBox(height: 20),
                        StructuredAddressFields(
                          initialCity: ref
                              .read(currentUserModelProvider)
                              .value
                              ?.city,
                          initialDistrict: ref
                              .read(currentUserModelProvider)
                              .value
                              ?.district,
                          initialFullAddress: ref
                              .read(currentUserModelProvider)
                              .value
                              ?.address,
                          onChanged: (selection) =>
                              _addressSelection = selection,
                        ),
                        const SizedBox(height: 20),
                        JobFormSection(
                          title: 'Konum Doğrulama',
                          helperText:
                              'Tam adres ödeme sonrası paylaşılır. Harita yalnızca konum doğrulama içindir.',
                          child: _isLoadingLocation
                              ? const SafeLocationMapPlaceholder(
                                  height: 180,
                                  message: 'Konum alınıyor...',
                                )
                              : _currentPosition != null
                              ? SafeLocationMapPreview(
                                  latitude: _currentPosition!.latitude,
                                  longitude: _currentPosition!.longitude,
                                  height: 180,
                                  locationLabel: _lastLocationText,
                                  onRetry: _getCurrentLocation,
                                )
                              : SafeLocationMapPlaceholder(
                                  height: 180,
                                  message:
                                      _locationError ??
                                      EmergencyRequestBuilder
                                          .mapUnavailableUserMessage,
                                  onRetry: _getCurrentLocation,
                                  onOpenSettings: Geolocator.openAppSettings,
                                ),
                        ),
                        const SizedBox(height: 20),
                        JobFormSection(
                          title: 'Ek Notlar',
                          helperText:
                              'İsteğe bağlı: kapı kodu, erişim bilgisi vb.',
                          child: TextFormField(
                            controller: _notesController,
                            maxLines: 2,
                            style: const TextStyle(color: AppTheme.textCream),
                            decoration: InputDecoration(
                              hintText: 'Ek bilgi (isteğe bağlı)',
                              hintStyle: TextStyle(
                                color: AppTheme.textCream.withValues(
                                  alpha: 0.5,
                                ),
                              ),
                              filled: true,
                              fillColor: AppTheme.surfaceOlive,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                                borderSide: BorderSide.none,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),
                        Text(
                          'Acil işlerde fiyat ustalar tarafından teklif olarak belirlenir.',
                          style: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.65),
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
          Container(
            color: AppTheme.surfaceOlive,
            padding: CustomerFlowLayout.bottomBarPadding(context),
            child: SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: _isSubmitting ? null : _startSearch,
                icon: const Icon(
                  Icons.flash_on_rounded,
                  color: AppTheme.backgroundOlive,
                ),
                label: Text(
                  _isSubmitting ? 'Gönderiliyor...' : 'Acil Usta Çağır',
                  style: const TextStyle(
                    color: AppTheme.backgroundOlive,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  minimumSize: const Size(double.infinity, 48),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  String _statusMessageForStep(int step) {
    if (step < 0) return EmergencyJobUx.searchStatusMessages.first;
    if (step >= EmergencyJobUx.searchStatusMessages.length) {
      return EmergencyJobUx.searchStatusMessages.last;
    }
    return EmergencyJobUx.searchStatusMessages[step];
  }

  Widget _buildSearchPhase() {
    return Stack(
      alignment: Alignment.center,
      children: [
        _buildRadarRings(),
        Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            ScaleTransition(
              scale: Tween(begin: 1.0, end: 1.1).animate(
                CurvedAnimation(
                  parent: _pulseController,
                  curve: Curves.easeInOut,
                ),
              ),
              child: Container(
                height: 100,
                width: 100,
                decoration: BoxDecoration(
                  color: AppTheme.accentMustard,
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: AppTheme.accentMustard.withValues(alpha: 0.45),
                      blurRadius: 30,
                      spreadRadius: 10,
                    ),
                  ],
                ),
                child: const Icon(
                  Icons.flash_on_rounded,
                  color: AppTheme.backgroundOlive,
                  size: 50,
                ),
              ),
            ),
            SizedBox(height: 24.h),
            Container(
              padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 8.h),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive.withValues(alpha: 0.85),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Text(
                _selectedCategory ?? 'Acil talep',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
            SizedBox(height: 16.h),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 40),
              child: Text(
                _statusMessageForStep(_searchStep),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 20,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
        Positioned(
          bottom: 40,
          left: 20,
          right: 20,
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive.withValues(alpha: 0.9),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
              ),
            ),
            child: Text(
              'Talebiniz oluşturuldu. Kısa süre içinde teklif bekleme ekranına yönlendirileceksiniz.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
                fontSize: 12,
                height: 1.4,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildRadarRings() {
    return AnimatedBuilder(
      animation: _pulseController,
      builder: (context, child) {
        return Stack(
          alignment: Alignment.center,
          children: [
            _ring(300 + (_pulseController.value * 50), 0.1),
            _ring(450 + (_pulseController.value * 50), 0.05),
          ],
        );
      },
    );
  }

  Widget _ring(double size, double opacity) {
    return Container(
      height: size,
      width: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(
          color: AppTheme.textCream.withValues(alpha: opacity),
          width: 1,
        ),
      ),
    );
  }
}
