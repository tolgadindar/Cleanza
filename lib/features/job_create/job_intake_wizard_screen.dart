import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/layout/customer_flow_layout.dart';
import '../../core/legal/legal_acceptance_matrix.dart';
import '../../core/legal/legal_prerequisite_gate.dart';
import '../../core/marketplace/category_availability_service.dart';
import '../../core/marketplace/category_marketplace_rules.dart';
import '../../core/marketplace/customer_active_flow.dart';
import '../../core/marketplace/customer_job_create_failure.dart';
import '../../core/marketplace/discovery_flow_constants.dart';
import '../../core/marketplace/discovery_pre_create_confirm.dart';
import '../../core/marketplace/job_flow_decision_service.dart';
import '../../core/orchestration/current_action_facade.dart';
import '../../core/services/service_catalog.dart';
import '../../core/services/service_routing_engine.dart';
import '../../core/shell/shell_navigation.dart';
import '../../core/super_test/super_test_active_run_service.dart';
import '../../core/super_test/super_test_gate.dart';
import '../../core/theme/app_theme.dart';
import '../../core/trust/trust_validation.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../screens/customer_active_flow_screen.dart';
import '../../screens/home_screen.dart';
import '../../services/firestore_service.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/marketplace/structured_address_fields.dart';
import '../../widgets/phone_verification_gate.dart';
import '../../widgets/profile_edit_sheet.dart';
import 'job_intake_config.dart';
import 'job_intake_state.dart';
import 'models/job_intake_models.dart';
import 'models/job_media_models.dart';
import 'services/job_media_storage_errors.dart';
import 'widgets/intake_media_step.dart';
import 'widgets/intake_question_field.dart';
import 'widgets/intake_summary_row.dart';

class JobIntakeWizardScreen extends ConsumerStatefulWidget {
  const JobIntakeWizardScreen({super.key, required this.categoryName});

  final String categoryName;

  @override
  ConsumerState<JobIntakeWizardScreen> createState() =>
      _JobIntakeWizardScreenState();
}

class _JobIntakeWizardScreenState extends ConsumerState<JobIntakeWizardScreen> {
  late JobIntakeState _state;
  bool _isSubmitting = false;
  bool _isCheckingSubmit = false;
  bool _checkingEntry = true;
  bool _entryBlocked = false;
  String? _entryBlockMessage;
  bool _mediaValid = false;
  double? _uploadProgress;
  String? _createdJobId;
  JobCreateResult? _createdResult;
  final _descriptionController = TextEditingController();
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
      _state.city = user.city;
      _state.district = user.district;
      _state.fullAddress = user.address;
    }
    _logDebug();
    unawaited(_verifyEntryAvailability());
  }

  Future<void> _verifyEntryAvailability() async {
    final availability = await _checkAvailabilityForCurrentLocation();
    if (!mounted) return;
    if (!availability.available) {
      debugPrint(
        'CUSTOMER_JOB_FORM_ENTRY_BLOCKED category=${widget.categoryName}',
      );
      setState(() {
        _checkingEntry = false;
        _entryBlocked = true;
        _entryBlockMessage = availability.message;
      });
      return;
    }

    // Law 7: Super Test users must have a server-authored active run
    // before completing the multi-step form.
    final user = ref.read(currentUserModelProvider).value;
    if (user != null && SuperTestGate.isEligibleUser(user)) {
      final ensure = await SuperTestActiveRunService(ref).ensureActiveRun(
        user: user,
        categoryId: _state.categoryConfig.id,
        categoryName: _state.categoryConfig.label,
        serviceId: CategoryMarketplaceRules.deriveServiceId(
          (_state.selectedServiceType ?? '').trim(),
        ),
        serviceName: _state.selectedServiceType,
      );
      if (!mounted) return;
      if (!ensure.ok) {
        setState(() {
          _checkingEntry = false;
          _entryBlocked = true;
          _entryBlockMessage =
              ensure.userMessage ??
              SuperTestActiveRunService.formReadyMissingMessage;
        });
        return;
      }
    }

    setState(() => _checkingEntry = false);
  }

  Future<CategoryAvailabilityInfo>
  _checkAvailabilityForCurrentLocation() async {
    final city = _state.city?.trim();
    final district = _state.district?.trim();
    return CategoryAvailabilityService().checkCategoryAvailability(
      categoryName: _state.categoryConfig.label,
      categoryId: _state.categoryConfig.id,
      serviceName: _state.selectedServiceType,
      city: city,
      district: district,
      neighborhood: _state.neighborhood?.trim(),
    );
  }

  @override
  void dispose() {
    _descriptionController.dispose();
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
    if (_checkingEntry) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          backgroundColor: AppTheme.backgroundOlive,
          foregroundColor: AppTheme.textCream,
          title: Text(widget.categoryName),
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_entryBlocked) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          backgroundColor: AppTheme.backgroundOlive,
          foregroundColor: AppTheme.textCream,
          title: Text(widget.categoryName),
        ),
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _entryBlockMessage ??
                    CategoryAvailabilityInfo.normalUnavailableMessage,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 16,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 24),
              ElevatedButton(
                onPressed: () => Navigator.pop(context),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: Colors.black,
                ),
                child: const Text('Geri Dön'),
              ),
            ],
          ),
        ),
      );
    }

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
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (_previewSubmitError() != null) ...[
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Text(
                              _previewSubmitError()!,
                              style: TextStyle(
                                color: Colors.red.shade200,
                                fontSize: 12,
                                height: 1.35,
                              ),
                            ),
                          ),
                        ],
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton(
                            key: const Key('job_create_submit'),
                            onPressed: (_isSubmitting || _isCheckingSubmit)
                                ? null
                                : _onCreateJobPressed,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppTheme.accentMustard,
                              foregroundColor: Colors.black,
                              minimumSize: const Size(double.infinity, 44),
                            ),
                            child: (_isSubmitting || _isCheckingSubmit)
                                ? const SizedBox(
                                    height: 18,
                                    width: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                : Text(
                                    CurrentActionFacade.customerRequestSubmit(
                                      workspace: 'customer',
                                    ).primaryLabelTr,
                                  ),
                          ),
                        ),
                      ],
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
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 12,
            ),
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
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 13,
                height: 1.35,
              ),
            ),
          ],
          if (_state.selectedServiceType != null) ...[
            const SizedBox(height: 4),
            Text(
              '${_state.categoryConfig.label} · ${_state.selectedServiceType}',
              style: TextStyle(
                color: AppTheme.accentMustard.withValues(alpha: 0.95),
                fontSize: 13,
              ),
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
          onSelected: (value) =>
              setState(() => _state.selectedServiceType = value),
        );
      case WizardStepKind.detailsChunk:
        return Column(
          children: step.questions
              .map(
                (q) => IntakeQuestionField(
                  question: q,
                  value: _state.answers[q.id],
                  onChanged: (val) =>
                      setState(() => _state.answers[q.id] = val),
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
        return StructuredAddressFields(
          initialCity: _state.city,
          initialDistrict: _state.district,
          initialNeighborhood: _state.neighborhood,
          initialFullAddress: _state.fullAddress,
          onChanged: _onAddressSelectionChanged,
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
              onSelected: (id) =>
                  setState(() => _state.preferredTimeRange = id),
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
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            IntakeSummaryList(
              items: _state.buildSummaryItems(phoneVerified: phoneVerified),
            ),
            const SizedBox(height: 8),
            Text(
              'Tam adres ustalara ödeme/kabul sonrası paylaşılır.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 12,
              ),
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
            title: Text(
              label,
              style: const TextStyle(color: AppTheme.textCream),
            ),
            trailing: selected
                ? const Icon(Icons.check_circle, color: AppTheme.accentMustard)
                : null,
            onTap: () => setState(() {
              _state.setCategory(JobIntakeConfig.resolveCategory(label));
            }),
          ),
        );
      }).toList(),
    );
  }

  void _onAddressSelectionChanged(StructuredAddressSelection selection) {
    final normalized = selection.normalized();
    setState(() {
      _state.city = normalized.city;
      _state.district = normalized.district;
      _state.neighborhood = normalized.neighborhood;
      _state.fullAddress = normalized.fullAddress;
    });
  }

  void _syncControllers() {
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

    final stepKind = _state.currentStep.kind;
    if (stepKind == WizardStepKind.locationAddress ||
        stepKind == WizardStepKind.serviceType) {
      unawaited(_goNextWithAvailabilityCheck());
      return;
    }

    setState(() {
      _state.stepIndex += 1;
      _logDebug();
    });
  }

  Future<void> _goNextWithAvailabilityCheck() async {
    _syncControllers();
    final availability = await _checkAvailabilityForCurrentLocation();
    if (!mounted) return;
    if (!availability.available) {
      debugPrint(
        'CUSTOMER_JOB_FORM_ENTRY_BLOCKED category=${widget.categoryName} step=location',
      );
      showThemedSnackBar(
        context,
        availability.message ??
            CategoryAvailabilityInfo.normalUnavailableMessage,
        type: FeedbackType.error,
      );
      return;
    }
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
        neighborhood: _state.neighborhood,
        fullAddress: _state.fullAddress,
      );
    }
    return null;
  }

  String? _previewSubmitError() {
    if (!_state.isSummaryStep) return null;
    _syncControllers();
    return _state.validateForSubmit();
  }

  void _showSubmitError(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFFC62828),
          behavior: SnackBarBehavior.floating,
          duration: Duration(
            seconds: _shouldShowTechnicalSubmitDetails() ? 12 : 5,
          ),
          content: Text(
            message,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      );
  }

  bool _shouldShowTechnicalSubmitDetails() => false;

  void _onCreateJobPressed() {
    if (_isSubmitting || _isCheckingSubmit) return;
    debugPrint('JOB_CREATE_BUTTON_TAPPED');
    unawaited(_submitJob());
  }

  String _formatSubmitFailure(Object error) {
    if (error is CustomerJobCreateFailure) {
      debugPrint('CUSTOMER_JOB_CREATE_FAILURE ${error.developerSummary}');
      return error.userMessage;
    }
    if (error is FirebaseException && error.code == 'permission-denied') {
      debugPrint('CUSTOMER_JOB_CREATE_PERMISSION_DENIED_HANDLED');
      return 'İş talebi oluşturulamadı. Bilgileriniz korundu; lütfen tekrar deneyin.';
    }
    if (error is JobMediaUploadException) {
      return error.displayMessage.isNotEmpty
          ? error.displayMessage
          : 'Fotoğraf/video yüklenemedi. Lütfen tekrar deneyin.';
    }
    final raw = error.toString().replaceFirst('Exception: ', '').trim();
    if (raw.contains('Missing or insufficient permissions')) {
      debugPrint('CUSTOMER_JOB_CREATE_PERMISSION_DENIED_HANDLED');
      return 'İş talebi oluşturulamadı. Bilgileriniz korundu; lütfen tekrar deneyin.';
    }
    if (raw.startsWith('İş talebi oluşturulamadı') ||
        raw.startsWith('Aktif test oturumu') ||
        raw.startsWith('Aktif bir Super Test')) {
      return raw;
    }
    if (raw.isEmpty) {
      return 'İş talebi oluşturulamadı. Bilgileriniz korundu; lütfen tekrar deneyin.';
    }
    debugPrint('CUSTOMER_JOB_CREATE_UNEXPECTED $raw');
    return 'İş talebi oluşturulamadı. Bilgileriniz korundu; lütfen tekrar deneyin.';
  }

  void _logSubmitContext({
    String? validationError,
    Map<String, dynamic>? payloadKeys,
  }) {
    final user = ref.read(currentUserModelProvider).value;
    final authUser = FirebaseAuth.instance.currentUser;
    final snapshot = _state.submitDebugSnapshot();
    debugPrint('[JOB_CREATE] category=${snapshot['category']}');
    debugPrint('[JOB_CREATE] serviceType=${snapshot['serviceType']}');
    debugPrint('[JOB_CREATE] city=${snapshot['city']}');
    debugPrint('[JOB_CREATE] district=${snapshot['district']}');
    debugPrint('[JOB_CREATE] neighborhood=${snapshot['neighborhood']}');
    debugPrint(
      '[JOB_CREATE] fullAddressExists=${snapshot['fullAddressExists']}',
    );
    debugPrint('[JOB_CREATE] mediaCount=${snapshot['mediaCount']}');
    debugPrint('[JOB_CREATE] uid=${user?.uid ?? authUser?.uid}');
    debugPrint('[JOB_CREATE] email=${user?.email ?? authUser?.email}');
    if (payloadKeys != null) {
      debugPrint('[JOB_CREATE] payload keys=${payloadKeys.keys.toList()}');
    }
    if (validationError != null) {
      debugPrint('[JOB_CREATE] validationError=$validationError');
    }
  }

  Future<void> _submitJob() async {
    if (_isSubmitting || _isCheckingSubmit) return;

    _syncControllers();
    debugPrint('JOB_CREATE_BUTTON_TAPPED');
    _logSubmitContext();

    final authUser = FirebaseAuth.instance.currentUser;
    final user = ref.read(currentUserModelProvider).value;
    if (authUser == null) {
      _showSubmitError('İş talebi oluşturulamadı: Oturum açmanız gerekiyor.');
      return;
    }
    if (user == null) {
      _showSubmitError(
        'İş talebi oluşturulamadı: Müşteri profili yüklenemedi.',
      );
      return;
    }

    if (CustomerActiveFlow.hasActiveFlow(user)) {
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: AppTheme.surfaceOlive,
          title: const Text(
            'Devam Eden İş',
            style: TextStyle(color: AppTheme.textCream),
          ),
          content: const Text(
            CustomerActiveFlow.activeFlowBlockedMessage,
            style: TextStyle(color: AppTheme.textCream, height: 1.4),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Kapat'),
            ),
            FilledButton(
              onPressed: () {
                Navigator.pop(ctx);
                Navigator.pop(context);
              },
              child: const Text('Devam Eden İşe Git'),
            ),
          ],
        ),
      );
      return;
    }

    final validationError = _state.validateForSubmit();
    if (validationError != null) {
      _logSubmitContext(validationError: validationError);
      _showSubmitError(validationError);
      return;
    }

    final flowDecision = JobFlowDecisionService.resolve(
      categoryId: _state.categoryConfig.id,
      categoryName: widget.categoryName,
      serviceId: CategoryMarketplaceRules.deriveServiceId(
        (_state.selectedServiceType ?? '').trim(),
      ),
      serviceName: _state.selectedServiceType,
      answers: _state.buildAnswersPayload(),
    );
    if (flowDecision.requiresDiscovery) {
      final confirmed = await DiscoveryPreCreateConfirm.show(
        context,
        decision: flowDecision,
      );
      if (!confirmed || !mounted) return;
    }

    if (!user.isProfileComplete) {
      final completed = await ensureProfileCompleteForJobCreate(
        context: context,
        ref: ref,
        user: user,
      );
      if (!completed || !mounted) {
        _showSubmitError(
          'Devam etmek için ad ve soyad bilgilerinizi tamamlayın.',
        );
        return;
      }
    }

    final scope = <String, String?>{
      'categoryId': _state.categoryConfig.id,
      'serviceId': CategoryMarketplaceRules.deriveServiceId(
        (_state.selectedServiceType ?? '').trim(),
      ),
    };
    final placeholderData = <String, String>{
      'customer.fullName': user.legalFullName,
      'workPackage.title': (_state.selectedServiceType ?? widget.categoryName)
          .trim(),
    };

    // Legal acceptance is separate from request creation.
    final legalOutcome = await LegalPrerequisiteGate.satisfy(
      context,
      ref,
      actionKey: LegalProtectedAction.customerRequestSubmit,
      personaRole: 'customer',
      workspace: 'customer',
      scope: scope,
      placeholderData: placeholderData,
    );
    if (!mounted) return;
    if (legalOutcome == LegalGateOutcome.justAccepted) {
      LegalPrerequisiteGate.showAcceptedSnackBar(context);
      // Stay on review — user must press "İş Talebini Oluştur" again.
      return;
    }
    if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
      _showSubmitError('Hizmet talebi için gerekli sözleşmeleri kabul edin.');
      return;
    }

    setState(() {
      _isSubmitting = true;
      _uploadProgress = null;
    });

    try {
      if (_createdResult != null && (_createdJobId ?? '').isNotEmpty) {
        // Idempotent: already created in this wizard session.
      } else {
        var refreshedUser = ref.read(currentUserModelProvider).value ?? user;
        if (SuperTestGate.isEligibleUser(refreshedUser)) {
          final ensure = await SuperTestActiveRunService(ref).ensureActiveRun(
            user: refreshedUser,
            categoryId: _state.categoryConfig.id,
            categoryName: _state.categoryConfig.label,
            serviceId: CategoryMarketplaceRules.deriveServiceId(
              (_state.selectedServiceType ?? '').trim(),
            ),
            serviceName: _state.selectedServiceType,
          );
          if (!ensure.ok) {
            _showSubmitError(
              ensure.userMessage ??
                  SuperTestActiveRunService.formReadyMissingMessage,
            );
            return;
          }
          refreshedUser =
              ref.read(currentUserModelProvider).value ?? refreshedUser;
        }
        final phone = TrustValidation.normalizeTurkishPhone(
          refreshedUser.phoneNumber ?? authUser.phoneNumber,
        );
        debugPrint('[JOB_CREATE] Firestore create started');
        _logSubmitContext(payloadKeys: _state.submitDebugSnapshot());

        final created = await ref
            .read(firestoreServiceProvider)
            .createJobWithMedia(
              intakeState: _state,
              customerId: refreshedUser.uid,
              customerName: refreshedUser.abbreviatedPublicName,
              customerPhone: phone,
              onUploadProgress: (progress) {
                if (mounted) setState(() => _uploadProgress = progress);
              },
            );
        _createdResult = created;
        _createdJobId = created.jobId;
      }

      final result = _createdResult;
      if (result == null) {
        _showSubmitError(
          'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
        );
        return;
      }

      debugPrint('[JOB_CREATE] Firestore create success jobId=${result.jobId}');

      if (result.needsPhoneVerification) {
        debugPrint(
          'JOB_CREATE_REQUIRES_PHONE_VERIFICATION jobId=${result.jobId}',
        );
        setState(() => _isCheckingSubmit = true);
        var phoneOk = false;
        try {
          final refreshedUser =
              ref.read(currentUserModelProvider).value ?? user;
          phoneOk = await requireVerifiedPhoneBefore(
            context: context,
            ref: ref,
            user: refreshedUser,
            debugPrefix: 'JOB_CREATE',
            explanation:
                'İş talebinizi yayınlamak için telefon numaranızı doğrulayın.',
          );
        } catch (e, st) {
          debugPrint('[JOB_CREATE] phone verification error: $e\n$st');
          if (mounted) {
            _showSubmitError(_formatSubmitFailure(e));
          }
          return;
        } finally {
          if (mounted) setState(() => _isCheckingSubmit = false);
        }

        if (!phoneOk || !mounted) {
          if (mounted) {
            _showSubmitError(
              'Telefon doğrulaması tamamlanmadan iş talebiniz yayınlanamaz.',
            );
          }
          return;
        }

        try {
          await ref
              .read(firestoreServiceProvider)
              .publishJobAfterPhoneVerification(result.jobId);
        } catch (e, st) {
          debugPrint('JOB_PUBLISH_FAILED jobId=${result.jobId} error=$e\n$st');
          if (mounted) {
            _showSubmitError(_formatSubmitFailure(e));
          }
          return;
        }
      }

      ref.invalidate(currentUserModelProvider);
      final routing = ServiceRoutingEngine.resolve(
        categoryName: widget.categoryName,
        serviceName: _state.selectedServiceType,
      );
      final successMessage = result.requiresDiscovery
          ? DiscoveryFlowConstants.customerCreateMessage
          : 'İş talebiniz oluşturuldu. ${routing.fulfillmentModel.customerMessage}';
      if (!mounted) return;
      showThemedSnackBar(context, successMessage, type: FeedbackType.success);
      if (!mounted) return;
      Navigator.of(context).pop();
      if (!mounted) return;
      await WorkspaceShellScope.openOrPush<void>(
        context: context,
        title: 'Aktif İşim',
        selectDestinationId: 'active_job',
        embeddedPage: const CustomerActiveFlowScreen(embedded: true),
        fullScreenPage: const HomeScreen(initialDestinationId: 'active_job'),
      );
    } on CustomerJobCreateFailure catch (e, st) {
      debugPrint('[JOB_CREATE] callable create failed: $e\n$st');
      if (mounted) {
        _showSubmitError(_formatSubmitFailure(e));
      }
    } on JobMediaUploadException catch (e, st) {
      debugPrint('[JOB_CREATE] Firestore create failed: $e\n$st');
      if (mounted) {
        var message = _formatSubmitFailure(e);
        if (kDebugMode && e.isQuotaExceeded) {
          final bucket = Firebase.app().options.storageBucket ?? 'unknown';
          message =
              '$message\n${JobMediaStorageErrors.quotaDebugMessage(bucket)}';
        }
        _showSubmitError(message);
      }
    } on FirebaseException catch (e, st) {
      debugPrint(
        '[JOB_CREATE] Firestore create failed: ${e.code} ${e.message}\n$st',
      );
      if (mounted) {
        _showSubmitError(_formatSubmitFailure(e));
      }
    } catch (e, st) {
      debugPrint('[JOB_CREATE] Firestore create failed: $e\n$st');
      if (mounted) {
        _showSubmitError(_formatSubmitFailure(e));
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
