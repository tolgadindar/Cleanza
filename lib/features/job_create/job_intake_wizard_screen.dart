import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart' show Timestamp;
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/layout/customer_flow_layout.dart';
import '../../core/legal/legal_acceptance_matrix.dart';
import '../../core/legal/legal_prerequisite_gate.dart';
import '../../core/marketplace/category_availability_service.dart';
import '../../core/marketplace/category_marketplace_rules.dart';
import '../../core/marketplace/customer_job_flow_context.dart';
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
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/theme/app_theme.dart';
import '../../core/trust/trust_validation.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../features/customer/category_availability_provider.dart';
import '../../screens/customer_active_flow_screen.dart';
import '../../screens/home_screen.dart';
import '../../models/address_model.dart';
import '../../services/firestore_service.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/marketplace/saved_address_picker.dart';
import '../../widgets/marketplace/structured_address_fields.dart';
import '../../widgets/phone_verification_gate.dart';
import '../../widgets/profile_edit_sheet.dart';
import '../fixed_prices/fixed_price_order.dart';
import 'job_intake_config.dart';
import 'job_intake_registry.dart';
import 'job_intake_state.dart';
import 'job_intake_wizard_transition.dart';
import 'models/job_intake_models.dart';
import 'pest_control_intake_schema.dart';
import 'models/job_media_models.dart';
import 'services/job_media_storage_errors.dart';
import 'widgets/intake_media_step.dart';
import 'widgets/intake_question_field.dart';
import 'widgets/cleanza_handling_choice.dart';
import 'widgets/intake_summary_row.dart';
import '../../screens/customer/customer_price_research_detail_screen.dart';
import '../../services/phone_otp_service.dart';
import '../../services/price_research_service.dart';
import '../../services/analytics_service.dart';
import 'services/job_draft_media_store.dart';
import 'services/job_draft_storage_service.dart';
import 'services/job_media_upload_service.dart';
import 'widgets/intake_scheduling_step.dart';
import '../../screens/corporate/corporate_onboarding_screen.dart';
import '../../widgets/auth/account_type_choice_sheet.dart';
import '../../widgets/auth/phone_verification_sheet.dart';
import '../../core/routing/app_routes.dart';

/// Leaves the wizard without emptying the navigator (ad deep links make the
/// wizard the only route; a bare pop() showed a blank page, 2026-11-26).
/// Falls back to the guest category picker — not '/', which on the app
/// host is the usta landing.
@visibleForTesting
void leaveJobIntakeWizard(NavigatorState navigator) {
  if (navigator.canPop()) {
    navigator.pop();
    return;
  }
  navigator.pushReplacementNamed(AppRoutes.guestJobStartRoute);
}

class JobIntakeWizardScreen extends ConsumerStatefulWidget {
  const JobIntakeWizardScreen({
    super.key,
    required this.categoryName,
    this.initialDescription,
    this.initialServiceType,
    this.initialAnswers,
    this.initialProviderCount,
    this.startCleanzaManaged = false,
    this.initialCity,
    this.initialDistrict,
    this.initialNeighborhood,
    this.onPublished,
    this.fixedPriceOrder,
  });

  final String categoryName;

  /// Opened from a "Cleanza Halletsin" entry point: preselects that option.
  final bool startCleanzaManaged;
  final String? initialDescription;

  /// Cleanza Rehber sohbet akışında önceden seçilmiş hizmet türü ve
  /// yanıtlanmış "Ustanın bilmesi gerekenler" cevapları — verilirse
  /// sihirbaz bu adımları atlayıp doğrudan konum adımından devam eder.
  final String? initialServiceType;
  final Map<String, dynamic>? initialAnswers;

  /// Opsiyonel: açılış ekranının zaten yaptığı availability kontrolünden
  /// gelen gerçek usta sayısı (2026-10-26 — "Doğrulanmış ustalar" sloganı
  /// soyut kalıyordu; bu veri zaten hesaplanıyordu, sadece hiç gösterilmiyordu).
  /// Yoksa (ör. Rehber akışı) güven notu sessizce gizlenir — asla tahmini bir
  /// sayı uydurulmaz.
  final int? initialProviderCount;

  /// Place already known when the form opens (PhoneRequestScreen); names must
  /// come from LocalityService.
  final String? initialCity;
  final String? initialDistrict;
  final String? initialNeighborhood;

  /// Called once with the job id right after the job is published.
  final void Function(String jobId)? onPublished;

  /// An order at one usta's fixed price instead of an open request.
  final FixedPriceOrderDraft? fixedPriceOrder;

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
  int _availabilityGeneration = 0;
  String? _activeSubmitOperationId;
  String? _cachedSubmitPreviewError;
  bool _entryCheckInFlight = false;
  String? _stepValidationError;
  bool _useManualAddressForm = false;
  bool _hasSavedAddressesToReturnTo = false;
  String? _selectedSavedAddressId;
  final _transitionGuard = JobIntakeWizardTransitionGuard();
  Timer? _draftAutosaveTimer;
  Timer? _draftSavedIndicatorTimer;
  bool _draftSavedIndicatorVisible = false;
  bool _draftRestoreAttempted = false;
  bool _summaryViewLogged = false;
  CategoryAvailabilityService get _availabilityService =>
      ref.read(categoryAvailabilityServiceProvider);

  bool get _navBusy =>
      _isSubmitting || _isCheckingSubmit || _transitionGuard.isLocked;

  final _descriptionController = TextEditingController();
  final _floorController = TextEditingController();
  final _priceResearch = PriceResearchService();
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
    final config = JobIntakeRegistry.resolve(widget.categoryName);
    final order = widget.fixedPriceOrder;
    _state = JobIntakeState(categoryConfig: config, fixedPriceOrder: order);
    _state.cleanzaManaged = widget.startCleanzaManaged;
    final initialDescription = widget.initialDescription?.trim();
    if (initialDescription != null && initialDescription.isNotEmpty) {
      _descriptionController.text = initialDescription;
      _state.description = initialDescription;
    }
    final initialServiceType = widget.initialServiceType?.trim();
    final initialAnswers = widget.initialAnswers;
    if (initialServiceType != null && initialServiceType.isNotEmpty) {
      _state.selectedServiceType = initialServiceType;
      if (initialAnswers != null) _state.answers.addAll(initialAnswers);
      // Cleanza Rehber zaten hizmet türünü ve detay sorularını sohbet
      // içinde sordu — sihirbazı bu adımları atlayıp ilk konum/medya/
      // zamanlama adımına konumlandır.
      final skipIndex = _state.steps.indexWhere(
        (s) =>
            s.kind != WizardStepKind.category &&
            s.kind != WizardStepKind.serviceType &&
            s.kind != WizardStepKind.detailsChunk,
      );
      if (skipIndex > 0) _state.stepIndex = skipIndex;
    }
    final user = ref.read(currentUserModelProvider).value;
    if (user != null &&
        (order == null ||
            (user.city == FixedPriceOrderDraft.city &&
                user.district == order.district))) {
      _state.city = user.city;
      _state.district = user.district;
      _state.fullAddress = user.address;
    }
    if ((widget.initialCity ?? '').isNotEmpty) {
      _state.city = widget.initialCity;
      _state.district = widget.initialDistrict;
      _state.neighborhood = widget.initialNeighborhood;
      // The saved address belongs to another place.
      if (user != null && user.district != widget.initialDistrict) {
        _state.fullAddress = null;
      }
    }
    _logDebug();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_verifyEntryAvailability());
      unawaited(_prefillGuestLocation().then((_) => _tryRestoreDraft()));
    });
  }

  /// Funnel simplification (2026-10-03): a guest already picked their city and
  /// district on the home screen (HomeScreen stores them in SharedPreferences).
  /// Prefill them here so the address step does not ask again.
  Future<void> _prefillGuestLocation() async {
    if (_state.city != null && _state.city!.trim().isNotEmpty) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      final city = prefs.getString('guest_customer_city')?.trim();
      final district = prefs.getString('guest_customer_district')?.trim();
      if (!mounted || city == null || city.isEmpty) return;
      setState(() {
        _state.city = city;
        if (district != null && district.isNotEmpty) {
          _state.district = district;
        }
      });
    } catch (e) {
      debugPrint('[JobIntakeWizard] guest location prefill skipped: $e');
    }
  }

  /// Runs exactly once per outstanding attempt: [initState] schedules the
  /// first call via a post-frame callback, and the entry-blocked retry
  /// button schedules retries the same way. This guard stops a stray
  /// double-tap or overlapping call from starting a second
  /// [SuperTestActiveRunService.ensureActiveRun] while one is in flight.
  Future<void> _verifyEntryAvailability() async {
    if (_entryCheckInFlight) return;
    _entryCheckInFlight = true;
    try {
      final user = ref.read(currentUserModelProvider).value;
      if (user != null && SuperTestGate.isEligibleUser(user)) {
        final ensure = await SuperTestActiveRunService(ref).ensureActiveRun(
          user: user,
          categoryId: _state.canonicalCategoryId,
          categoryName: _state.categoryConfig.label,
          serviceId: CategoryMarketplaceRules.deriveServiceId(
            (_state.selectedServiceType ?? '').trim(),
          ),
          serviceName: _state.selectedServiceType,
          isActive: () => mounted,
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
      if (!mounted) return;
      setState(() => _checkingEntry = false);
    } catch (e, st) {
      debugPrint('[JobIntakeWizard] entry verification failed: $e\n$st');
      if (!mounted) return;
      setState(() {
        _checkingEntry = false;
        _entryBlocked = true;
        _entryBlockMessage = SuperTestActiveRunService.formReadyMissingMessage;
      });
    } finally {
      _entryCheckInFlight = false;
    }
  }

  void _retryEntryVerification() {
    if (_entryCheckInFlight) return;
    setState(() {
      _entryBlocked = false;
      _checkingEntry = true;
      _entryBlockMessage = null;
    });
    unawaited(_verifyEntryAvailability());
  }

  Future<CategoryAvailabilityInfo>
  _checkAvailabilityForCurrentLocation() async {
    final city = _state.city?.trim();
    final district = _state.district?.trim();
    final flowDecision = CustomerJobFlowContext.resolveFromIntake(_state);
    return _availabilityService.checkCategoryAvailability(
      categoryName: _state.categoryConfig.label,
      categoryId: _state.canonicalCategoryId,
      serviceName: _state.selectedServiceType,
      city: city,
      district: district,
      neighborhood: _state.neighborhood?.trim(),
      requiresDiscoveryOverride: flowDecision.requiresDiscovery,
    );
  }

  @override
  void dispose() {
    _draftAutosaveTimer?.cancel();
    _draftSavedIndicatorTimer?.cancel();
    _descriptionController.dispose();
    _floorController.dispose();
    super.dispose();
  }

  /// Debounced autosave of text/selection fields — scheduled from `build()`
  /// via a post-frame callback so every state mutation (already followed by
  /// `setState`) gets picked up without touching each individual mutation
  /// call site across this 1000+ line wizard. Media bytes are saved
  /// separately, only when they actually change (see the media step's
  /// `onChanged`) — re-writing IndexedDB blobs on every keystroke would be
  /// wasteful.
  void _scheduleDraftAutosave() {
    // The one stored draft belongs to an ordinary request.
    if (widget.fixedPriceOrder != null) return;
    _draftAutosaveTimer?.cancel();
    _draftAutosaveTimer = Timer(const Duration(milliseconds: 900), () async {
      if (!mounted) return;
      await JobDraftStorageService.save(_state.toDraftJson());
      // Surfaces the autosave that already runs silently — without this, a
      // customer has no way to know their progress survives a lost
      // connection or an accidental back-navigation (2026-10-26 red-team
      // finding: the resume banner fixed the *recovery* path, but nothing
      // told the customer mid-flow that there was anything to recover).
      if (!mounted) return;
      setState(() => _draftSavedIndicatorVisible = true);
      _draftSavedIndicatorTimer?.cancel();
      _draftSavedIndicatorTimer = Timer(const Duration(seconds: 2), () {
        if (!mounted) return;
        setState(() => _draftSavedIndicatorVisible = false);
      });
    });
  }

  Future<void> _persistMediaDraft(List<PendingJobMedia> items) async {
    if (widget.fixedPriceOrder != null) return;
    for (final media in items) {
      try {
        final bytes = await media.readBytes();
        await JobDraftMediaStore.save(media.id, bytes);
      } catch (e) {
        debugPrint(
          '[JobIntakeWizard] draft media save failed for ${media.id}: $e',
        );
      }
    }
  }

  /// Restores a previously-saved draft for this exact category (see
  /// `JobDraftStorageService.read`) — skipped when the screen was opened
  /// with an explicit Cleanza Rehber prefill (`initialServiceType`/
  /// `initialAnswers`), since that's a deliberate fresh session that should
  /// win over a stale draft.
  Future<void> _tryRestoreDraft() async {
    if (_draftRestoreAttempted) return;
    _draftRestoreAttempted = true;
    if ((widget.initialServiceType?.trim().isNotEmpty ?? false)) return;
    if (widget.fixedPriceOrder != null) return;

    final draft = await JobDraftStorageService.read(
      categoryName: widget.categoryName,
    );
    if (draft == null || !mounted) return;

    _state.applyDraftJson(draft);
    // The field shows the controller, the job takes the state: keep them equal.
    if (_state.description.isNotEmpty) {
      _descriptionController.text = _state.description;
    }
    // An explicit Halletsin entry wins over what an older draft stored.
    if (widget.startCleanzaManaged) _state.cleanzaManaged = true;

    final mediaRefs = JobIntakeState.draftMediaRefs(draft);
    if (mediaRefs.isNotEmpty) {
      final ids = mediaRefs.map((m) => m['id'] as String).toList();
      final stored = await JobDraftMediaStore.readAll(ids);
      final byId = {for (final s in stored) s.id: s.bytes};
      final restoredMedia = <PendingJobMedia>[];
      for (final ref in mediaRefs) {
        final bytes = byId[ref['id']];
        if (bytes == null) continue; // expired/missing — skip, don't crash
        restoredMedia.add(
          PendingJobMedia(
            id: ref['id'] as String,
            name: ref['name'] as String? ?? 'medya',
            isVideo: ref['isVideo'] as bool? ?? false,
            bytes: bytes,
            contentType: ref['contentType'] as String?,
            knownByteSize:
                (ref['knownByteSize'] as num?)?.toInt() ?? bytes.length,
            capturedAt: ref['capturedAt'] != null
                ? DateTime.tryParse(ref['capturedAt'] as String)
                : null,
          ),
        );
      }
      _state.pendingMedia = restoredMedia;
    }

    if (!mounted) return;
    setState(() {});
    if (kDebugMode) {
      debugPrint('[JobIntakeWizard] draft restored for ${widget.categoryName}');
    }
  }

  /// Called once the job is actually published — the whole point of the
  /// draft was to survive until this moment, so it must not linger after.
  Future<void> _clearDraft() async {
    if (widget.fixedPriceOrder != null) return;
    await JobDraftStorageService.clear();
    await JobDraftMediaStore.clear();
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
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => _scheduleDraftAutosave(),
    );
    if (!_checkingEntry &&
        !_entryBlocked &&
        _state.isSummaryStep &&
        !_summaryViewLogged) {
      _summaryViewLogged = true;
      AnalyticsService.instance.logJobSummaryViewed(
        category: _state.categoryConfig.label,
      );
    }
    if (_checkingEntry) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.customer,
          title: widget.categoryName,
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_entryBlocked) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.customer,
          title: widget.categoryName,
        ),
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _entryBlockMessage ??
                    CategoryAvailabilityInfo.normalUnavailableMessage,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 16,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 24),
              ElevatedButton(
                onPressed: _retryEntryVerification,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: Colors.black,
                ),
                child: const Text('Tekrar Dene'),
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: _leaveWizard,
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
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: _state.categoryConfig.label,
        onBack: _goBack,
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
                    child: KeyedSubtree(
                      key: ValueKey('wizard_step_${_state.stepIndex}'),
                      child: _buildStepBody(step),
                    ),
                  ),
                ),
              ),
            ),
            if (_transitionGuard.isLocked)
              LinearProgressIndicator(
                minHeight: 2,
                color: AppTheme.accentMustard,
                backgroundColor: AppTheme.surfaceOlive,
              ),
            CustomerFlowBottomBar(
              backgroundColor: AppTheme.surfaceOlive,
              child: step.kind == WizardStepKind.summary
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (_cachedSubmitPreviewError != null) ...[
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Text(
                              _cachedSubmitPreviewError!,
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
                                    widget.fixedPriceOrder != null
                                        ? 'Siparişi gönder'
                                        : CurrentActionFacade.customerRequestSubmit(
                                            workspace: 'customer',
                                          ).primaryLabelTr,
                                  ),
                          ),
                        ),
                      ],
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (_stepValidationError != null) ...[
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Text(
                              _stepValidationError!,
                              style: TextStyle(
                                color: Colors.red.shade200,
                                fontSize: 12,
                                height: 1.35,
                              ),
                            ),
                          ),
                        ],
                        CustomerFlowNavButtons(
                          primaryColor: AppTheme.accentMustard,
                          textColor: AppTheme.textCream,
                          nextEnabled: !_navBusy,
                          onBack: _goBack,
                          onNext: _goNext,
                          nextLabel: 'Devam Et',
                        ),
                      ],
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
          Row(
            children: [
              Text(
                'Adım ${_state.stepIndex + 1} / ${_state.totalSteps}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                  fontSize: 12,
                ),
              ),
              const SizedBox(width: 8),
              AnimatedOpacity(
                opacity: _draftSavedIndicatorVisible ? 1 : 0,
                duration: const Duration(milliseconds: 250),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.check_circle,
                      size: 12,
                      color: AppTheme.accentMustard,
                    ),
                    const SizedBox(width: 3),
                    Text(
                      'Kaydedildi',
                      style: TextStyle(
                        color: AppTheme.accentMustard,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            step.title,
            style: TextStyle(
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
          // Only on the very first screen, before the customer has invested
          // any effort — this is where "Doğrulanmış ustalar" needs to stop
          // being a slogan and become a real number, or not appear at all.
          // Real data only: never a placeholder/estimated count.
          if (step.kind == WizardStepKind.serviceType &&
              (widget.initialProviderCount ?? 0) > 0) ...[
            const SizedBox(height: 6),
            Row(
              children: [
                Icon(
                  Icons.verified_outlined,
                  size: 14,
                  color: AppTheme.accentMustard,
                ),
                const SizedBox(width: 5),
                Text(
                  'Bölgende şu an ${widget.initialProviderCount} usta aktif',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 8),
          LinearProgressIndicator(
            value: _state.progressFraction,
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
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            IntakeServiceTypePicker(
              serviceTypes: _state.categoryConfig.serviceTypes,
              selected: _state.selectedServiceType,
              pickerTitle: _state.categoryConfig.serviceTypePickerTitle,
              onSelected: (value) {
                if (!_state.commitServiceType(value)) return;
                setState(() {});
              },
            ),
            if (_state.isPestControl && _state.selectedServiceType == 'Diğer')
              IntakeQuestionField(
                key: const ValueKey('intake_q_pest_type_other'),
                question: PestControlIntakeSchema.questions.firstWhere(
                  (q) => q.id == 'pest_type_other',
                ),
                value: _state.answers['pest_type_other'],
                onChanged: (val) {
                  if (!_state.commitAnswer('pest_type_other', val)) return;
                  setState(() {});
                },
              ),
          ],
        );
      case WizardStepKind.detailsChunk:
        return Column(
          children: _state
              .visibleQuestionsForStep(step)
              .map(
                (q) => IntakeQuestionField(
                  key: ValueKey('intake_q_${q.id}'),
                  question: q,
                  value: _state.answers[q.id],
                  onChanged: (val) {
                    if (!_state.commitAnswer(q.id, val)) return;
                    setState(() {});
                  },
                ),
              )
              .toList(),
        );
      case WizardStepKind.media:
        return IntakeMediaStep(
          media: _state.pendingMedia,
          uploadProgress: _uploadProgress,
          onChanged: (items) {
            setState(() => _state.pendingMedia = items);
            unawaited(_persistMediaDraft(items));
          },
          onValidationChanged: (isValid) {
            if (_mediaValid != isValid) {
              setState(() => _mediaValid = isValid);
            }
          },
        );
      case WizardStepKind.locationAddress:
        return _buildAddressStep();
      case WizardStepKind.locationSite:
        return Column(
          children: [
            TextField(
              controller: _floorController,
              keyboardType: TextInputType.text,
              style: TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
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
        return IntakeSchedulingStep(
          isFixedPriceOrder: widget.fixedPriceOrder != null,
          urgency: _state.urgency,
          preferredDateType: _state.preferredDateType,
          preferredDate: _state.preferredDate,
          preferredTimeRange: _state.preferredTimeRange,
          alternativeDate: _state.alternativeDate,
          alternativeTimeRange: _state.alternativeTimeRange,
          onUrgencyChanged: (id) => setState(() => _state.urgency = id),
          onPreferredDateTypeChanged: (id) =>
              setState(() => _state.preferredDateType = id),
          onPreferredDateChanged: (date) =>
              setState(() => _state.preferredDate = date),
          onPreferredTimeRangeChanged: (id) =>
              setState(() => _state.preferredTimeRange = id),
          onAlternativeDateChanged: (date) =>
              setState(() => _state.alternativeDate = date),
          onAlternativeTimeRangeChanged: (id) =>
              setState(() => _state.alternativeTimeRange = id),
        );
      case WizardStepKind.description:
        return TextField(
          controller: _descriptionController,
          maxLines: 5,
          style: TextStyle(color: AppTheme.textCream),
          decoration: InputDecoration(
            hintText:
                step.helperText ??
                'Ustanın bilmesi gereken özel detayları yaz.',
            filled: true,
            fillColor: AppTheme.surfaceOlive,
          ),
          onChanged: (v) => _state.description = v,
        );
      case WizardStepKind.summary:
        final user = ref.read(currentUserModelProvider).value;
        final phoneVerified = user?.isPhoneVerified ?? false;
        _refreshSubmitPreviewError();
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
            title: Text(label, style: TextStyle(color: AppTheme.textCream)),
            trailing: selected
                ? Icon(Icons.check_circle, color: AppTheme.accentMustard)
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
      _selectedSavedAddressId = null;
      _state.city = normalized.city;
      _state.district = normalized.district;
      _state.neighborhood = normalized.neighborhood;
      _state.fullAddress = normalized.fullAddress;
    });
  }

  void _onSavedAddressSelected(AddressModel address) {
    setState(() {
      _selectedSavedAddressId = address.id;
      _state.city = address.city;
      _state.district = address.district;
      _state.neighborhood = address.neighborhood;
      _state.fullAddress = address.fullAddress;
    });
  }

  /// Adres adımı: varsayılan olarak profildeki kayıtlı adreslerden seçim
  /// sunar (müşterinin her talepte adresi yeniden yazması saçma — bkz.
  /// kullanıcı talebi); kayıtlı adres yoksa veya müşteri "Yeni Adres
  /// Ekle"ye basarsa mevcut manuel [StructuredAddressFields] formuna geçer.
  Widget _buildAddressStep() {
    if (!_useManualAddressForm) {
      return SavedAddressPicker(
        selectedAddressId: _selectedSavedAddressId,
        onAddressSelected: _onSavedAddressSelected,
        onAddNew: (hadSavedAddresses) => setState(() {
          _useManualAddressForm = true;
          _hasSavedAddressesToReturnTo = hadSavedAddresses;
        }),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        StructuredAddressFields(
          initialCity: _state.city,
          initialDistrict: _state.district,
          initialNeighborhood: _state.neighborhood,
          initialFullAddress: _state.fullAddress,
          onChanged: _onAddressSelectionChanged,
        ),
        if (_hasSavedAddressesToReturnTo) ...[
          const SizedBox(height: 8),
          TextButton(
            onPressed: () => setState(() => _useManualAddressForm = false),
            child: const Text('Kayıtlı adreslerimden seç'),
          ),
        ],
      ],
    );
  }

  void _syncControllers() {
    // Only copy non-empty controller text into the state. After a draft
    // restore the state holds the saved values but the text controllers are
    // empty — blindly copying them used to wipe the restored floor/description
    // (production finding 2026-10-03: "Bu bilgi ustanın doğru teklif..."
    // error after returning to a restored draft).
    final floorText = _floorController.text.trim();
    if (floorText.isNotEmpty) _state.floor = floorText;
    final descriptionText = _descriptionController.text.trim();
    if (descriptionText.isNotEmpty) _state.description = descriptionText;
    // Açıklama adımı kalktı; müşteri yazmadıysa cevaplardan türetilir.
    _state.ensureDescription();
  }

  void _leaveWizard() => leaveJobIntakeWizard(Navigator.of(context));

  void _goBack() {
    if (_transitionGuard.isLocked) return;
    if (_state.isFirstStep) {
      _leaveWizard();
      return;
    }
    final fromStep = _state.stepIndex;
    if (!_transitionGuard.tryBegin(fromStep: fromStep, direction: 'back')) {
      return;
    }
    setState(() {
      _state.stepIndex -= 1;
      _cachedSubmitPreviewError = null;
      _stepValidationError = null;
      _logDebug();
    });
    if (kDebugMode) {
      debugPrint('WIZARD_SELECTION_RESTORED step=${_state.stepIndex + 1}');
    }
    _transitionGuard.complete(toStep: _state.stepIndex);
  }

  void _goNext() {
    if (_transitionGuard.isLocked) return;
    _syncControllers();
    final error = _validateCurrentStep();
    if (error != null) {
      // The floating SnackBar is unreliable here (CustomerFlowBottomBar sits
      // in body, not Scaffold.bottomNavigationBar, so ScaffoldMessenger's
      // floating placement can render off the visible area). Show the error
      // inline next to the nav buttons too, so it is never silently lost —
      // matches the pattern already used for the summary step's submit error.
      showThemedSnackBar(context, error, type: FeedbackType.error);
      setState(() => _stepValidationError = error);
      return;
    }
    if (_state.isSummaryStep) return;

    // Auth is asked only once, at final submit (_submitJob) — misafir artık
    // İl/İlçe + adres dahil tüm adımları doldurabilir; üye ol/giriş ekranı
    // "Talebi Gönder"e kadar hiç gösterilmez (kullanıcı talebi, 2026-09-30).
    final fromStep = _state.stepIndex;
    if (!_transitionGuard.tryBegin(fromStep: fromStep, direction: 'next')) {
      return;
    }

    final stepKind = _state.currentStep.kind;
    // The order goes to one usta, who serves this district.
    if (stepKind == WizardStepKind.locationAddress &&
        widget.fixedPriceOrder == null) {
      unawaited(_goNextWithAvailabilityCheck(fromStep: fromStep));
      return;
    }

    setState(() {
      _state.stepIndex += 1;
      _cachedSubmitPreviewError = null;
      _stepValidationError = null;
      _logDebug();
    });
    _transitionGuard.complete(toStep: _state.stepIndex);
  }

  Future<void> _goNextWithAvailabilityCheck({required int fromStep}) async {
    final generation = _transitionGuard.generation;
    final availabilityGen = ++_availabilityGeneration;
    var advanced = false;
    try {
      _syncControllers();
      final availability = await _checkAvailabilityForCurrentLocation();
      if (!mounted ||
          availabilityGen != _availabilityGeneration ||
          _transitionGuard.isStaleAsync(
            generation: generation,
            expectedFromStep: fromStep,
            currentStep: _state.stepIndex,
          )) {
        return;
      }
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
        _cachedSubmitPreviewError = null;
        _stepValidationError = null;
        _logDebug();
      });
      advanced = true;
      _transitionGuard.complete(toStep: _state.stepIndex);
    } finally {
      if (!advanced) {
        _transitionGuard.release(reason: 'availability_aborted');
      }
    }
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

  void _refreshSubmitPreviewError() {
    if (!_state.isSummaryStep) {
      _cachedSubmitPreviewError = null;
      return;
    }
    _syncControllers();
    _cachedSubmitPreviewError = _state.validateForSubmit();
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
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      );
  }

  bool _shouldShowTechnicalSubmitDetails() => false;

  void _onCreateJobPressed() {
    if (_isSubmitting ||
        _isCheckingSubmit ||
        _activeSubmitOperationId != null) {
      return;
    }
    _activeSubmitOperationId =
        'submit-${DateTime.now().microsecondsSinceEpoch}';
    debugPrint('JOB_CREATE_BUTTON_TAPPED op=$_activeSubmitOperationId');
    if (_state.isPriceResearchOnly) {
      unawaited(_submitPriceResearch());
      return;
    }
    unawaited(_submitJob());
  }

  Future<void> _submitPriceResearch() async {
    if (_isSubmitting) return;
    _syncControllers();
    final validationError = _state.validateForSubmit();
    if (validationError != null) {
      _showSubmitError(validationError);
      return;
    }
    setState(() => _isSubmitting = true);
    try {
      final user = ref.read(currentUserModelProvider).value;
      final authUser = FirebaseAuth.instance.currentUser;
      final customerId = user?.uid ?? authUser?.uid;
      if (customerId == null || customerId.isEmpty) {
        _showSubmitError('Fiyat araştırması için oturum açmanız gerekiyor.');
        return;
      }

      final researchId = researchRefPlaceholder();
      List<Map<String, dynamic>> uploadedMedia = [];
      if (_state.pendingMedia.isNotEmpty) {
        final uploadService = JobMediaUploadService();
        final uploaded = await uploadService.uploadAll(
          customerId: customerId,
          jobId: researchId,
          files: _state.pendingMedia,
          onItemProgress: (index, itemProgress) {
            if (!mounted) return;
            setState(() {
              _uploadProgress =
                  (index + itemProgress) / _state.pendingMedia.length;
            });
          },
        );
        // uploadAll() returns Firestore-shaped maps (Timestamp values), meant
        // for direct Firestore writes. This path sends the result through a
        // Cloud Functions callable instead, whose argument payload must be
        // plain JSON — a Timestamp there throws before the request is even
        // sent, surfacing as a generic "kaydedilemedi" error. Convert to
        // callable-safe ISO strings here rather than changing the shared
        // Firestore-facing toFirestoreMap().
        uploadedMedia = uploaded
            .map((item) => _callableSafeMediaMap(item))
            .toList();
      }

      final result = await _priceResearch.submit(
        categoryId: _state.canonicalCategoryId,
        categoryName: _state.categoryConfig.label,
        serviceType: _state.selectedServiceType ?? '',
        serviceId: CategoryMarketplaceRules.deriveServiceId(
          (_state.selectedServiceType ?? '').trim(),
        ),
        description: _state.description.trim(),
        city: _state.city ?? '',
        district: _state.district ?? '',
        neighborhood: _state.neighborhood,
        fullAddress: _state.fullAddress,
        addressNote: _state.addressNote,
        urgency: _state.urgency,
        preferredDateType: _state.preferredDateType,
        preferredTimeRange: _state.preferredTimeRange,
        preferredDate: _state.preferredDate?.toIso8601String(),
        categoryAnswers: _state.buildAnswersPayload(),
        media: uploadedMedia,
        testRunId: user?.activeSuperTestRunId,
      );

      final requestId = result['requestId']?.toString() ?? '';
      if (requestId.isEmpty) {
        _showSubmitError(
          'Fiyat araştırması oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
        );
        return;
      }

      unawaited(_clearDraft());
      AnalyticsService.instance.logJobPublished(
        category: _state.categoryConfig.label,
      );
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'Fiyat araştırmanız oluşturuldu.',
        type: FeedbackType.success,
      );
      Navigator.of(context).pop();
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) =>
              CustomerPriceResearchDetailScreen(requestId: requestId),
        ),
      );
    } on JobMediaUploadException catch (e, st) {
      debugPrint('[PRICE_RESEARCH] media upload failed: $e\n$st');
      if (mounted) {
        _showSubmitError(
          e.displayMessage.isNotEmpty
              ? e.displayMessage
              : 'Fotoğraf/video yüklenemedi. Lütfen tekrar deneyin.',
        );
      }
    } on FirebaseFunctionsException catch (e, st) {
      debugPrint(
        '[PRICE_RESEARCH] callable failed: ${e.code} ${e.message}\n$st',
      );
      if (mounted) {
        _showSubmitError(_priceResearchSubmitError(e));
      }
    } catch (e, st) {
      debugPrint('[PRICE_RESEARCH] failed: $e\n$st');
      if (mounted) {
        _showSubmitError(
          'Fiyat araştırması kaydedilemedi. Lütfen bilgileri kontrol edip tekrar deneyin.',
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
          _uploadProgress = null;
          _activeSubmitOperationId = null;
        });
      } else {
        _activeSubmitOperationId = null;
      }
    }
  }

  String researchRefPlaceholder() =>
      'pr_${DateTime.now().millisecondsSinceEpoch}';

  /// Converts a `JobMedia.toFirestoreMap()` entry (which contains
  /// [Timestamp] values, valid for direct Firestore writes) into a plain,
  /// JSON-safe map suitable for a Cloud Functions callable payload.
  static Map<String, dynamic> _callableSafeMediaMap(
    Map<String, dynamic> firestoreMediaMap,
  ) {
    final map = Map<String, dynamic>.from(firestoreMediaMap);
    for (final key in ['uploadedAt', 'capturedAt']) {
      final value = map[key];
      if (value is Timestamp) {
        map[key] = value.toDate().toIso8601String();
      }
    }
    return map;
  }

  String _priceResearchSubmitError(FirebaseFunctionsException error) {
    switch (error.code) {
      case 'unauthenticated':
        return SafeUserError.unauthenticatedMessage();
      case 'invalid-argument':
        return 'Bilgiler eksik veya geçersiz. Lütfen kontrol edip tekrar deneyin.';
      case 'permission-denied':
        return 'Bu işlem için yetkiniz yok.';
      case 'failed-precondition':
        return 'Fiyat araştırması şu anda oluşturulamıyor. Lütfen tekrar deneyin.';
      case 'resource-exhausted':
        return 'Çok fazla deneme yaptınız. Lütfen bir süre sonra tekrar deneyin.';
      default:
        return 'Fiyat araştırması kaydedilemedi. Lütfen bilgileri kontrol edip tekrar deneyin.';
    }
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
        raw.startsWith('Aktif bir Super Test') ||
        raw.startsWith('Hizmet uygunluğu şu anda') ||
        raw.startsWith('Cleanza henüz bu bölgede')) {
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
    _logSubmitContext();

    var authUser = FirebaseAuth.instance.currentUser;
    var justAuthenticated = false;
    if (authUser == null) {
      // Never dead-end here — the customer may have filled all 11 steps
      // (real production incident, 2026-09-28: session was lost mid-flow
      // and this used to just show "oturum açmanız gerekiyor" and discard
      // their work). Recover inline with the same phone-OTP sheet the
      // guest quick-start uses, then retry this exact submission — nothing
      // they entered is lost.
      AnalyticsService.instance.logAuthGateViewed(context: 'job_submit');
      final verified = await PhoneVerificationSheet.show(
        context,
        title: 'Talebi gönderebilmek için telefonunuzu doğrulayın',
        subtitle:
            'Girdiğiniz bilgiler korunuyor, doğrulamadan hemen sonra devam edersiniz.',
        showGoogleOption: true,
        purpose: PhoneOtpService.customerRequestPurpose,
      );
      authUser = FirebaseAuth.instance.currentUser;
      if (!verified || authUser == null) {
        _activeSubmitOperationId = null;
        return;
      }
      justAuthenticated = true;
      final authMethod =
          authUser.providerData.any((p) => p.providerId == 'google.com')
          ? 'google'
          : 'phone';
      AnalyticsService.instance.logAuthMethodSelected(method: authMethod);
    }
    // Right after a fresh sign-in, currentUserModelProvider's Firestore
    // stream may not have delivered its first snapshot yet — the server
    // already wrote the profile (verifyPhoneOtp provisions it), so a brief
    // wait avoids a false "profil yüklenemedi" dead-end immediately after
    // the customer just verified.
    var user = ref.read(currentUserModelProvider).value;
    for (var attempt = 0; user == null && attempt < 10 && mounted; attempt++) {
      await Future<void>.delayed(const Duration(milliseconds: 250));
      user = ref.read(currentUserModelProvider).value;
    }
    if (user == null) {
      _showSubmitError(
        'İş talebi oluşturulamadı: Müşteri profili yüklenemedi.',
      );
      _activeSubmitOperationId = null;
      return;
    }

    // Yeni/eksik profilli müşteriye bir kez sor, mevcut tamamlanmış hesaba
    // asla tekrar sorma (bkz. AccountTypeChoiceSheet doc yorumu, 2026-09-28).
    final needsAccountType =
        (user.customerType == null || user.customerType!.trim().isEmpty) &&
        (justAuthenticated || user.profileCompleted != true);
    if (justAuthenticated) {
      final signupMethod =
          authUser.providerData.any((p) => p.providerId == 'google.com')
          ? 'google'
          : 'phone';
      if (needsAccountType) {
        AnalyticsService.instance.logCustomerSignupCompleted(
          method: signupMethod,
        );
        // The customer ad campaign optimises for Meta's CompleteRegistration.
        // The guest quick-start never went through the email/Google signup
        // that fires it, so ad conversions were invisible to Meta. This also
        // fires Firebase `sign_up`; both are consent-gated in AnalyticsService.
        unawaited(
          AnalyticsService.instance.logSignUp(signupMethod, role: 'customer'),
        );
      } else {
        AnalyticsService.instance.logCustomerLoginCompleted(
          method: signupMethod,
        );
      }
    }
    if (needsAccountType) {
      // Funnel simplification (2026-10-03): a customer who just verified
      // their phone in this flow is not asked "Bireysel / Kurumsal" — an
      // extra screen right before the job is created costs conversions from
      // ad traffic. They default to 'individual'; corporate onboarding stays
      // available from the account menu. Customers who were already signed
      // in with an incomplete profile still get the choice sheet.
      final choice = justAuthenticated
          ? 'individual'
          : await AccountTypeChoiceSheet.show(context);
      if (!mounted) return;
      if (choice == null) {
        _activeSubmitOperationId = null;
        return;
      }
      try {
        await ref
            .read(firestoreServiceProvider)
            .setCustomerType(uid: user.uid, customerType: choice);
      } catch (e) {
        debugPrint('[JobIntakeWizard] setCustomerType failed: $e');
      }
      if (choice == 'corporate') {
        if (!mounted) return;
        AnalyticsService.instance.logCorporateSignupStarted();
        await Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const CorporateOnboardingScreen()),
        );
        if (!mounted) return;
        AnalyticsService.instance.logCorporateSignupCompleted();
        ref.invalidate(currentUserModelProvider);
        user = ref.read(currentUserModelProvider).value ?? user;
      } else {
        user = user.copyWith(customerType: choice);
      }
    }

    final validationError = _state.validateForSubmit();
    if (validationError != null) {
      _logSubmitContext(validationError: validationError);
      _showSubmitError(validationError);
      _activeSubmitOperationId = null;
      return;
    }

    if (_state.isPriceResearchOnly) {
      await _submitPriceResearch();
      return;
    }

    final flowDecision = JobFlowDecisionService.resolve(
      categoryId: _state.canonicalCategoryId,
      categoryName: widget.categoryName,
      serviceId: CategoryMarketplaceRules.deriveServiceId(
        (_state.selectedServiceType ?? '').trim(),
      ),
      serviceName: _state.selectedServiceType,
      answers: _state.buildAnswersPayload(),
      physicalDiscoveryRequested: _state.physicalDiscoveryRequested,
    );
    if (flowDecision.requiresDiscovery && widget.fixedPriceOrder == null) {
      final confirmed = await DiscoveryPreCreateConfirm.show(
        context,
        decision: flowDecision,
        customerDeclinedDiscovery: _state.customerDeclinedDiscovery,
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
      'categoryId': _state.canonicalCategoryId,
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
      // Legal acceptance is complete — continue the same submit press.
    } else if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
      _showSubmitError('Hizmet talebi için gerekli sözleşmeleri kabul edin.');
      return;
    }

    // Last question before the job exists: offers, or Cleanza handles it.
    // Price-research requests never go to Cleanza handling.
    if (widget.fixedPriceOrder != null) {
      _state.cleanzaManaged = false;
      // The server takes an order only from a proven phone number.
      final phoneOk = await requireVerifiedPhoneBefore(
        context: context,
        ref: ref,
        user: user,
        debugPrefix: 'JOB_CREATE',
        explanation: 'Siparişi göndermek için telefon numaranızı doğrulayın.',
      );
      if (!mounted) return;
      if (!phoneOk) {
        _activeSubmitOperationId = null;
        return;
      }
    } else if (_state.isPriceResearchOnly) {
      _state.cleanzaManaged = false;
    } else if (_createdResult == null) {
      final managed = await CleanzaHandlingSheet.show(
        context,
        preselectManaged: _state.cleanzaManaged,
      );
      if (!mounted) return;
      if (managed == null) {
        _activeSubmitOperationId = null;
        return;
      }
      _state.cleanzaManaged = managed;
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
            categoryId: _state.canonicalCategoryId,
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

      final customerUid =
          ref.read(currentUserModelProvider).value?.uid ?? user.uid;
      if (customerUid.isNotEmpty) {
        ref.invalidate(customerJobsProvider(customerUid));
      }
      SuperTestSession.activeSuperTestParentJobId = result.jobId;
      final routing = ServiceRoutingEngine.resolve(
        categoryName: widget.categoryName,
        serviceName: _state.selectedServiceType,
      );
      final successMessage = widget.fixedPriceOrder != null
          ? 'Siparişiniz ustaya iletildi. Yanıtını size haber vereceğiz.'
          : result.requiresDiscovery
          ? DiscoveryFlowConstants.customerCreateMessage
          : 'İş talebiniz oluşturuldu. ${routing.fulfillmentModel.customerMessage}';
      unawaited(_clearDraft());
      AnalyticsService.instance.logJobPublished(
        category: _state.categoryConfig.label,
      );
      widget.onPublished?.call(result.jobId);
      if (!mounted) return;
      showThemedSnackBar(context, successMessage, type: FeedbackType.success);
      if (!mounted) return;
      Navigator.of(context).pop();
      if (!mounted) return;
      await WorkspaceShellScope.openOrPush<void>(
        context: context,
        title: 'Aktif İşim',
        selectDestinationId: 'active_job',
        embeddedPage: CustomerActiveFlowScreen(
          embedded: true,
          overrideJobId: result.jobId,
        ),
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
          _activeSubmitOperationId = null;
        });
      } else {
        _activeSubmitOperationId = null;
      }
    }
  }
}
