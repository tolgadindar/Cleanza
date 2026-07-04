import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:geolocator/geolocator.dart';
import '../core/jobs/job_display_formatter.dart';
import '../core/marketplace/customer_summary.dart';
import '../core/marketplace/provider_permission_resolver.dart';
import '../core/marketplace/provider_job_matcher.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../utils/feedback_utils.dart';
import '../utils/string_utils.dart';
import '../widgets/phone_verification_gate.dart';
import '../widgets/provider/job_media_thumbnail.dart';
import 'contract_screen.dart';

class ProviderJobDetailScreen extends ConsumerStatefulWidget {
  final String jobId;

  const ProviderJobDetailScreen({super.key, required this.jobId});

  @override
  ConsumerState<ProviderJobDetailScreen> createState() => _ProviderJobDetailScreenState();
}

class _ProviderJobDetailScreenState extends ConsumerState<ProviderJobDetailScreen> {
  final TextEditingController _priceController = TextEditingController();
  final TextEditingController _noteController = TextEditingController();
  bool _isSubmitting = false;
  bool _isStageUpdating = false;
  bool _isRequestingDiscovery = false;
  Timer? _locationUpdateTimer;
  bool _isSharingLocation = false;

  @override
  void dispose() {
    _stopLocationUpdates();
    _priceController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<bool> _ensureLocationPermission() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) return false;

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
      return false;
    }
    return true;
  }

  Future<void> _sendLocationUpdate(String jobId, String providerId) async {
    final hasPermission = await _ensureLocationPermission();
    if (!hasPermission) return;

    try {
      final position = await Geolocator.getCurrentPosition(desiredAccuracy: LocationAccuracy.high);
      await ref.read(firestoreServiceProvider).updateJobProviderLocation(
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

    final shouldShare = job.providerId == currentUser.uid &&
        job.paymentStatus == PaymentStatus.odemeAlindi &&
        (job.status == JobStatus.active || job.status == JobStatus.inProgress);

    if (shouldShare && !_isSharingLocation) {
      _startLocationUpdates(job.id, currentUser.uid);
    } else if (!shouldShare && _isSharingLocation) {
      _stopLocationUpdates();
    }
  }

  Future<void> _submitOffer() async {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) {
      showThemedSnackBar(context, 'Giriş yapmalısınız', type: FeedbackType.error);
      return;
    }

    final provider = ref.read(currentUserModelProvider).value;
    final job = ref.read(jobByIdProvider(widget.jobId)).value;
    if (provider == null || job == null) {
      showThemedSnackBar(context, 'Profil veya iş bilgisi yüklenemedi', type: FeedbackType.error);
      return;
    }

    final mismatch = ProviderJobMatcher.explainHiddenReason(provider, job);
    if (mismatch != null) {
      showThemedSnackBar(context, 'Bu iş için teklif veremezsiniz.', type: FeedbackType.error);
      return;
    }

    if (!ProviderPermissionResolver.canSubmitOfferOnJob(provider, job)) {
      if (job.isUrgent || job.urgency == JobUrgency.hemen) {
        showThemedSnackBar(context, 'Bu iş acil yetki gerektirir.', type: FeedbackType.warning);
      } else {
        showThemedSnackBar(context, 'Bu iş için teklif veremezsiniz.', type: FeedbackType.error);
      }
      return;
    }

    final priceText = _priceController.text.trim();
    if (priceText.isEmpty) {
      showThemedSnackBar(context, 'Lütfen fiyat giriniz', type: FeedbackType.error);
      return;
    }

    final price = double.tryParse(priceText);
    if (price == null || price <= 0) {
      showThemedSnackBar(context, 'Geçerli bir fiyat giriniz', type: FeedbackType.error);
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
        note: _noteController.text.trim().isEmpty ? null : _noteController.text.trim(),
      );

      if (mounted) {
        Navigator.pop(context);
        showThemedSnackBar(context, "Teklifiniz başarıyla gönderildi!", type: FeedbackType.success);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, 'Teklif gönderilemedi: $e', type: FeedbackType.error);
      }
    } finally {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final jobAsync = ref.watch(jobByIdProvider(widget.jobId));

    return jobAsync.when(
      data: (job) {
        if (job == null) {
          return Scaffold(
            appBar: AppBar(title: const Text("İş Bulunamadı")),
            body: Center(child: Text('İş bulunamadı')),
          );
        }
        return _buildJobDetail(context, ref, job);
      },
      loading: () => const Scaffold(
        body: Center(child: CircularProgressIndicator(color: AppTheme.textCream)),
      ),
      error: (err, stack) => Scaffold(
        appBar: AppBar(title: const Text("Hata")),
        body: Center(child: Text('Hata: $err')),
      ),
    );
  }

  Widget _buildJobDetail(BuildContext context, WidgetRef ref, JobCard job) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _ensureLocationSharing(job);
    });
    final provider = ref.watch(currentUserModelProvider).value;
    final canSubmitOffer = provider != null &&
        job.isOpenForOffers &&
        ProviderPermissionResolver.canSubmitOfferOnJob(provider, job);
    final canProposeDiscovery =
        provider != null && ProviderPermissionResolver.canProposeDiscovery(provider);
    final isEmergency = job.isUrgent || job.urgency == JobUrgency.hemen;
    final showEmergencyNote = isEmergency &&
        provider != null &&
        !ProviderPermissionResolver.canHandleEmergency(provider);
    final assignedToCurrentProvider = provider != null &&
        job.providerId != null &&
        job.providerId == provider.uid;
    final showPaymentStage = assignedToCurrentProvider &&
        job.paymentStatus != PaymentStatus.odemeAlinmadi;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('İş Detayı', style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold)),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppTheme.textCream),
      ),
      body: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 900;
          final mainContent = _buildMainContent(
            context,
            ref,
            job,
            showEmergencyNote: showEmergencyNote,
            showPaymentStage: showPaymentStage,
          );
          final offerPanel = canSubmitOffer
              ? _buildOfferPanel(context, ref, job, canProposeDiscovery: canProposeDiscovery)
              : _buildOfferBlocked(context, provider, job);

          if (wide) {
            return SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Align(
                alignment: Alignment.topCenter,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1100),
                  child: Row(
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
              children: [
                mainContent,
                const SizedBox(height: 16),
                offerPanel,
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _buildMainContent(
    BuildContext context,
    WidgetRef ref,
    JobCard job, {
    required bool showEmergencyNote,
    required bool showPaymentStage,
  }) {
    final textTheme = Theme.of(context).textTheme;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          JobDisplayFormatter.formatServiceLine(job),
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
            _detailChip(Icons.location_on_outlined, JobDisplayFormatter.formatLocationSummary(job)),
            if (job.preferredDateType != null)
              _detailChip(Icons.event, JobDisplayFormatter.formatDatePreference(job.preferredDateType)),
            if (job.preferredTimeRange != null)
              _detailChip(Icons.schedule, JobDisplayFormatter.formatTimePreference(job.preferredTimeRange)),
            _detailChip(Icons.info_outline, JobDisplayFormatter.formatOfferStatus(job.offerStatus)),
            if (job.resolvedMediaCount > 0)
              _detailChip(Icons.photo_library_outlined, '${job.resolvedMediaCount} foto/video'),
            if (job.isUrgent || job.urgency == JobUrgency.hemen)
              _detailChip(Icons.timer, 'Acil İş'),
          ],
        ),
        if (showEmergencyNote) ...[
          const SizedBox(height: 10),
          _infoBanner('Bu iş acil yetki gerektirir.'),
        ],
        const SizedBox(height: 14),
        _buildAddressPrivacyCard(job),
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
        _buildIntakeDetails(context, job),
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
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.9), height: 1.5),
        ),
        if (job.isProject) ...[
          const SizedBox(height: 16),
          _buildProjectInfo(context, job),
        ],
        const SizedBox(height: 18),
        _buildCustomerInfo(ref, job),
        if (showPaymentStage) ...[
          const SizedBox(height: 16),
          _buildPaymentStage(context, job, _paymentColor(job.paymentStage)),
          const SizedBox(height: 12),
          _buildProviderPaymentActions(context, ref, job),
        ],
        const SizedBox(height: 8),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const ContractScreen()),
              );
            },
            icon: const Icon(Icons.description_outlined, color: AppTheme.accentMustard),
            label: const Text('Sözleşme / Haklar', style: TextStyle(color: AppTheme.accentMustard)),
          ),
        ),
      ],
    );
  }

  Widget _buildAddressPrivacyCard(JobCard job) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.35)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.lock_outline, color: AppTheme.accentMustard.withValues(alpha: 0.9), size: 18),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  job.providerVisibleLocation(
                    revealFullAddress: job.paymentStatus == PaymentStatus.odemeAlindi,
                  ),
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    color: AppTheme.textCream,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'Tam adres ve iletişim bilgileri, teklif kabul edildikten sonra paylaşılır.',
                  style: TextStyle(
                    fontSize: 11,
                    color: AppTheme.textCream.withValues(alpha: 0.75),
                    height: 1.35,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _infoBanner(String message) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.3)),
      ),
      child: Text(
        message,
        style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.9), fontSize: 12),
      ),
    );
  }

  Widget _buildOfferPanel(
    BuildContext context,
    WidgetRef ref,
    JobCard job, {
    required bool canProposeDiscovery,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'Teklifiniz',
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
            style: const TextStyle(color: AppTheme.textCream),
            decoration: InputDecoration(
              labelText: 'Fiyat (TL)',
              labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.45)),
              ),
              focusedBorder: const OutlineInputBorder(
                borderRadius: BorderRadius.all(Radius.circular(10)),
                borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
              ),
              filled: true,
              fillColor: AppTheme.primaryOlive.withValues(alpha: 0.45),
            ),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _noteController,
            maxLines: 2,
            style: const TextStyle(color: AppTheme.textCream),
            decoration: InputDecoration(
              labelText: 'Mesajınız (Opsiyonel)',
              labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.45)),
              ),
              focusedBorder: const OutlineInputBorder(
                borderRadius: BorderRadius.all(Radius.circular(10)),
                borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
              ),
              filled: true,
              fillColor: AppTheme.primaryOlive.withValues(alpha: 0.45),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'Fiyat yaklaşık olabilir. Keşif sonrası netleştirebilirsin.',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.65), fontSize: 11, height: 1.35),
          ),
          const SizedBox(height: 12),
          ElevatedButton(
            onPressed: _isSubmitting ? null : _submitOffer,
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.primaryOlive,
              padding: const EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            child: _isSubmitting
                ? const SizedBox(
                    height: 18,
                    width: 18,
                    child: CircularProgressIndicator(strokeWidth: 2, color: AppTheme.primaryOlive),
                  )
                : const Text('Teklif Gönder', style: TextStyle(fontWeight: FontWeight.w700)),
          ),
          if (canProposeDiscovery) ...[
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: _isRequestingDiscovery
                  ? null
                  : () {
                      final currentUser = FirebaseAuth.instance.currentUser;
                      if (currentUser == null) {
                        showThemedSnackBar(context, 'Giriş yapmalısınız', type: FeedbackType.error);
                        return;
                      }
                      final provider = ref.read(currentUserModelProvider).value;
                      if (provider == null ||
                          !ProviderPermissionResolver.canProposeDiscovery(provider)) {
                        showThemedSnackBar(
                          context,
                          'Bu işlem yalnızca keşif yetkisi olan ustalar tarafından yapılabilir.',
                          type: FeedbackType.warning,
                        );
                        return;
                      }
                      _showDiscoveryFeeDialog(job.id, job.customerId, currentUser.uid);
                    },
              icon: const Icon(Icons.map_outlined, color: AppTheme.accentMustard, size: 18),
              label: const Text('Fiziki Keşif Öner', style: TextStyle(color: AppTheme.accentMustard)),
              style: OutlinedButton.styleFrom(
                side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.5)),
                padding: const EdgeInsets.symmetric(vertical: 10),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildOfferBlocked(BuildContext context, UserModel? provider, JobCard job) {
    String message = 'Bu iş için teklif veremezsiniz.';
    if (provider != null) {
      if ((job.isUrgent || job.urgency == JobUrgency.hemen) &&
          !ProviderPermissionResolver.canHandleEmergency(provider)) {
        message = 'Bu iş acil yetki gerektirir.';
      } else {
        final reason = ProviderJobMatcher.explainHiddenReason(provider, job);
        if (reason == 'older_than_7_days') {
          message = 'Bu ilanın listeleme süresi doldu.';
        }
      }
    }

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: Text(message, style: const TextStyle(color: AppTheme.textCream, fontSize: 13)),
    );
  }

  Widget _buildIntakeDetails(BuildContext context, JobCard job) {
    final textTheme = Theme.of(context).textTheme;
    final rows = JobDisplayFormatter.formatJobDetailRows(
      job,
      skipKeys: const {
        'preferredDateType',
        'preferredTimeRange',
        'offerStatus',
        'serviceType',
      },
    );

    if (rows.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'İş detayları',
          style: textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.bold,
            color: AppTheme.textCream,
          ),
        ),
        SizedBox(height: 8.h),
        ...rows.map(
          (row) => Padding(
            padding: EdgeInsets.only(bottom: 6.h),
            child: Text(
              '${row.label}: ${row.value}',
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.9), height: 1.35),
            ),
          ),
        ),
      ],
    );
  }

  Widget _detailChip(IconData icon, String label) {
    return Chip(
      avatar: Icon(icon, size: 16, color: AppTheme.accentMustard),
      label: Text(label, style: const TextStyle(color: AppTheme.textCream, fontSize: 12)),
      backgroundColor: AppTheme.surfaceOlive,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      padding: EdgeInsets.symmetric(horizontal: 4.w),
    );
  }

  Widget _buildPaymentStage(BuildContext context, JobCard job, Color badgeColor) {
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
      child: Row(
        children: [
          Container(
            padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: badgeColor.withOpacity(0.2),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              text,
              style: TextStyle(color: badgeColor.withOpacity(0.9), fontWeight: FontWeight.bold, fontSize: 12),
            ),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: Text(
              desc,
              style: TextStyle(color: colorScheme.onBackground.withOpacity(0.75), fontSize: 12),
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
          const Icon(Icons.groups_3, color: AppTheme.accentMustard),
          SizedBox(width: 12.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  "Proje işi: ekip gerekli",
                  style: TextStyle(fontWeight: FontWeight.bold, color: colorScheme.onBackground),
                ),
                SizedBox(height: 4.h),
                Text(
                  job.requiredCrew != null ? "Tahmini ekip: ${job.requiredCrew}+ usta" : "Birden fazla usta bekleniyor.",
                  style: TextStyle(color: colorScheme.onBackground.withOpacity(0.75), fontSize: 12),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildProviderPaymentActions(
      BuildContext context, WidgetRef ref, JobCard job) {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null || currentUser.uid != job.providerId) {
      return const SizedBox.shrink();
    }

    // Temel senaryoda usta, işi tamamladığında müşterinin onayına gönderir.
    if (job.paymentStage == PaymentStage.releaseable ||
        job.paymentStage == PaymentStage.released ||
        job.paymentStage == PaymentStage.dispute) {
      return const SizedBox.shrink();
    }

    final colorScheme = Theme.of(context).colorScheme;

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
          onPressed: _isStageUpdating
              ? null
              : () async {
                  setState(() {
                    _isStageUpdating = true;
                  });
                  try {
                    await ref.read(firestoreServiceProvider).markWorkFinished(job.id);
                    if (context.mounted) {
                      showThemedSnackBar(context, "İş tamamlandı, müşteri onayına gönderildi.", type: FeedbackType.success);
                    }
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(context, "Aşama güncellenemedi: $e", type: FeedbackType.error);
                    }
                  } finally {
                    if (mounted) {
                      setState(() {
                        _isStageUpdating = false;
                      });
                    }
                  }
                },
          icon: _isStageUpdating
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation<Color>(AppTheme.textCream)),
                )
              : const Icon(Icons.flag_circle_outlined),
          label: Text(
            _isStageUpdating ? "Gönderiliyor..." : "İşi tamamladım (onaya gönder)",
            style: const TextStyle(fontWeight: FontWeight.w600),
          ),
          style: ElevatedButton.styleFrom(
            backgroundColor: colorScheme.primary,
            foregroundColor: colorScheme.onPrimary,
            padding: EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
        ),
      ],
    );
  }

  Widget _buildCustomerInfo(WidgetRef ref, JobCard job) {
    final customerAsync = ref.watch(userByIdProvider(job.customerId));

    return customerAsync.when(
      data: (customerUser) {
        final summary = CustomerSummary.fromJob(job, customerUser: customerUser);
        return Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Müşteri Bilgisi',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                summary.displayName,
                style: const TextStyle(
                  fontWeight: FontWeight.w600,
                  fontSize: 14,
                  color: AppTheme.textCream,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                summary.locationSummary.isNotEmpty
                    ? summary.locationSummary
                    : 'Konum belirtilmedi',
                style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.78), fontSize: 12),
              ),
              const SizedBox(height: 8),
              Text(
                summary.note,
                style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.88), fontSize: 12, height: 1.4),
              ),
            ],
          ),
        );
      },
      loading: () => const Center(child: CircularProgressIndicator(color: AppTheme.accentMustard)),
      error: (_, __) => const Text(
        'Müşteri bilgisi alınamadı',
        style: TextStyle(color: AppTheme.textCream),
      ),
    );
  }

  Future<void> _showDiscoveryFeeDialog(String jobId, String customerId, String providerId) async {
    final provider = ref.read(currentUserModelProvider).value;
    if (provider == null || !ProviderPermissionResolver.canProposeDiscovery(provider)) {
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
        title: const Text("Fiziki Keşif Öner", style: TextStyle(color: AppTheme.textCream)),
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
              style: const TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                labelText: "Keşif Bedeli (TL)",
                suffixText: "TL",
                labelStyle: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
                suffixStyle: const TextStyle(color: AppTheme.textCream),
                enabledBorder: OutlineInputBorder(borderSide: BorderSide(color: AppTheme.textCream.withOpacity(0.3))),
                focusedBorder: const OutlineInputBorder(borderSide: BorderSide(color: AppTheme.accentMustard)),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text("İptal", style: TextStyle(color: AppTheme.textCream.withOpacity(0.7))),
          ),
          ElevatedButton(
            onPressed: () async {
              final price = double.tryParse(priceController.text.trim());
              if (price == null || price <= 0) {
                 showThemedSnackBar(context, 'Lütfen geçerli bir fiyat giriniz.', type: FeedbackType.warning);
                 return;
              }
              Navigator.pop(context);

              setState(() => _isRequestingDiscovery = true);
              try {
                await ref.read(firestoreServiceProvider).requestPhysicalDiscovery(
                      jobId: jobId,
                      customerId: customerId,
                      providerId: providerId,
                      price: price,
                    );
                if (mounted) {
                  showThemedSnackBar(context, "Fiziki keşif talebi iletildi.", type: FeedbackType.info);
                }
              } catch (e) {
                if (mounted) {
                  showThemedSnackBar(context, "Hata: $e", type: FeedbackType.error);
                }
              } finally {
                if (mounted) setState(() => _isRequestingDiscovery = false);
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.accentMustard),
            child: const Text("Öner", style: TextStyle(color: AppTheme.primaryOlive)),
          ),
        ],
      ),
    );
  }
}
