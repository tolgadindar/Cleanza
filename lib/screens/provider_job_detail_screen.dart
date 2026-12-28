import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:geolocator/geolocator.dart';
import '../core/jobs/job_display_formatter.dart';
import '../core/conduct/contextual_conduct_warning_banner.dart';
import '../core/conduct/contextual_warning_catalog.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/legal_prerequisite_gate.dart';
import '../core/marketplace/provider_job_privacy_view_model.dart';
import '../core/marketplace/job_address_privacy.dart';
import '../core/marketplace/category_evidence_checklist.dart';
import '../widgets/marketplace/authorized_address_navigation_card.dart';
import '../core/marketplace/job_lifecycle.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/errors/safe_user_error.dart';
import '../core/orchestration/current_action_resolver.dart';
import '../core/orchestration/current_action_result.dart';
import '../widgets/orchestration/current_action_directive_card.dart';
import '../core/marketplace/job_kind.dart';
import '../core/auth/auth_session_service.dart';
import '../core/payment/mock_payment_completion_policy.dart';
import '../core/payment/mock_payment_policy.dart';
import '../core/marketplace/provider_job_detail_ux.dart';
import '../core/marketplace/provider_job_matcher.dart';
import '../core/marketplace/provider_offer_eligibility.dart';
import '../core/marketplace/provider_permission_resolver.dart';
import '../core/marketplace/category_marketplace_rules.dart';
import '../core/super_test/super_test_eligible_child.dart';
import '../core/super_test/super_test_gate.dart';
import '../core/super_test/super_test_persona.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../utils/feedback_utils.dart';
import '../utils/string_utils.dart';
import '../widgets/phone_verification_gate.dart';
import '../widgets/marketplace/emergency_badge.dart';
import '../widgets/marketplace/job_status_chip.dart';
import '../widgets/marketplace/job_proof_media_capture.dart';
import '../widgets/messaging/platform_chat_entry_button.dart';
import '../widgets/provider/payout_readiness_gate.dart';
import '../widgets/provider/provider_no_show_dispute_banner.dart';
import '../widgets/provider/propose_change_order_button.dart';
import '../widgets/provider/correction_job_banner.dart';
import '../widgets/provider/customer_correction_request_banner.dart';
import '../widgets/provider/regulated_report_entry_button.dart';
import '../services/job_proof_media_service.dart';
import '../services/discovery_flow_service.dart';
import '../services/payment_verification_service.dart';
import '../services/provider_payment_release_service.dart';
import '../core/marketplace/discovery_flow_constants.dart';
import '../core/pricing/discovery_pricing.dart';
import '../core/pricing/tl_amount.dart';
import '../widgets/provider/job_media_thumbnail.dart';
import 'provider_discovery_active_screen.dart';
import 'contract_screen.dart';
import '../widgets/assistant/cleanza_assistant_launcher.dart';
import '../widgets/assistant/cleanza_assistant_role.dart';
import '../features/products/screens/seller_product_orders_screen.dart';

class ProviderJobDetailScreen extends ConsumerStatefulWidget {
  final String jobId;
  final bool activeJobMode;

  const ProviderJobDetailScreen({
    super.key,
    required this.jobId,
    this.activeJobMode = false,
  });

  @override
  ConsumerState<ProviderJobDetailScreen> createState() =>
      _ProviderJobDetailScreenState();
}

class _ProviderJobDetailScreenState
    extends ConsumerState<ProviderJobDetailScreen> {
  final TextEditingController _priceController = TextEditingController();
  final TextEditingController _noteController = TextEditingController();
  final TextEditingController _otpController = TextEditingController();
  bool _isSubmitting = false;
  bool _isUpdatingOffer = false;
  bool _isWithdrawingOffer = false;
  bool _isEditingOwnOffer = false;
  bool _isStageUpdating = false;
  bool _isReleaseRequesting = false;
  bool _isRequestingDiscovery = false;
  bool? _discoveryOperatorRequestSent;
  bool _discoveryOperatorRequestChecked = false;
  bool _discoveryOperatorRequestSubmitting = false;
  bool _isConfirmingOtp = false;
  String? _otpError;
  Timer? _locationUpdateTimer;
  bool _isSharingLocation = false;
  bool _beforeStartProofMet = false;
  bool _afterCompletionProofMet = false;

  UserModel? _effectiveProviderForOffer(UserModel? profile) {
    if (profile == null) return null;
    return SuperTestPersonaService.resolveActiveActor(profile);
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _redirectIfWrongSuperTestJob();
    });
  }

  Future<void> _redirectIfWrongSuperTestJob() async {
    final provider = ref.read(currentUserModelProvider).value;
    if (!SuperTestGate.isEligibleUser(provider)) return;
    final persona =
        SuperTestSession.activePersona ??
        SuperTestPersonaX.tryParse(provider?.activeTestPersona);
    if (persona != SuperTestPersona.providerNormal) return;

    final expected = await SuperTestEligibleChild.resolveId();
    if (!mounted || expected == null || expected.isEmpty) return;
    if (expected == widget.jobId) return;

    debugPrint(
      'SUPER_TEST_DETAIL_REDIRECT expectedChildJobId=$expected '
      'openedChildJobId=${widget.jobId} idsMatch=false',
    );
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => ProviderJobDetailScreen(
          key: ValueKey('super_test_child_$expected'),
          jobId: expected,
          activeJobMode: widget.activeJobMode,
        ),
      ),
    );
  }

  @override
  void dispose() {
    _stopLocationUpdates();
    _priceController.dispose();
    _noteController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  Future<bool> _ensureLocationPermission() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) return false;

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      return false;
    }
    return true;
  }

  Future<void> _sendLocationUpdate(String jobId, String providerId) async {
    final hasPermission = await _ensureLocationPermission();
    if (!hasPermission) return;

    try {
      final position = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
      );
      await ref
          .read(firestoreServiceProvider)
          .updateJobProviderLocation(
            jobId: jobId,
            providerId: providerId,
            lat: position.latitude,
            lng: position.longitude,
            heading: position.heading,
            speed: position.speed,
          );
    } catch (e) {
      debugPrint('Konum güncelleme hatası: $e');
    }
  }

  void _startLocationUpdates(String jobId, String providerId) {
    _isSharingLocation = true;
    _sendLocationUpdate(jobId, providerId);
    _locationUpdateTimer?.cancel();
    _locationUpdateTimer = Timer.periodic(
      const Duration(seconds: 20),
      (_) => _sendLocationUpdate(jobId, providerId),
    );
  }

  void _stopLocationUpdates() {
    _locationUpdateTimer?.cancel();
    _locationUpdateTimer = null;
    _isSharingLocation = false;
  }

  void _ensureLocationSharing(JobCard job) {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) return;

    final isAcceptedProvider = JobAddressPrivacy.isAcceptedProvider(
      job,
      currentUser.uid,
    );
    final resolvedStatus = JobStatusMapper.resolveStatus(job);
    final lifecycleAllowsShare =
        resolvedStatus == JobStatusValue.providerOnTheWay ||
        resolvedStatus == JobStatusValue.workStarted ||
        job.status == JobStatus.active ||
        job.status == JobStatus.inProgress;

    if (isAcceptedProvider && lifecycleAllowsShare && !_isSharingLocation) {
      _startLocationUpdates(job.id, currentUser.uid);
    } else if (!isAcceptedProvider && _isSharingLocation) {
      _stopLocationUpdates();
    }
  }

  Future<void> _handleLifecycleAction(JobCard job) async {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) return;

    if (!_canAdvanceLifecycle(job)) {
      showThemedSnackBar(
        context,
        'Bu adımı geçmek için fotoğraf/video zorunludur.',
        type: FeedbackType.warning,
      );
      return;
    }

    setState(() => _isStageUpdating = true);
    try {
      final target = JobLifecycle.providerActionTargetStatus(
        job.firestoreStatus,
        job: job,
      );
      if (target == JobStatusValue.workCompleted) {
        MockPaymentCompletionPolicy.log(
          'JOB_COMPLETE_CLICKED jobId=${job.id} via=providerLifecycle',
        );
        MockPaymentCompletionPolicy.log(
          'JOB_COMPLETE_JOB_BEFORE status=${job.firestoreStatus}',
        );
        MockPaymentCompletionPolicy.log(
          'JOB_COMPLETE_PAYMENT_STATUS=${job.paymentStatus.name}',
        );
        MockPaymentCompletionPolicy.log(
          'JOB_COMPLETE_IS_MOCK_PAYMENT=${MockPaymentCompletionPolicy.isMockPaymentJob(job)}',
        );
      }

      double? lat;
      double? lng;
      if (JobLifecycle.providerActionTargetStatus(
            job.firestoreStatus,
            job: job,
          ) ==
          JobStatusValue.providerOnTheWay) {
        final hasPermission = await _ensureLocationPermission();
        if (hasPermission) {
          final position = await Geolocator.getCurrentPosition();
          lat = position.latitude;
          lng = position.longitude;
        }
      }

      await ref
          .read(firestoreServiceProvider)
          .advanceJobLifecycle(
            jobId: job.id,
            providerId: currentUser.uid,
            etaMinutes: 30,
            lat: lat,
            lng: lng,
          );

      if (!mounted) return;
      showThemedSnackBar(
        context,
        'Durum güncellendi',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        ),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _isStageUpdating = false);
    }
  }

  String? _scheduleBidWarning({
    required JobCard job,
    required String providerId,
  }) {
    final target = job.scheduledDate;
    if (target == null || !target.isAfter(DateTime.now())) return null;

    final activeJobs =
        ref.read(providerJobsProvider(providerId)).valueOrNull ?? [];
    const window = Duration(hours: 3);
    for (final other in activeJobs) {
      if (other.id == job.id) continue;
      final otherDate = other.scheduledDate;
      if (otherDate == null) continue;
      final startA = target.subtract(window);
      final endA = target.add(window);
      final startB = otherDate.subtract(window);
      final endB = otherDate.add(window);
      final overlaps = startA.isBefore(endB) && startB.isBefore(endA);
      if (overlaps) {
        return 'Planlanan tarih mevcut iş programınızla çakışıyor olabilir. '
            'Teklif verebilirsiniz; kabul aşamasında sistem çakışmayı reddeder.';
      }
    }

    if (target.isAfter(DateTime.now().add(const Duration(days: 1)))) {
      return 'Gelecek tarihli işe teklif veriyorsunuz. Kabul sırasında seyahat ve kapasite tekrar doğrulanır.';
    }
    return null;
  }

  Future<void> _submitOffer() async {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) {
      showThemedSnackBar(
        context,
        'Giriş yapmalısınız',
        type: FeedbackType.error,
      );
      return;
    }

    final provider = _effectiveProviderForOffer(
      ref.read(currentUserModelProvider).value,
    );
    final job = ref.read(jobByIdProvider(widget.jobId)).value;
    if (provider == null || job == null) {
      showThemedSnackBar(
        context,
        'Profil veya iş bilgisi yüklenemedi',
        type: FeedbackType.error,
      );
      return;
    }

    final eligibility = ProviderOfferEligibility.evaluate(
      provider: provider,
      job: job,
    );
    if (!eligibility.allowed) {
      showThemedSnackBar(
        context,
        eligibility.userMessage ?? 'Bu iş için teklif veremezsiniz.',
        type: FeedbackType.warning,
      );
      return;
    }

    final legalOutcome = await LegalPrerequisiteGate.satisfy(
      context,
      ref,
      actionKey: LegalProtectedAction.providerOfferSubmit,
      personaRole: 'provider',
      workspace: 'provider',
      scope: {'jobId': widget.jobId},
      placeholderData: {
        'provider.fullName': provider.legalFullName,
        'offer.customerTotal': _priceController.text.trim(),
        'workPackage.title': job.title,
      },
    );
    if (!mounted) return;
    if (legalOutcome == LegalGateOutcome.justAccepted) {
      LegalPrerequisiteGate.showAcceptedSnackBar(context);
      return;
    }
    if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
      showThemedSnackBar(
        context,
        'Teklif göndermek için gerekli sözleşmeleri kabul edin.',
        type: FeedbackType.warning,
      );
      return;
    }

    final priceText = _priceController.text.trim();
    if (priceText.isEmpty) {
      showThemedSnackBar(
        context,
        'Lütfen fiyat giriniz',
        type: FeedbackType.error,
      );
      return;
    }

    final price = parseTlAmount(priceText);
    if (price == null || price <= 0) {
      showThemedSnackBar(
        context,
        'Geçerli bir fiyat giriniz',
        type: FeedbackType.error,
      );
      return;
    }

    final phoneOk = await requireVerifiedPhoneBefore(
      context: context,
      ref: ref,
      user: provider,
      debugPrefix: 'OfferSubmit',
      candidatePhone: provider.phoneNumber,
    );
    if (!phoneOk || !mounted) return;

    // Customer can only pay a usta with a payout profile on file - ask once,
    // here, instead of letting the accepted offer hit a payment dead end.
    final payoutOk = await PayoutReadinessGate.ensure(context);
    if (!payoutOk || !mounted) return;

    final scheduleWarning = _scheduleBidWarning(
      job: job,
      providerId: currentUser.uid,
    );
    if (scheduleWarning != null && mounted) {
      showThemedSnackBar(context, scheduleWarning, type: FeedbackType.warning);
    }

    debugPrint('[OfferSubmit] submittingOffer=true');

    setState(() {
      _isSubmitting = true;
    });

    try {
      final firestoreService = ref.read(firestoreServiceProvider);
      await firestoreService.submitOffer(
        jobId: widget.jobId,
        providerId: currentUser.uid,
        price: price,
        note: _noteController.text.trim().isEmpty
            ? null
            : _noteController.text.trim(),
      );

      ref.invalidate(jobOffersProvider(widget.jobId));
      ref.invalidate(
        providerPendingOfferProvider(
          ProviderJobOfferKey(jobId: widget.jobId, providerId: currentUser.uid),
        ),
      );
      ref.invalidate(providerOffersProvider(currentUser.uid));

      if (mounted) {
        showThemedSnackBar(
          context,
          'Teklifiniz müşteriye gönderildi.',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        final raw = e.toString().replaceFirst('Exception: ', '');
        var message = 'Teklif gönderilemedi. Lütfen tekrar deneyin.';
        if (raw.contains('akış kimliği eksik') || raw.contains('testRunId')) {
          message =
              'Bu test işinin akış kimliği eksik. Test işini onarın ve tekrar deneyin.';
        } else if (raw.contains('Zorunlu eğitim tamamlanmamış')) {
          message =
              'Bu kategoride teklif verebilmek için Cleanza Akademi\'deki '
              'zorunlu eğitimi tamamlamanız gerekiyor. Üstteki Akademi '
              'simgesinden devam edebilirsiniz.';
        } else if (raw.contains('bekleyen bir teklif')) {
          message = raw;
        } else if (raw.contains('teklif veremezsiniz') ||
            raw.contains('Teklif gönderilemedi')) {
          // Keep user-facing known messages; hide raw Firestore codes.
          if (!raw.contains('cloud_firestore') &&
              !raw.contains('invalid-argument') &&
              !raw.contains('arrayUnion')) {
            message = raw.startsWith('Teklif')
                ? raw
                : 'Teklif gönderilemedi. Lütfen tekrar deneyin.';
          }
        }
        if (MockPaymentPolicy.isLocalhostOrDebug()) {
          final child = ref.read(jobByIdProvider(widget.jobId)).value;
          message =
              '$message\n\n[debug]\n'
              'error: $raw\n'
              'activeSuperTestRunId: ${SuperTestSession.activeSuperTestRunId}\n'
              'child.testRunId: ${child?.testRunId}\n'
              'childJobId: ${widget.jobId}';
        }
        showThemedSnackBar(context, message, type: FeedbackType.error);
      }
    } finally {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
        });
      }
    }
  }

  Future<void> _updateOffer(String offerId) async {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) return;

    final priceText = _priceController.text.trim();
    final price = parseTlAmount(priceText);
    if (price == null || price <= 0) {
      showThemedSnackBar(
        context,
        'Geçerli bir fiyat giriniz',
        type: FeedbackType.error,
      );
      return;
    }

    setState(() => _isUpdatingOffer = true);
    try {
      await ref
          .read(firestoreServiceProvider)
          .updateProviderOffer(
            offerId: offerId,
            providerId: currentUser.uid,
            newPrice: price,
            note: _noteController.text.trim().isEmpty
                ? null
                : _noteController.text.trim(),
          );
      ref.invalidate(jobOffersProvider(widget.jobId));
      ref.invalidate(
        providerPendingOfferProvider(
          ProviderJobOfferKey(jobId: widget.jobId, providerId: currentUser.uid),
        ),
      );
      if (mounted) {
        setState(() => _isEditingOwnOffer = false);
        showThemedSnackBar(
          context,
          'Teklifiniz güncellendi',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        final raw = e.toString().replaceFirst('Exception: ', '');
        var message = 'Teklif gönderilemedi. Lütfen tekrar deneyin.';
        if (!raw.contains('cloud_firestore') &&
            !raw.contains('arrayUnion') &&
            !raw.contains('invalid-argument')) {
          message = raw;
        }
        if (MockPaymentPolicy.isLocalhostOrDebug()) {
          message = '$message\n\n[debug]\nerror: $raw';
        }
        showThemedSnackBar(context, message, type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _isUpdatingOffer = false);
    }
  }

  Future<void> _withdrawOffer(String offerId, String jobId) async {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) return;

    setState(() => _isWithdrawingOffer = true);
    try {
      await ref
          .read(firestoreServiceProvider)
          .withdrawProviderOffer(jobId: jobId, providerId: currentUser.uid);
      if (mounted) {
        showThemedSnackBar(
          context,
          'Teklifiniz geri çekildi',
          type: FeedbackType.success,
        );
        _priceController.clear();
        _noteController.clear();
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Teklif geri çekilemedi: $e',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _isWithdrawingOffer = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final jobAsync = ref.watch(jobByIdProvider(widget.jobId));

    return jobAsync.when(
      data: (job) {
        if (job == null) {
          return Scaffold(
            appBar: const CleanzaWorkspaceAppBar(
              workspace: WorkspaceKind.provider,
              title: 'İş Bulunamadı',
            ),
            body: Center(child: Text('İş bulunamadı')),
          );
        }
        // Ürün + montaj siparişinin kendi satıcı ekranı var.
        if (job.isProductInstallOrder) {
          return SellerProductOrderDetailScreen(jobId: job.id);
        }
        return _buildJobDetail(context, ref, job);
      },
      loading: () => Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: AppTheme.textCream),
        ),
      ),
      error: (err, stack) => Scaffold(
        appBar: const CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.provider,
          title: 'Hata',
        ),
        body: Center(child: Text('Hata: $err')),
      ),
    );
  }

  Widget _buildJobDetail(BuildContext context, WidgetRef ref, JobCard job) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final workflow = job.workflow;
      final beforeMet = _evidenceStageMet(
        completed: workflow?.beforeMediaCompleted == true,
        media: workflow?.beforeMedia ?? const [],
        requiredLabels: CategoryEvidenceChecklist.before(job.category),
      );
      final afterMet = _evidenceStageMet(
        completed: workflow?.afterMediaCompleted == true,
        media: workflow?.afterMedia ?? const [],
        requiredLabels: CategoryEvidenceChecklist.after(job.category),
      );
      if (_beforeStartProofMet != beforeMet ||
          _afterCompletionProofMet != afterMet) {
        setState(() {
          _beforeStartProofMet = beforeMet;
          _afterCompletionProofMet = afterMet;
        });
      }
      _ensureLocationSharing(job);
    });
    final rawProvider = ref.watch(currentUserModelProvider).value;
    final provider = _effectiveProviderForOffer(rawProvider);
    final eligibility = provider == null
        ? null
        : ProviderOfferEligibility.evaluate(provider: provider, job: job);
    final canSubmitOffer =
        eligibility?.allowed == true &&
        (job.isOpenForOffers ||
            ProviderJobDetailUx.showsProviderOfferPanel(job, provider));
    final canProposeDiscovery =
        provider != null &&
        ProviderPermissionResolver.canProposeDiscovery(provider);
    final isEmergency = JobKind.isEmergency(job);
    final showOfferPanel = ProviderJobDetailUx.showsProviderOfferPanel(
      job,
      provider,
    );
    final hasOwnPendingOffer = provider == null
        ? false
        : ref
                  .watch(
                    providerPendingOfferProvider(
                      ProviderJobOfferKey(
                        jobId: job.id,
                        providerId: provider.uid,
                      ),
                    ),
                  )
                  .valueOrNull !=
              null;
    final assignedToCurrentProvider =
        provider != null &&
        JobAddressPrivacy.isAcceptedProvider(job, provider.uid);
    final workflowUnlocked = MockPaymentPolicy.providerWorkflowUnlocked(job);
    final showPaymentStage = assignedToCurrentProvider && workflowUnlocked;
    final offerBlockedMessage = provider == null
        ? null
        : ProviderJobDetailUx.offerBlockedMessage(provider, job);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: widget.activeJobMode ? 'Aktif İş' : 'İş Detayı',
        showBack: !widget.activeJobMode,
      ),
      body: CleanzaAssistantOverlay(
        role: CleanzaAssistantRole.provider,
        jobId: widget.jobId,
        bottomOffset: MediaQuery.paddingOf(context).bottom + 16,
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 900;
            final mainContent = _buildMainContent(
              context,
              ref,
              job,
              providerUid: provider?.uid,
              isEmergency: isEmergency,
              showPaymentStage: showPaymentStage,
              showLifecycleActions:
                  assignedToCurrentProvider && workflowUnlocked,
              assignedToCurrentProvider: assignedToCurrentProvider,
              workflowUnlocked: workflowUnlocked,
            );
            final isDiscoveryOperatorTask =
                (provider?.isDiscoveryOperatorRole ?? false) &&
                DiscoveryFlowService.isDiscoveryJob(job);
            final offerPanel = isDiscoveryOperatorTask
                ? _buildDiscoveryOperatorPanel(context, job, provider!)
                : (showOfferPanel
                      ? _buildOfferPanel(
                          context,
                          ref,
                          job,
                          providerId: provider?.uid,
                          canProposeDiscovery: canProposeDiscovery,
                          enabled: canSubmitOffer,
                          blockedMessage: canSubmitOffer
                              ? null
                              : offerBlockedMessage,
                        )
                      : _buildOfferBlocked(context, provider, job));

            if (wide) {
              return SingleChildScrollView(
                padding: const EdgeInsets.all(20),
                child: Align(
                  alignment: Alignment.topCenter,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 1100),
                    child: hasOwnPendingOffer
                        ? Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              mainContent,
                              const SizedBox(height: 20),
                              offerPanel,
                            ],
                          )
                        : Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(child: mainContent),
                              const SizedBox(width: 16),
                              SizedBox(width: 360, child: offerPanel),
                            ],
                          ),
                  ),
                ),
              );
            }

            return SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [mainContent, const SizedBox(height: 16), offerPanel],
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildMainContent(
    BuildContext context,
    WidgetRef ref,
    JobCard job, {
    required String? providerUid,
    required bool isEmergency,
    required bool showPaymentStage,
    required bool showLifecycleActions,
    required bool assignedToCurrentProvider,
    required bool workflowUnlocked,
  }) {
    final textTheme = Theme.of(context).textTheme;
    final privacy = ProviderJobPrivacyViewModel.forJob(
      job,
      currentProviderId: providerUid,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          ProviderJobDetailUx.detailTitle(job),
          style: textTheme.titleLarge?.copyWith(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            _detailChip(
              Icons.location_on_outlined,
              privacy.locationChipLabel(viewerUid: providerUid),
            ),
            if (isEmergency)
              const EmergencyBadge(showSla: true)
            else
              _detailChip(Icons.event, ProviderJobDetailUx.plannedChipLabel),
            JobStatusChip(job: job, compact: true),
            if (job.resolvedMediaCount > 0)
              _detailChip(
                Icons.photo_library_outlined,
                '${job.resolvedMediaCount} foto/video',
              ),
          ],
        ),
        if (ProviderJobDetailUx.shouldShowEmergencyInfoBox(job)) ...[
          const SizedBox(height: 10),
          _infoBanner(ProviderJobDetailUx.emergencyInfoBox),
        ],
        const SizedBox(height: 14),
        if (!(widget.activeJobMode && workflowUnlocked))
          _buildLocationPrivacySection(ref, privacy),
        if (assignedToCurrentProvider && !workflowUnlocked) ...[
          const SizedBox(height: 12),
          _infoBanner(
            'Ödeme tamamlanınca tam adres, telefon ve iş akışı adımları açılır.',
          ),
        ],
        if (showLifecycleActions) ...[
          const SizedBox(height: 12),
          if (widget.activeJobMode)
            Builder(
              builder: (context) {
                final directive = JobLifecycle.providerPrimaryDirective(
                  job,
                  viewerUid: providerUid,
                  assignmentActive:
                      assignedToCurrentProvider && workflowUnlocked,
                  hasBeforeEvidence: _beforeStartProofMet,
                  hasAfterEvidence: _afterCompletionProofMet,
                );
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    CurrentActionDirectiveCard(
                      result: directive,
                      showSecondaryUtilities: false,
                      onPrimaryAction:
                          directive.isExecutable &&
                              _canAdvanceLifecycle(job) &&
                              !_isStageUpdating
                          ? () => _handleLifecycleAction(job)
                          : null,
                      busy: _isStageUpdating,
                      addressNavigation:
                          directive.addressAccess ==
                              AddressAccessClassification.fullAuthorized
                          ? AuthorizedAddressNavigationCard(
                              job: job,
                              viewerUid: providerUid,
                              title: 'Müşteri ve Adres',
                              showPhone: true,
                              showNavigationActions: true,
                            )
                          : null,
                    ),
                    if (assignedToCurrentProvider && workflowUnlocked) ...[
                      PlatformChatEntryButton(
                        otherUserId: job.customerId,
                        otherUserLabel: 'Müşteri',
                        jobId: job.id,
                      ),
                      ProviderNoShowDisputeBanner(
                        jobId: job.id,
                        providerId: providerUid ?? '',
                      ),
                      CorrectionJobBanner(
                        jobId: job.id,
                        providerId: providerUid ?? '',
                      ),
                      CustomerCorrectionRequestBanner(jobId: job.id),
                      RegulatedReportEntryButton(job: job),
                      _collapsibleSection(
                        title: 'Diğer işlemler',
                        children: [
                          ProposeChangeOrderButton(job: job),
                          _contractLink(context),
                        ],
                      ),
                    ],
                    if (_beforeStartProofMet ||
                        JobStatusMapper.resolveStatus(job) ==
                            JobStatusValue.providerOnTheWay ||
                        JobStatusMapper.resolveStatus(job) ==
                            JobStatusValue.workStarted ||
                        JobStatusMapper.resolveStatus(job) ==
                            JobStatusValue.correctionRequired) ...[
                      const SizedBox(height: 12),
                      _buildProofMediaSection(job),
                    ],
                    if (JobStatusMapper.resolveStatus(job) ==
                            JobStatusValue.otpPending ||
                        JobStatusMapper.resolveStatus(job) ==
                            JobStatusValue.workCompleted) ...[
                      const SizedBox(height: 12),
                      _buildOtpConfirmSection(job) ?? const SizedBox.shrink(),
                    ],
                  ],
                );
              },
            )
          else ...[
            _buildProofMediaSection(job),
            const SizedBox(height: 12),
            _buildLifecycleActions(job),
            if (assignedToCurrentProvider && workflowUnlocked) ...[
              PlatformChatEntryButton(
                otherUserId: job.customerId,
                otherUserLabel: 'Müşteri',
                jobId: job.id,
              ),
              ProviderNoShowDisputeBanner(
                jobId: job.id,
                providerId: providerUid ?? '',
              ),
            ],
          ],
        ],
        const SizedBox(height: 16),
        Text(
          'Fotoğraf / Video',
          style: textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.bold,
            color: AppTheme.textCream,
          ),
        ),
        const SizedBox(height: 10),
        JobResolvedMediaGallery(job: job),
        const SizedBox(height: 18),
        Text(
          'Açıklama',
          style: textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.bold,
            color: AppTheme.textCream,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          cleanDescription(job.description),
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.9),
            height: 1.5,
          ),
        ),
        const SizedBox(height: 18),
        if (widget.activeJobMode)
          _collapsibleSection(
            title: 'İş detayları',
            children: [
              _buildIntakeDetails(
                context,
                job,
                providerUid: providerUid,
                showHeading: false,
              ),
            ],
          )
        else
          _buildIntakeDetails(context, job, providerUid: providerUid),
        if (job.isProject) ...[
          const SizedBox(height: 16),
          _buildProjectInfo(context, job),
        ],
        // Active-job view: address, phone and maps already sit in the card
        // under the main action, and "payment received" is the status chip
        // above - the second customer card and the payment block only repeated
        // that (and offered a second, confusing "finish" button).
        if (!(widget.activeJobMode && workflowUnlocked)) ...[
          const SizedBox(height: 18),
          _buildCustomerSection(ref, privacy),
        ],
        if (showPaymentStage &&
            !(widget.activeJobMode &&
                job.paymentStage == PaymentStage.inProgress)) ...[
          const SizedBox(height: 16),
          _buildPaymentStage(context, job, _paymentColor(job.paymentStage)),
          const SizedBox(height: 12),
          _buildProviderPaymentActions(context, ref, job),
        ],
        if (!widget.activeJobMode) ...[
          const SizedBox(height: 8),
          Align(alignment: Alignment.centerLeft, child: _contractLink(context)),
        ],
      ],
    );
  }

  Widget _contractLink(BuildContext context) {
    return TextButton.icon(
      onPressed: () {
        Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => const ContractScreen()),
        );
      },
      icon: Icon(Icons.description_outlined, color: AppTheme.accentMustard),
      label: Text(
        'Sözleşme / Haklar',
        style: TextStyle(color: AppTheme.accentMustard),
      ),
    );
  }

  /// Collapsed-by-default block so secondary information does not crowd the
  /// one thing the usta has to do next.
  Widget _collapsibleSection({
    required String title,
    required List<Widget> children,
  }) {
    return Theme(
      data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
      child: ExpansionTile(
        tilePadding: EdgeInsets.zero,
        childrenPadding: EdgeInsets.zero,
        iconColor: AppTheme.accentMustard,
        collapsedIconColor: AppTheme.accentMustard,
        expandedCrossAxisAlignment: CrossAxisAlignment.start,
        title: Text(
          title,
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.bold,
            fontSize: 16,
          ),
        ),
        children: children,
      ),
    );
  }

  Widget _buildLocationPrivacySection(
    WidgetRef ref,
    ProviderJobPrivacyViewModel privacy,
  ) {
    // Canonical address UI lives in [_buildCustomerSection].
    return const SizedBox.shrink();
  }

  /// Checklist-aware evidence completeness: when a category has a defined
  /// required-shot checklist, every label must be present — a single
  /// generic photo (or the legacy beforeMediaCompleted OR-fallback) is not
  /// enough. Mirrors evaluateEvidenceComplete in phase10_closure.ts.
  bool _evidenceStageMet({
    required bool completed,
    required List<dynamic> media,
    required List<String> requiredLabels,
  }) {
    if (requiredLabels.isEmpty) {
      return completed || media.isNotEmpty;
    }
    final present = media
        .map((e) => e.label as String?)
        .whereType<String>()
        .toSet();
    return requiredLabels.every(present.contains);
  }

  bool _canAdvanceLifecycle(JobCard job) {
    final status = JobStatusMapper.resolveStatus(job);
    final workflow = job.workflow;
    final beforeMet =
        _beforeStartProofMet ||
        _evidenceStageMet(
          completed: workflow?.beforeMediaCompleted == true,
          media: workflow?.beforeMedia ?? const [],
          requiredLabels: CategoryEvidenceChecklist.before(job.category),
        );
    final afterMet =
        _afterCompletionProofMet ||
        _evidenceStageMet(
          completed: workflow?.afterMediaCompleted == true,
          media: workflow?.afterMedia ?? const [],
          requiredLabels: CategoryEvidenceChecklist.after(job.category),
        );

    // Phase 05: before evidence after Başladım; after evidence before Bitirdim.
    if (status == JobStatusValue.workStarted && (!beforeMet || !afterMet)) {
      return false;
    }
    return true;
  }

  String? _lifecycleDisabledReason(JobCard job) {
    if (_canAdvanceLifecycle(job)) return null;
    final status = JobStatusMapper.resolveStatus(job);
    if (status == JobStatusValue.workStarted) {
      final workflow = job.workflow;
      final beforeMet =
          _beforeStartProofMet ||
          _evidenceStageMet(
            completed: workflow?.beforeMediaCompleted == true,
            media: workflow?.beforeMedia ?? const [],
            requiredLabels: CategoryEvidenceChecklist.before(job.category),
          );
      if (!beforeMet) return 'Önce başlangıç (before) foto/video yükleyin.';
      return 'Önce bitiş (after) foto/video yükleyin.';
    }
    return 'Bu adımı geçmek için gerekli kanıt yüklenmeli.';
  }

  Widget _buildProofMediaSection(JobCard job) {
    final status = JobStatusMapper.resolveStatus(job);
    // Phase 05: başlangıç kanıtı after Başladım; bitiş kanıtı before Bitirdim.
    if (status == JobStatusValue.workStarted) {
      final workflow = job.workflow;
      final beforeMet =
          _beforeStartProofMet ||
          _evidenceStageMet(
            completed: workflow?.beforeMediaCompleted == true,
            media: workflow?.beforeMedia ?? const [],
            requiredLabels: CategoryEvidenceChecklist.before(job.category),
          );
      if (!beforeMet) {
        return JobProofMediaCapture(
          jobId: job.id,
          stage: JobProofMediaStage.beforeStart,
          required: true,
          requiredLabels: CategoryEvidenceChecklist.before(job.category),
          onRequirementMetChanged: (met) {
            if (_beforeStartProofMet != met) {
              setState(() => _beforeStartProofMet = met);
            }
          },
        );
      }
      return JobProofMediaCapture(
        jobId: job.id,
        stage: JobProofMediaStage.afterCompletion,
        required: true,
        requiredLabels: CategoryEvidenceChecklist.after(job.category),
        onRequirementMetChanged: (met) {
          if (_afterCompletionProofMet != met) {
            setState(() => _afterCompletionProofMet = met);
          }
        },
      );
    }
    return const SizedBox.shrink();
  }

  Widget? _buildOtpConfirmSection(JobCard job) {
    final status = JobStatusMapper.resolveStatus(job);
    if (status != JobStatusValue.otpPending) return null;

    final showTestHelper =
        MockPaymentPolicy.isLocalhostOrDebug() ||
        MockPaymentCompletionPolicy.isMockPaymentJob(job);

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.45),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.45),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Müşteri Onay Kodu',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w800,
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Müşteriden aldığınız 6 haneli kodu girin.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontSize: 13,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _otpController,
            keyboardType: TextInputType.number,
            maxLength: 6,
            enabled: !_isConfirmingOtp,
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 20,
              letterSpacing: 6,
              fontWeight: FontWeight.w700,
            ),
            decoration: InputDecoration(
              counterText: '',
              hintText: '______',
              hintStyle: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.4),
              ),
              errorText: _otpError,
              filled: true,
              fillColor: AppTheme.surfaceOlive,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide(
                  color: AppTheme.secondaryGrey.withValues(alpha: 0.45),
                ),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.all(Radius.circular(10)),
                borderSide: BorderSide(
                  color: AppTheme.accentMustard,
                  width: 1.5,
                ),
              ),
            ),
            onChanged: (_) {
              if (_otpError != null) {
                setState(() => _otpError = null);
              }
            },
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: _isConfirmingOtp ? null : () => _handleConfirmOtp(job),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
                padding: const EdgeInsets.symmetric(vertical: 15),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              child: _isConfirmingOtp
                  ? SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: AppTheme.backgroundOlive,
                      ),
                    )
                  : const Text(
                      'Kodu Onayla',
                      style: TextStyle(fontWeight: FontWeight.bold),
                    ),
            ),
          ),
          if (showTestHelper) ...[
            const SizedBox(height: 10),
            Text(
              'Test OTP: 123456',
              style: TextStyle(
                color: AppTheme.accentMustard.withValues(alpha: 0.9),
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _handleConfirmOtp(JobCard job) async {
    final otp = _otpController.text.trim();
    if (otp.length != 6) {
      setState(() => _otpError = 'Onay kodu 6 haneli olmalı.');
      return;
    }

    setState(() {
      _isConfirmingOtp = true;
      _otpError = null;
    });
    try {
      await ref
          .read(firestoreServiceProvider)
          .confirmJobOtpAsProvider(jobId: job.id, otp: otp);
      ref.invalidate(jobByIdProvider(job.id));
      if (!mounted) return;
      _otpController.clear();
      showThemedSnackBar(
        context,
        'İş tamamlandı. Yeni işler için müsaitsiniz.',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      final message = SafeUserError.messageFor(e);
      setState(() => _otpError = message);
      showThemedSnackBar(context, message, type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _isConfirmingOtp = false);
    }
  }

  Widget _buildLifecycleActions(JobCard job) {
    final directive = JobLifecycle.providerPrimaryDirective(
      job,
      viewerUid: FirebaseAuth.instance.currentUser?.uid,
      assignmentActive: true,
      hasBeforeEvidence: _beforeStartProofMet,
      hasAfterEvidence: _afterCompletionProofMet,
    );
    return CurrentActionDirectiveCard(
      result: directive,
      onPrimaryAction:
          directive.isExecutable &&
              _canAdvanceLifecycle(job) &&
              !_isStageUpdating
          ? () => _handleLifecycleAction(job)
          : null,
      busy: _isStageUpdating,
    );
  }

  Widget _infoBanner(String message) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.3),
        ),
      ),
      child: Text(
        message,
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.9),
          fontSize: 12,
        ),
      ),
    );
  }

  bool _isPestOrPeriodic(JobCard job) {
    final blob =
        '${job.categoryName ?? ''} ${job.serviceName ?? ''} ${job.categoryId ?? ''} ${job.serviceId ?? ''}'
            .toLowerCase();
    return blob.contains('pest') ||
        blob.contains('ilaç') ||
        blob.contains('ilac') ||
        blob.contains('haşere') ||
        blob.contains('hasere');
  }

  bool _isPeriodic(JobCard job) {
    final blob =
        '${job.categoryName ?? ''} ${job.serviceName ?? ''} ${job.categoryId ?? ''} ${job.serviceId ?? ''}'
            .toLowerCase();
    return blob.contains('periodic') ||
        blob.contains('periyodik') ||
        blob.contains('muayene');
  }

  Widget _buildOfferPanel(
    BuildContext context,
    WidgetRef ref,
    JobCard job, {
    String? providerId,
    required bool canProposeDiscovery,
    required bool enabled,
    String? blockedMessage,
  }) {
    final offersAsync = ref.watch(jobOffersProvider(job.id));
    final ownOfferAsync = providerId == null
        ? const AsyncValue<Map<String, dynamic>?>.data(null)
        : ref.watch(
            providerPendingOfferProvider(
              ProviderJobOfferKey(jobId: job.id, providerId: providerId),
            ),
          );

    return offersAsync.when(
      data: (offers) {
        final ownPendingOffer = ownOfferAsync.maybeWhen(
          data: (ownOffer) => ownOffer,
          orElse: () {
            if (providerId == null) return null;
            for (final offer in offers) {
              if (offer['providerId'] == providerId &&
                  offer['status'] == 'pending') {
                return offer;
              }
            }
            return null;
          },
        );

        if (ownPendingOffer != null &&
            _priceController.text.trim().isEmpty &&
            ownPendingOffer['price'] != null) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (!mounted) return;
            _priceController.text = '${ownPendingOffer!['price']}';
            final note = ownPendingOffer['note']?.toString() ?? '';
            if (_noteController.text.isEmpty && note.isNotEmpty) {
              _noteController.text = note;
            }
          });
        }

        if (ownPendingOffer != null && !_isEditingOwnOffer) {
          final price = ownPendingOffer['price'];
          final note = ownPendingOffer['note']?.toString().trim() ?? '';
          return Container(
            width: double.infinity,
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: AppTheme.accentMustard.withValues(alpha: 0.55),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      Icons.check_circle_outline,
                      color: AppTheme.accentMustard,
                    ),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Verdiğiniz Teklif',
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  '$price TL',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontSize: 24,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                if (note.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(
                    note,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                      height: 1.35,
                    ),
                  ),
                ],
                const SizedBox(height: 10),
                Text(
                  'Müşteri yanıtı bekleniyor',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.72),
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: enabled
                            ? () => setState(() => _isEditingOwnOffer = true)
                            : null,
                        icon: const Icon(Icons.edit_outlined, size: 18),
                        label: const Text('Teklifi Düzenle'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: enabled && !_isWithdrawingOffer
                            ? () => _withdrawOffer(
                                ownPendingOffer['id'] as String,
                                job.id,
                              )
                            : null,
                        icon: const Icon(Icons.undo_outlined, size: 18),
                        label: const Text('Geri Çek'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          );
        }

        final otherOffers = offers.where((offer) {
          if (offer['status'] == 'withdrawn') return false;
          if (providerId != null && offer['providerId'] == providerId)
            return false;
          return true;
        }).toList();

        return Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              const ContextualConductWarningBanner(
                placement: ConductWarningPlacement.offerSubmission,
                dense: true,
              ),
              if (_isPestOrPeriodic(job))
                const ContextualConductWarningBanner(
                  placement: ConductWarningPlacement.pestControl,
                  dense: true,
                ),
              if (_isPeriodic(job))
                const ContextualConductWarningBanner(
                  placement: ConductWarningPlacement.periodicControl,
                  dense: true,
                ),
              if (job.requiresDiscovery && !job.discoveryReportCompleted)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: _infoBanner(
                    CategoryMarketplaceRules.discoveryDiscoveryMessage,
                  ),
                ),
              Text(
                ownPendingOffer != null
                    ? 'Teklifinizi Düzenleyin'
                    : 'Teklif Ver',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _priceController,
                keyboardType: TextInputType.number,
                readOnly: !enabled && ownPendingOffer == null,
                style: TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  labelText: 'Fiyat (TL)',
                  labelStyle: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                  ),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                    borderSide: BorderSide(
                      color: AppTheme.secondaryGrey.withValues(alpha: 0.45),
                    ),
                  ),
                  focusedBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.all(Radius.circular(10)),
                    borderSide: BorderSide(
                      color: AppTheme.accentMustard,
                      width: 1.5,
                    ),
                  ),
                  filled: true,
                  fillColor: AppTheme.primaryOlive.withValues(alpha: 0.45),
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _noteController,
                maxLines: 2,
                readOnly: !enabled && ownPendingOffer == null,
                style: TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  labelText: 'Mesajınız (Opsiyonel)',
                  labelStyle: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                  ),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                    borderSide: BorderSide(
                      color: AppTheme.secondaryGrey.withValues(alpha: 0.45),
                    ),
                  ),
                  focusedBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.all(Radius.circular(10)),
                    borderSide: BorderSide(
                      color: AppTheme.accentMustard,
                      width: 1.5,
                    ),
                  ),
                  filled: true,
                  fillColor: AppTheme.primaryOlive.withValues(alpha: 0.45),
                ),
              ),
              const SizedBox(height: 10),
              Text(
                'Fiyat yaklaşık olabilir. Keşif sonrası netleştirebilirsin.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.65),
                  fontSize: 11,
                  height: 1.35,
                ),
              ),
              const SizedBox(height: 12),
              if (ownPendingOffer != null) ...[
                ElevatedButton(
                  onPressed: enabled && !_isUpdatingOffer
                      ? () => _updateOffer(ownPendingOffer!['id'] as String)
                      : null,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.primaryOlive,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: _isUpdatingOffer
                      ? SizedBox(
                          height: 18,
                          width: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: AppTheme.primaryOlive,
                          ),
                        )
                      : const Text(
                          'Teklifi Güncelle',
                          style: TextStyle(fontWeight: FontWeight.w700),
                        ),
                ),
                const SizedBox(height: 8),
                TextButton(
                  onPressed: _isUpdatingOffer
                      ? null
                      : () => setState(() => _isEditingOwnOffer = false),
                  child: const Text('Vazgeç'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: enabled && !_isWithdrawingOffer
                      ? () => _withdrawOffer(
                          ownPendingOffer!['id'] as String,
                          job.id,
                        )
                      : null,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.secondaryGrey.withValues(alpha: 0.5),
                    ),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                  ),
                  child: _isWithdrawingOffer
                      ? SizedBox(
                          height: 18,
                          width: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: AppTheme.textCream,
                          ),
                        )
                      : const Text('Teklifi Geri Çek'),
                ),
              ] else
                ElevatedButton(
                  onPressed: enabled && !_isSubmitting ? _submitOffer : null,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.primaryOlive,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: _isSubmitting
                      ? SizedBox(
                          height: 18,
                          width: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: AppTheme.primaryOlive,
                          ),
                        )
                      : const Text(
                          'Teklif Gönder',
                          style: TextStyle(fontWeight: FontWeight.w700),
                        ),
                ),
              if (blockedMessage != null) ...[
                const SizedBox(height: 10),
                Text(
                  blockedMessage,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.78),
                    fontSize: 12,
                    height: 1.35,
                  ),
                ),
              ],
              if (otherOffers.isNotEmpty) ...[
                const SizedBox(height: 16),
                Text(
                  'Diğer teklifler',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 8),
                ...otherOffers.asMap().entries.map((entry) {
                  final offer = entry.value;
                  final amount = offer['price'];
                  final status = offer['status']?.toString() ?? 'pending';
                  final createdAt = offer['createdAt'];
                  String dateLabel = '';
                  if (createdAt != null) {
                    try {
                      final dt = createdAt is DateTime
                          ? createdAt
                          : (createdAt as dynamic).toDate() as DateTime;
                      dateLabel =
                          '${dt.day.toString().padLeft(2, '0')}.${dt.month.toString().padLeft(2, '0')}.${dt.year}';
                    } catch (_) {}
                  }
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppTheme.primaryOlive.withValues(alpha: 0.35),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Usta ${entry.key + 1}',
                              style: TextStyle(
                                color: AppTheme.textCream,
                                fontSize: 12,
                              ),
                            ),
                          ),
                          Text(
                            '$amount TL',
                            style: TextStyle(
                              color: AppTheme.accentMustard,
                              fontWeight: FontWeight.w700,
                              fontSize: 13,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            status == 'pending' ? 'Bekliyor' : status,
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.7),
                              fontSize: 11,
                            ),
                          ),
                          if (dateLabel.isNotEmpty) ...[
                            const SizedBox(width: 8),
                            Text(
                              dateLabel,
                              style: TextStyle(
                                color: AppTheme.textCream.withValues(
                                  alpha: 0.6,
                                ),
                                fontSize: 11,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  );
                }),
              ],
              if (canProposeDiscovery && enabled) ...[
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: _isRequestingDiscovery
                      ? null
                      : () {
                          final currentUser = FirebaseAuth.instance.currentUser;
                          if (currentUser == null) {
                            showThemedSnackBar(
                              context,
                              'Giriş yapmalısınız',
                              type: FeedbackType.error,
                            );
                            return;
                          }
                          final provider = ref
                              .read(currentUserModelProvider)
                              .value;
                          if (provider == null ||
                              !ProviderPermissionResolver.canProposeDiscovery(
                                provider,
                              )) {
                            showThemedSnackBar(
                              context,
                              'Bu işlem yalnızca keşif yetkisi olan ustalar tarafından yapılabilir.',
                              type: FeedbackType.warning,
                            );
                            return;
                          }
                          _showDiscoveryFeeDialog(
                            job.id,
                            job.customerId,
                            currentUser.uid,
                          );
                        },
                  icon: Icon(
                    Icons.map_outlined,
                    color: AppTheme.accentMustard,
                    size: 18,
                  ),
                  label: Text(
                    'Fiziki Keşif Öner',
                    style: TextStyle(color: AppTheme.accentMustard),
                  ),
                  style: OutlinedButton.styleFrom(
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.5),
                    ),
                    padding: const EdgeInsets.symmetric(vertical: 10),
                  ),
                ),
              ],
            ],
          ),
        );
      },
      loading: () => Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: CircularProgressIndicator(color: AppTheme.textCream),
        ),
      ),
      error: (error, _) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Teklif bilgisi yüklenemedi. Tekrar deneyin.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: enabled && !_isSubmitting ? _submitOffer : null,
            child: const Text('Teklif Ver'),
          ),
        ],
      ),
    );
  }

  /// Saha Keşif Operatörü paneli — teklif/fiyat yok, sabit kazanç + görev aksiyonları.
  Widget _buildDiscoveryOperatorPanel(
    BuildContext context,
    JobCard job,
    UserModel operator,
  ) {
    final pricing = job.discoveryPricing;
    // discoveryPricing is only persisted onto the job once an operator
    // actually accepts (discovery_operator_requests.ts computes it lazily
    // via computeDiscoveryPricing there too) — mirror that same fallback
    // here so the operator sees the real fixed fee up front, not a blank
    // dash, before deciding whether to request the job.
    final fallbackTier = CleanzaDiscoveryPricing.compute(
      job.discoveryTier ?? 'standard',
    );
    final earning =
        (pricing?['operatorBaseAmount'] as num?)?.toDouble() ??
        fallbackTier.operatorBaseAmount;
    final tierLabel =
        pricing?['label']?.toString() ??
        (job.discoveryTier != null ? fallbackTier.label : null) ??
        'Keşif';
    final assignedToMe = job.assignedDiscoveryOperatorId == operator.uid;
    final status = job.firestoreStatus;
    final isRequestOpen =
        status == DiscoveryFlowConstants.statusDiscoveryRequestOpen ||
        status == DiscoveryFlowConstants.statusDiscoveryRequired;
    final directive = JobLifecycle.discoveryOperatorPrimaryDirective(
      job,
      viewerUid: operator.uid,
    );
    final showAssignedDirective =
        assignedToMe &&
        directive.currentPrimaryActionKey != 'discovery_accept_agreement';

    if (isRequestOpen && !_discoveryOperatorRequestChecked) {
      _discoveryOperatorRequestChecked = true;
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        final sent = await DiscoveryFlowService().hasOperatorRequest(
          job.id,
          operator.uid,
        );
        if (!mounted) return;
        setState(() => _discoveryOperatorRequestSent = sent);
      });
    }

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.5),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Saha Keşif Görevi',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Keşif görevlerinde teklif verilmez. Keşif bedeli sistem tarafından belirlenir.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Keşif paketi',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
              ),
              Text(
                tierLabel,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Keşif kazancı',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
              ),
              Text(
                '₺${earning.toStringAsFixed(2)}',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          if (showAssignedDirective)
            CurrentActionDirectiveCard(
              result: directive,
              busy: _isStageUpdating,
              onPrimaryAction: directive.isExecutable && !_isStageUpdating
                  ? () => _handleDiscoveryOperatorDirective(job, directive)
                  : null,
              addressNavigation:
                  directive.addressAccess ==
                      AddressAccessClassification.fullAuthorized
                  ? AuthorizedAddressNavigationCard(
                      job: job,
                      viewerUid: operator.uid,
                      title: 'Keşif Adresi',
                      showPhone: false,
                      showNavigationActions: true,
                    )
                  : null,
            )
          else if (assignedToMe && !showAssignedDirective)
            Text(
              'Keşif göreviniz hazırlanıyor.',
              style: TextStyle(color: AppTheme.textCream, fontSize: 13),
            )
          else if (isRequestOpen)
            _buildDiscoveryOperatorRequestButton(job, operator)
          else
            const SizedBox.shrink(),
        ],
      ),
    );
  }

  /// Renders busy/sent state from explicit fields instead of a `FutureBuilder`
  /// whose `future:` was recreated (and its loading state briefly reset)
  /// every time an unrelated `setState` rebuilt the parent panel — the root
  /// cause of DISCOVERY-REQUEST-UI-SILENT (the button appeared to give no
  /// feedback because its own "sent" flag kept resetting mid-flight, even
  /// though the backend call and its result snackbar were already correct).
  Widget _buildDiscoveryOperatorRequestButton(JobCard job, UserModel operator) {
    final sent = _discoveryOperatorRequestSent == true;
    return ElevatedButton(
      onPressed: (sent || _discoveryOperatorRequestSubmitting)
          ? null
          : () => _submitDiscoveryOperatorRequest(job, operator),
      style: ElevatedButton.styleFrom(
        backgroundColor: AppTheme.accentMustard,
        foregroundColor: AppTheme.primaryOlive,
        padding: const EdgeInsets.symmetric(vertical: 14),
      ),
      child: _discoveryOperatorRequestSubmitting
          ? SizedBox(
              height: 18,
              width: 18,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppTheme.primaryOlive,
              ),
            )
          : Text(
              sent
                  ? DiscoveryFlowConstants.operatorRequestAlreadySent
                  : 'Kabul İsteği Gönder',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
    );
  }

  Future<void> _submitDiscoveryOperatorRequest(
    JobCard job,
    UserModel operator,
  ) async {
    setState(() => _discoveryOperatorRequestSubmitting = true);
    try {
      await DiscoveryFlowService().submitOperatorRequest(
        jobId: job.id,
        operator: operator,
      );
      if (!mounted) return;
      setState(() {
        _discoveryOperatorRequestSent = true;
        _discoveryOperatorRequestSubmitting = false;
      });
      if (!context.mounted) return;
      showThemedSnackBar(
        context,
        DiscoveryFlowConstants.operatorRequestSent,
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      final alreadySent = e.toString().contains('already-exists');
      setState(() {
        _discoveryOperatorRequestSubmitting = false;
        if (alreadySent) _discoveryOperatorRequestSent = true;
      });
      if (!context.mounted) return;
      showThemedSnackBar(
        context,
        alreadySent
            ? DiscoveryFlowConstants.operatorRequestAlreadySent
            : e.toString().replaceFirst('Exception: ', ''),
        type: alreadySent ? FeedbackType.info : FeedbackType.error,
      );
    }
  }

  Future<void> _handleDiscoveryOperatorDirective(
    JobCard job,
    CurrentActionResult directive,
  ) async {
    final key = directive.currentPrimaryActionKey;
    setState(() => _isStageUpdating = true);
    try {
      if (key == 'discovery_submit_report') {
        if (!mounted) return;
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => ProviderDiscoveryActiveScreen(jobId: job.id),
          ),
        );
      } else if (key == 'discovery_start_inspection') {
        await DiscoveryFlowService().executeOperatorDirective(
          jobId: job.id,
          actionKey: key,
        );
        if (!mounted) return;
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => ProviderDiscoveryActiveScreen(jobId: job.id),
          ),
        );
      } else {
        await DiscoveryFlowService().executeOperatorDirective(
          jobId: job.id,
          actionKey: key,
        );
      }
      ref.invalidate(jobByIdProvider(job.id));
      if (!mounted) return;
      showThemedSnackBar(
        context,
        '${directive.labelTr} tamamlandı.',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _isStageUpdating = false);
    }
  }

  Widget _buildOfferBlocked(
    BuildContext context,
    UserModel? provider,
    JobCard job,
  ) {
    final acceptedId = JobAddressPrivacy.acceptedProviderId(job);
    // The usta already has this job: "you cannot bid" would only confuse.
    if (provider != null && acceptedId == provider.uid) {
      return const SizedBox.shrink();
    }
    if (acceptedId != null &&
        provider != null &&
        acceptedId != provider.uid &&
        JobLifecycle.isAcceptedOrLater(job.firestoreStatus)) {
      return Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
          ),
        ),
        child: Text(
          'Bu iş için başka bir usta seçildi.',
          style: TextStyle(color: AppTheme.textCream, fontSize: 13),
        ),
      );
    }

    String message = ProviderJobDetailUx.offerBlockedMessage(provider, job);
    if (provider != null) {
      final reason = ProviderJobMatcher.explainHiddenReason(provider, job);
      if (reason == 'older_than_7_days') {
        message = 'Bu ilanın listeleme süresi doldu.';
      }
    }

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: Text(
        message,
        style: TextStyle(color: AppTheme.textCream, fontSize: 13),
      ),
    );
  }

  Widget _buildIntakeDetails(
    BuildContext context,
    JobCard job, {
    String? providerUid,
    bool showHeading = true,
  }) {
    final textTheme = Theme.of(context).textTheme;
    final rows = JobDisplayFormatter.formatJobDetailRows(
      job,
      viewerUid: providerUid,
      skipKeys: const {
        'preferredDateType',
        'preferredTimeRange',
        'offerStatus',
        'serviceType',
        'city',
        'district',
        'neighborhood',
      },
    );

    if (rows.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (showHeading) ...[
          Text(
            'İş Detayları',
            style: textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.bold,
              color: AppTheme.textCream,
            ),
          ),
          SizedBox(height: 8.h),
        ],
        ...rows.map(
          (row) => Padding(
            padding: EdgeInsets.only(bottom: 6.h),
            child: Text(
              '${row.label}: ${row.value}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
                height: 1.35,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _detailChip(IconData icon, String label) {
    return Chip(
      avatar: Icon(icon, size: 16, color: AppTheme.accentMustard),
      label: Text(
        label,
        style: TextStyle(color: AppTheme.textCream, fontSize: 12),
      ),
      backgroundColor: AppTheme.surfaceOlive,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      padding: EdgeInsets.symmetric(horizontal: 4.w),
    );
  }

  Widget _buildPaymentStage(
    BuildContext context,
    JobCard job,
    Color badgeColor,
  ) {
    final colorScheme = Theme.of(context).colorScheme;
    final text = switch (job.paymentStage) {
      PaymentStage.cleanzaEscrow => 'Ödeme bekleniyor',
      PaymentStage.inProgress => 'Ödeme alındı • İş devam ediyor',
      PaymentStage.releaseable => 'İş bitti • Onay bekliyor',
      PaymentStage.released => 'Ödeme aktarıldı',
      PaymentStage.dispute => 'İtiraz / keşif',
    };
    final desc = switch (job.paymentStage) {
      PaymentStage.cleanzaEscrow => 'Ödeme henüz alınmadı.',
      PaymentStage.inProgress => 'Ödeme alındı, iş devam ediyor.',
      PaymentStage.releaseable => 'Müşteri onayı bekleniyor.',
      PaymentStage.released => 'İş kapandı, ödeme aktarıldı.',
      PaymentStage.dispute => 'İnceleme süreci devam ediyor.',
    };

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: colorScheme.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: colorScheme.outline.withOpacity(0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: badgeColor.withValues(alpha: 0.2),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              text,
              style: TextStyle(
                color: badgeColor.withValues(alpha: 0.9),
                fontWeight: FontWeight.bold,
                fontSize: 12,
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            desc,
            style: TextStyle(
              color: colorScheme.onSurface.withValues(alpha: 0.75),
              fontSize: 12,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }

  Color _paymentColor(PaymentStage stage) {
    switch (stage) {
      case PaymentStage.cleanzaEscrow:
        return AppTheme.accentMustard;
      case PaymentStage.inProgress:
        return AppTheme.accentMustard;
      case PaymentStage.releaseable:
      case PaymentStage.released:
        return Colors.green.shade600;
      case PaymentStage.dispute:
        return Colors.orange.shade700;
    }
  }

  Widget _buildProjectInfo(BuildContext context, JobCard job) {
    final colorScheme = Theme.of(context).colorScheme;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
      ),
      child: Row(
        children: [
          Icon(Icons.groups_3, color: AppTheme.accentMustard),
          SizedBox(width: 12.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  "Proje işi: ekip gerekli",
                  style: TextStyle(
                    fontWeight: FontWeight.bold,
                    color: colorScheme.onBackground,
                  ),
                ),
                SizedBox(height: 4.h),
                Text(
                  job.requiredCrew != null
                      ? "Tahmini ekip: ${job.requiredCrew}+ usta"
                      : "Birden fazla usta bekleniyor.",
                  style: TextStyle(
                    color: colorScheme.onBackground.withOpacity(0.75),
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildProviderPaymentActions(
    BuildContext context,
    WidgetRef ref,
    JobCard job,
  ) {
    final currentUser = FirebaseAuth.instance.currentUser;
    final providerId = job.acceptedProviderId ?? job.providerId;
    if (currentUser == null || providerId != currentUser.uid) {
      return const SizedBox.shrink();
    }

    final colorScheme = Theme.of(context).colorScheme;
    final isMock = MockPaymentCompletionPolicy.isMockPaymentJob(job);
    final releaseCompleted =
        MockPaymentCompletionPolicy.isProviderReleaseCompleted(job);

    if (job.paymentStage == PaymentStage.dispute) {
      return const SizedBox.shrink();
    }

    if (job.paymentStage == PaymentStage.releaseable ||
        job.paymentStage == PaymentStage.released) {
      if (isMock || releaseCompleted) {
        return const SizedBox.shrink();
      }
      if (!MockPaymentCompletionPolicy.canShowProviderReleaseRequest(job)) {
        return Container(
          width: double.infinity,
          padding: EdgeInsets.all(12.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive.withValues(alpha: 0.35),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(
            'Müşteri onayı tamamlandıktan sonra ödeme aktarımını talep edebilirsiniz.',
            style: TextStyle(
              color: colorScheme.onBackground.withValues(alpha: 0.85),
              fontSize: 13,
              height: 1.35,
            ),
          ),
        );
      }

      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Ödeme aktarımı',
            style: TextStyle(
              fontWeight: FontWeight.bold,
              color: colorScheme.onBackground,
            ),
          ),
          SizedBox(height: 8.h),
          ElevatedButton.icon(
            onPressed: _isReleaseRequesting
                ? null
                : () async {
                    setState(() => _isReleaseRequesting = true);
                    try {
                      await ProviderPaymentReleaseService.instance
                          .requestRelease(jobId: job.id);
                      if (context.mounted) {
                        showThemedSnackBar(
                          context,
                          'Ödeme aktarım talebi alındı.',
                          type: FeedbackType.success,
                        );
                      }
                    } on PaymentVerificationException catch (e) {
                      if (context.mounted) {
                        showThemedSnackBar(
                          context,
                          e.message,
                          type: FeedbackType.error,
                        );
                      }
                    } catch (e) {
                      if (context.mounted) {
                        showThemedSnackBar(
                          context,
                          SafeUserError.messageFor(
                            e,
                            fallback: SafeUserError.generalActionFailure,
                          ),
                          type: FeedbackType.error,
                        );
                      }
                    } finally {
                      if (mounted) {
                        setState(() => _isReleaseRequesting = false);
                      }
                    }
                  },
            icon: _isReleaseRequesting
                ? SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      valueColor: AlwaysStoppedAnimation<Color>(
                        AppTheme.textCream,
                      ),
                    ),
                  )
                : const Icon(Icons.payments_outlined),
            label: Text(
              _isReleaseRequesting
                  ? 'Talep gönderiliyor...'
                  : 'Ödeme Aktarımını Talep Et',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: colorScheme.primary,
              foregroundColor: colorScheme.onPrimary,
              padding: EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          "Ödeme aşaması",
          style: TextStyle(
            fontWeight: FontWeight.bold,
            color: colorScheme.onBackground,
          ),
        ),
        SizedBox(height: 8.h),
        ElevatedButton.icon(
          // Used to call firestoreService.markWorkFinished(), a legacy path
          // that wrote status:'completed' straight to Firestore from the
          // client — skipping the evidence check, the customer's quality
          // approval, and OTP confirmation that the canonical
          // _handleLifecycleAction → advanceJobLifecycle →
          // advanceProviderWorkflow path enforces for every other step.
          // Route through that same canonical handler so "complete" gets
          // the same gates as on_the_way/arrived/started.
          onPressed: _isStageUpdating
              ? null
              : () => _handleLifecycleAction(job),
          icon: _isStageUpdating
              ? SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    valueColor: AlwaysStoppedAnimation<Color>(
                      AppTheme.textCream,
                    ),
                  ),
                )
              : const Icon(Icons.flag_circle_outlined),
          label: Text(
            _isStageUpdating
                ? "Gönderiliyor..."
                : "İşi tamamladım (onaya gönder)",
            style: const TextStyle(fontWeight: FontWeight.w600),
          ),
          style: ElevatedButton.styleFrom(
            backgroundColor: colorScheme.primary,
            foregroundColor: colorScheme.onPrimary,
            padding: EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCustomerSection(
    WidgetRef ref,
    ProviderJobPrivacyViewModel privacy,
  ) {
    final viewerUid = privacy.currentProviderId;
    final canSee = privacy.canProviderSeeCustomerCard;

    // Always render canonical address card: masked before selection/auth,
    // full address + Google/Yandex after authorization.
    if (!canSee) {
      return AuthorizedAddressNavigationCard(
        job: privacy.job,
        viewerUid: viewerUid,
        title: 'Servis Adresi',
        showPhone: false,
        showNavigationActions: false,
      );
    }

    final customerAsync = ref.watch(userByIdProvider(privacy.job.customerId));

    return customerAsync.when(
      data: (customerUser) {
        return AuthorizedAddressNavigationCard(
          job: privacy.job,
          viewerUid: viewerUid,
          customerName:
              customerUser?.abbreviatedPublicName ??
              privacy.job.customerPublicName ??
              privacy.job.customerName,
          title: 'Müşteri Kartı',
          showPhone: true,
          showNavigationActions: true,
        );
      },
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (_, __) => AuthorizedAddressNavigationCard(
        job: privacy.job,
        viewerUid: viewerUid,
        title: 'Müşteri Kartı',
        showPhone: true,
        showNavigationActions: true,
      ),
    );
  }

  Future<void> _showDiscoveryFeeDialog(
    String jobId,
    String customerId,
    String providerId,
  ) async {
    final provider = ref.read(currentUserModelProvider).value;
    if (provider == null ||
        !ProviderPermissionResolver.canProposeDiscovery(provider)) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Bu işlem yalnızca keşif yetkisi olan ustalar tarafından yapılabilir.',
          type: FeedbackType.warning,
        );
      }
      return;
    }

    final priceController = TextEditingController();

    await showDialog(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          "Fiziki Keşif Öner",
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              "Bu iş için yerinde keşif yapmak istiyorsanız, keşif bedelini giriniz.",
              style: TextStyle(color: AppTheme.textCream.withOpacity(0.9)),
            ),
            SizedBox(height: 16.h),
            TextField(
              controller: priceController,
              keyboardType: TextInputType.number,
              style: TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: "Keşif Bedeli (TL)",
                suffixText: "TL",
                labelStyle: TextStyle(
                  color: AppTheme.textCream.withOpacity(0.7),
                ),
                suffixStyle: TextStyle(color: AppTheme.textCream),
                enabledBorder: OutlineInputBorder(
                  borderSide: BorderSide(
                    color: AppTheme.textCream.withOpacity(0.3),
                  ),
                ),
                focusedBorder: OutlineInputBorder(
                  borderSide: BorderSide(color: AppTheme.accentMustard),
                ),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(
              "İptal",
              style: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
            ),
          ),
          ElevatedButton(
            onPressed: () async {
              final price = parseTlAmount(priceController.text);
              if (price == null || price <= 0) {
                showThemedSnackBar(
                  context,
                  'Lütfen geçerli bir fiyat giriniz.',
                  type: FeedbackType.warning,
                );
                return;
              }
              Navigator.pop(context);

              setState(() => _isRequestingDiscovery = true);
              try {
                await ref
                    .read(firestoreServiceProvider)
                    .requestPhysicalDiscovery(
                      jobId: jobId,
                      customerId: customerId,
                      providerId: providerId,
                      price: price,
                    );
                if (mounted) {
                  showThemedSnackBar(
                    context,
                    "Fiziki keşif talebi iletildi.",
                    type: FeedbackType.info,
                  );
                }
              } catch (e) {
                if (mounted) {
                  showThemedSnackBar(
                    context,
                    "Hata: $e",
                    type: FeedbackType.error,
                  );
                }
              } finally {
                if (mounted) setState(() => _isRequestingDiscovery = false);
              }
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
            ),
            child: Text("Öner", style: TextStyle(color: AppTheme.primaryOlive)),
          ),
        ],
      ),
    );
  }
}
