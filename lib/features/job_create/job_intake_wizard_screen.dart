import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/layout/customer_flow_layout.dart';
import '../../core/theme/app_theme.dart';
import '../../core/trust/trust_validation.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../screens/home_screen.dart';
import '../../utils/feedback_utils.dart';
import '../../core/utils/safe_dropdown.dart';
import '../../utils/turkish_cities.dart';
import '../../widgets/phone_verification_gate.dart';
import 'job_intake_config.dart';
import 'job_intake_state.dart';
import 'models/job_intake_models.dart';
import 'models/job_media_models.dart';
import 'services/job_media_storage_errors.dart';
import 'widgets/intake_media_step.dart';
import 'widgets/intake_question_field.dart';

class JobIntakeWizardScreen extends ConsumerStatefulWidget {
  const JobIntakeWizardScreen({super.key, required this.categoryName});

  final String categoryName;

  @override
  ConsumerState<JobIntakeWizardScreen> createState() => _JobIntakeWizardScreenState();
}

class _JobIntakeWizardScreenState extends ConsumerState<JobIntakeWizardScreen> {
  late JobIntakeState _state;
  bool _isSubmitting = false;
  bool _mediaValid = false;
  double? _uploadProgress;
  final _descriptionController = TextEditingController();
  final _addressController = TextEditingController();
  final _floorController = TextEditingController();

  static const _urgencyOptions = [
    IntakeOption(id: 'planli', label: 'Planlı iş'),
    IntakeOption(id: 'bugun_acil', label: 'Bugün acil'),
    IntakeOption(id: 'discovery_only', label: 'Sadece keşif istiyorum'),
  ];
  static const _dateOptions = [
    IntakeOption(id: 'asap', label: 'En kısa zamanda'),
    IntakeOption(id: 'today', label: 'Bugün'),
    IntakeOption(id: 'tomorrow', label: 'Yarın'),
    IntakeOption(id: 'this_week', label: 'Bu hafta'),
    IntakeOption(id: 'pick_date', label: 'Tarih seç'),
  ];
  static const _timeOptions = [
    IntakeOption(id: 'morning', label: 'Sabah'),
    IntakeOption(id: 'noon', label: 'Öğlen'),
    IntakeOption(id: 'evening', label: 'Akşam'),
    IntakeOption(id: 'any_time', label: 'Fark etmez'),
  ];
  static const _elevatorOptions = [
    IntakeOption(id: 'yes', label: 'Var'),
    IntakeOption(id: 'no', label: 'Yok'),
    IntakeOption(id: 'ground', label: 'Giriş kat'),
  ];
  static const _parkingOptions = [
    IntakeOption(id: 'front', label: 'Kapı önü var'),
    IntakeOption(id: 'street', label: 'Yakında var'),
    IntakeOption(id: 'hard', label: 'Park zor'),
    IntakeOption(id: 'lot', label: 'Otopark var'),
  ];

  @override
  void initState() {
    super.initState();
    final config = JobIntakeConfig.resolveCategory(widget.categoryName);
    _state = JobIntakeState(categoryConfig: config);
    final user = ref.read(currentUserModelProvider).value;
    if (user != null) {
      _addressController.text = user.address ?? '';
      final location = TurkishCities.normalizeLocationPair(
        city: user.city,
        district: user.district,
      );
      _state.city = location.city;
      _state.district = location.district;
      _state.fullAddress = user.address;
    }
    _logDebug();
  }

  @override
  void dispose() {
    _descriptionController.dispose();
    _addressController.dispose();
    _floorController.dispose();
    super.dispose();
  }

  void _logDebug() {
    if (!kDebugMode) return;
    debugPrint(
      '[JobCreateUI] step=${_state.stepIndex + 1}/${_state.totalSteps} '
      'kind=${_state.currentStep.kind} '
      'category=${widget.categoryName} '
      'serviceType=${_state.selectedServiceType} '
      'media=${_state.pendingMedia.length}',
    );
  }

  @override
  Widget build(BuildContext context) {
    final step = _state.currentStep;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        backgroundColor: AppTheme.backgroundOlive,
        foregroundColor: AppTheme.textCream,
        title: Text(_state.categoryConfig.label),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new_rounded),
          onPressed: _goBack,
        ),
      ),
      body: SafeArea(
        child: Column(
          children: [
            _buildHeader(step),
            Expanded(
              child: Align(
                alignment: Alignment.topCenter,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 860),
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 8, 20, 120),
                    child: _buildStepBody(step),
                  ),
                ),
              ),
            ),
            CustomerFlowBottomBar(
              backgroundColor: AppTheme.surfaceOlive,
              child: step.kind == WizardStepKind.summary
                  ? SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: (_isSubmitting || !_mediaValid) ? null : _submitJob,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.accentMustard,
                          foregroundColor: Colors.black,
                          minimumSize: const Size(double.infinity, 44),
                        ),
                        child: _isSubmitting
                            ? const SizedBox(
                                height: 18,
                                width: 18,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Text('İş Talebini Oluştur'),
                      ),
                    )
                  : CustomerFlowNavButtons(
                      primaryColor: AppTheme.accentMustard,
                      textColor: AppTheme.textCream,
                      nextEnabled: !_isSubmitting,
                      onBack: _goBack,
                      onNext: _goNext,
                      nextLabel: 'Devam Et',
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildHeader(WizardStepDefinition step) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Adım ${_state.stepIndex + 1} / ${_state.totalSteps}',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7), fontSize: 12),
          ),
          const SizedBox(height: 4),
          Text(
            step.title,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
              fontSize: 18,
            ),
          ),
          if (step.helperText != null) ...[
            const SizedBox(height: 6),
            Text(
              step.helperText!,
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.75), fontSize: 13, height: 1.35),
            ),
          ],
          if (_state.selectedServiceType != null) ...[
            const SizedBox(height: 4),
            Text(
              '${_state.categoryConfig.label} · ${_state.selectedServiceType}',
              style: TextStyle(color: AppTheme.accentMustard.withValues(alpha: 0.95), fontSize: 13),
            ),
          ],
          const SizedBox(height: 8),
          LinearProgressIndicator(
            value: (_state.stepIndex + 1) / _state.totalSteps,
            backgroundColor: AppTheme.surfaceOlive,
            color: AppTheme.accentMustard,
            minHeight: 4,
          ),
        ],
      ),
    );
  }

  Widget _buildStepBody(WizardStepDefinition step) {
    switch (step.kind) {
      case WizardStepKind.category:
        return _buildCategoryStep();
      case WizardStepKind.serviceType:
        return IntakeServiceTypePicker(
          serviceTypes: _state.categoryConfig.serviceTypes,
          selected: _state.selectedServiceType,
          onSelected: (value) => setState(() => _state.selectedServiceType = value),
        );
      case WizardStepKind.detailsChunk:
        return Column(
          children: step.questions
              .map(
                (q) => IntakeQuestionField(
                  question: q,
                  value: _state.answers[q.id],
                  onChanged: (val) => setState(() => _state.answers[q.id] = val),
                ),
              )
              .toList(),
        );
      case WizardStepKind.media:
        return IntakeMediaStep(
          media: _state.pendingMedia,
          uploadProgress: _uploadProgress,
          onChanged: (items) => setState(() => _state.pendingMedia = items),
          onValidationChanged: (isValid) {
            if (_mediaValid != isValid) {
              setState(() => _mediaValid = isValid);
            }
          },
        );
      case WizardStepKind.locationAddress:
        return Column(
          children: [
            _dropdownCity(),
            const SizedBox(height: 12),
            _dropdownDistrict(),
            const SizedBox(height: 12),
            TextField(
              controller: _addressController,
              maxLines: 2,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'Açık adres',
                filled: true,
                fillColor: AppTheme.surfaceOlive,
              ),
              onChanged: (v) => _state.fullAddress = v,
            ),
          ],
        );
      case WizardStepKind.locationSite:
        return Column(
          children: [
            TextField(
              controller: _floorController,
              keyboardType: TextInputType.text,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'Kaçıncı kat?',
                filled: true,
                fillColor: AppTheme.surfaceOlive,
              ),
              onChanged: (v) => _state.floor = v,
            ),
            const SizedBox(height: 16),
            IntakeOptionPicker(
              label: 'Asansör var mı?',
              options: _elevatorOptions,
              selectedId: _state.elevatorAvailable,
              onSelected: (id) => setState(() => _state.elevatorAvailable = id),
            ),
            const SizedBox(height: 16),
            IntakeOptionPicker(
              label: 'Araç park yeri var mı?',
              options: _parkingOptions,
              selectedId: _state.parkingAvailable,
              onSelected: (id) => setState(() => _state.parkingAvailable = id),
            ),
          ],
        );
      case WizardStepKind.scheduling:
        return Column(
          children: [
            IntakeOptionPicker(
              label: 'Ne zaman yapılmalı?',
              options: _urgencyOptions,
              selectedId: _state.urgency,
              onSelected: (id) => setState(() => _state.urgency = id),
            ),
            const SizedBox(height: 16),
            IntakeOptionPicker(
              label: 'Tercih edilen tarih',
              options: _dateOptions,
              selectedId: _state.preferredDateType,
              onSelected: (id) => setState(() => _state.preferredDateType = id),
            ),
            const SizedBox(height: 16),
            IntakeOptionPicker(
              label: 'Tercih edilen saat aralığı',
              options: _timeOptions,
              selectedId: _state.preferredTimeRange,
              onSelected: (id) => setState(() => _state.preferredTimeRange = id),
            ),
          ],
        );
      case WizardStepKind.description:
        return TextField(
          controller: _descriptionController,
          maxLines: 5,
          style: const TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(
            hintText:
                'Ustanın bilmesi gereken özel detayları yaz. Örnek: Ürün hazır, tavanda eski avize var, sadece montaj istiyorum.',
            filled: true,
            fillColor: AppTheme.surfaceOlive,
          ),
          onChanged: (v) => _state.description = v,
        );
      case WizardStepKind.summary:
        final user = ref.watch(currentUserModelProvider).value;
        final phoneVerified = user?.isPhoneVerified ?? false;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ..._state.buildSummaryLines(phoneVerified: phoneVerified).map(_summaryTile),
            const SizedBox(height: 8),
            Text(
              'Tam adres ustalara ödeme/kabul sonrası paylaşılır.',
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.75), fontSize: 12),
            ),
          ],
        );
    }
  }

  Widget _buildCategoryStep() {
    return Column(
      children: JobIntakeConfig.mainCategoryLabels.map((label) {
        final selected = _state.categoryConfig.label == label;
        return Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: ListTile(
            tileColor: AppTheme.surfaceOlive,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(10),
              side: BorderSide(
                color: selected
                    ? AppTheme.accentMustard
                    : AppTheme.secondaryGrey.withValues(alpha: 0.3),
              ),
            ),
            title: Text(label, style: const TextStyle(color: AppTheme.textCream)),
            trailing: selected ? const Icon(Icons.check_circle, color: AppTheme.accentMustard) : null,
            onTap: () => setState(() {
              _state.setCategory(JobIntakeConfig.resolveCategory(label));
            }),
          ),
        );
      }).toList(),
    );
  }

  Widget _summaryTile(String line) {
    final parts = line.split(': ');
    final label = parts.first;
    final value = parts.length > 1 ? parts.sublist(1).join(': ') : '';
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 110,
            child: Text(label, style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7), fontSize: 13)),
          ),
          Expanded(
            child: Text(value, style: const TextStyle(color: AppTheme.textCream, fontSize: 13)),
          ),
        ],
      ),
    );
  }

  Widget _dropdownCity() {
    return SafeDropdownButtonFormField(
      name: 'job-intake-city',
      value: _state.city,
      normalizeAsCity: true,
      decoration: const InputDecoration(labelText: 'İl', filled: true),
      dropdownColor: AppTheme.surfaceOlive,
      style: const TextStyle(color: AppTheme.textCream),
      items: TurkishCities.allCities,
      onChanged: (city) => setState(() {
        _state.city = city;
        final districts = TurkishCities.districtsForCity(city);
        _state.district = districts.isNotEmpty ? districts.first : null;
      }),
    );
  }

  Widget _dropdownDistrict() {
    final districts = TurkishCities.districtsForCity(_state.city);
    return SafeDropdownButtonFormField(
      name: 'job-intake-district',
      value: _state.district,
      cityForDistrict: _state.city,
      decoration: const InputDecoration(labelText: 'İlçe', filled: true),
      dropdownColor: AppTheme.surfaceOlive,
      style: const TextStyle(color: AppTheme.textCream),
      items: districts,
      onChanged: _state.city == null ? null : (d) => setState(() => _state.district = d),
    );
  }

  void _syncControllers() {
    _state.fullAddress = _addressController.text.trim();
    _state.floor = _floorController.text.trim();
    _state.description = _descriptionController.text.trim();
  }

  void _goBack() {
    if (_state.isFirstStep) {
      Navigator.pop(context);
      return;
    }
    setState(() {
      _state.stepIndex -= 1;
      _logDebug();
    });
  }

  void _goNext() {
    _syncControllers();
    final error = _validateCurrentStep();
    if (error != null) {
      showThemedSnackBar(context, error, type: FeedbackType.error);
      return;
    }
    if (_state.isSummaryStep) return;
    setState(() {
      _state.stepIndex += 1;
      _logDebug();
    });
  }

  String? _validateCurrentStep() {
    final stepError = _state.validateStep(_state.currentStep);
    if (stepError != null) return stepError;

    if (_state.currentStep.kind == WizardStepKind.description) {
      return TrustValidation.validateJobDescription(_state.description);
    }
    if (_state.currentStep.kind == WizardStepKind.locationAddress) {
      return TrustValidation.validateServiceAddress(
        city: _state.city,
        district: _state.district,
        fullAddress: _state.fullAddress,
      );
    }
    return null;
  }

  Future<void> _submitJob() async {
    _syncControllers();
    final user = ref.read(currentUserModelProvider).value;
    if (user == null) {
      showThemedSnackBar(context, 'Bu işlem için müşteri hesabı gerekir.', type: FeedbackType.error);
      return;
    }

    final phoneOk = await requireVerifiedPhoneBefore(context: context, ref: ref, user: user);
    if (!phoneOk || !mounted) {
      if (mounted && !phoneOk) {
        showThemedSnackBar(
          context,
          'Telefon doğrulaması tamamlanmadan iş talebi oluşturamazsın.',
          type: FeedbackType.error,
        );
      }
      return;
    }

    for (final step in _state.steps) {
      if (step.kind == WizardStepKind.summary) continue;
      final error = _state.validateStep(step);
      if (error != null) {
        showThemedSnackBar(context, error, type: FeedbackType.error);
        return;
      }
    }

    setState(() {
      _isSubmitting = true;
      _uploadProgress = null;
    });

    try {
      final phone = TrustValidation.normalizeTurkishPhone(user.phoneNumber);
      final jobId = await ref.read(firestoreServiceProvider).createJobWithMedia(
            intakeState: _state,
            customerId: user.uid,
            customerName: user.displayName ?? user.email,
            customerPhone: phone,
            onUploadProgress: (progress) {
              if (mounted) setState(() => _uploadProgress = progress);
            },
          );

      if (!mounted) return;
      showThemedSnackBar(context, 'İş talebi oluşturuldu.', type: FeedbackType.success);
      Navigator.pushAndRemoveUntil(
        context,
        MaterialPageRoute(builder: (_) => const HomeScreen()),
        (_) => false,
      );
      debugPrint('[JobCreateUI] created jobId=$jobId');
    } on JobMediaUploadException catch (e) {
      if (mounted) {
        var message = e.displayMessage;
        if (kDebugMode && e.isQuotaExceeded) {
          final bucket = Firebase.app().options.storageBucket ?? 'unknown';
          message = '$message\n${JobMediaStorageErrors.quotaDebugMessage(bucket)}';
        }
        showThemedSnackBar(context, message, type: FeedbackType.error);
      }
    } catch (e) {
      if (mounted) {
        final message = e is Exception
            ? e.toString().replaceFirst('Exception: ', '')
            : 'İş talebi oluşturulamadı. Lütfen tekrar dene.';
        showThemedSnackBar(context, message, type: FeedbackType.error);
      }
    } finally {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
          _uploadProgress = null;
        });
      }
    }
  }
}
