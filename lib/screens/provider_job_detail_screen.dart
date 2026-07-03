import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'dart:async';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:geolocator/geolocator.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../widgets/phone_verification_gate.dart';
import '../utils/string_utils.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../services/matching_service.dart';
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

    const matchingService = MatchingService();
    final mismatch = matchingService.explainProviderJobMismatch(provider, job);
    if (mismatch != null) {
      showThemedSnackBar(context, 'Bu iş için teklif veremezsiniz: $mismatch', type: FeedbackType.error);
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
    );
    if (!phoneOk || !mounted) return;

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
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final badgeColor = _paymentColor(job.paymentStage);
    final provider = ref.watch(currentUserModelProvider).value;
    const matchingService = MatchingService();
    final canSubmitOffer = provider != null &&
        job.status == JobStatus.pending &&
        (job.providerId == null || job.providerId!.isEmpty) &&
        matchingService.canProviderMatchJob(provider, job);

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: Text("İş Detayı", style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.bold)),
        backgroundColor: colorScheme.background,
        elevation: 0,
        iconTheme: IconThemeData(color: colorScheme.onBackground),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Müşteri Profili (Firestore'dan çekilecek)
            ref.watch(userByIdProvider(job.customerId)).when(
              data: (customer) {
                if (customer != null) {
                  return Row(
                    children: [
                      CircleAvatar(
                        backgroundColor: AppTheme.secondaryGrey,
                        backgroundImage: customer.photoUrl != null
                            ? NetworkImage(customer.photoUrl!)
                            : null,
                        child: customer.photoUrl == null
                            ? const Icon(Icons.person, color: AppTheme.textCream)
                            : null,
                      ),
                      SizedBox(width: 12.w),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            customer.displayName?.split(' ').first ?? "Müşteri",
                            style: textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.bold,
                              color: colorScheme.onBackground,
                            ),
                          ),
                          Text(
                            job.paymentStatus == PaymentStatus.odemeAlinmadi
                                ? "Ödeme alınmadan adres gizli"
                                : job.location,
                            style: TextStyle(color: colorScheme.onBackground.withOpacity(0.7), fontSize: 12),
                          ),
                        ],
                      ),
                    ],
                  );
                }
                return Row(
                  children: [
                    const CircleAvatar(backgroundColor: AppTheme.secondaryGrey, child: Icon(Icons.person, color: AppTheme.textCream)),
                    SizedBox(width: 12.w),
                    Text("Müşteri", style: textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold, color: colorScheme.onBackground)),
                  ],
                );
              },
              loading: () => Row(
                children: [
                  const CircleAvatar(backgroundColor: AppTheme.secondaryGrey, child: Icon(Icons.person, color: AppTheme.textCream)),
                  SizedBox(width: 12.w),
                  Text("Yükleniyor...", style: textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold, color: colorScheme.onBackground)),
                ],
              ),
              error: (_, __) => Row(
                children: [
                  const CircleAvatar(backgroundColor: AppTheme.secondaryGrey, child: Icon(Icons.person, color: AppTheme.textCream)),
                  SizedBox(width: 12.w),
                  Text("Müşteri", style: textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold, color: colorScheme.onBackground)),
                ],
              ),
            ),
            SizedBox(height: 24.h),

            // İş Başlığı
            Text(job.title, style: textTheme.displaySmall?.copyWith(color: colorScheme.onBackground, fontWeight: FontWeight.bold)),
            SizedBox(height: 16.h),

            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: AppTheme.accentMustard.withOpacity(0.12),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppTheme.accentMustard.withOpacity(0.5)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.location_on, color: AppTheme.accentMustard),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          job.providerVisibleLocation(
                            revealFullAddress:
                                job.paymentStatus == PaymentStatus.odemeAlindi,
                          ),
                          style: TextStyle(fontWeight: FontWeight.bold, color: colorScheme.onSurface),
                        ),
                        SizedBox(height: 4.h),
                        Text(
                          "Güvenlik gereği açık adres, teklifiniz müşteri tarafından kabul edildiğinde paylaşılacaktır.",
                          style: TextStyle(fontSize: 11, color: colorScheme.onSurface.withOpacity(0.8), height: 1.3),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            SizedBox(height: 24.h),

            // Detaylar (Chips)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _detailChip(Icons.category, job.category),
                _detailChip(Icons.build_outlined, job.displayServiceType),
                if (job.isUrgent) _detailChip(Icons.timer, "Acil"),
                if (job.preferredDateType != null)
                  _detailChip(Icons.event, job.preferredDateType!),
                if (job.preferredTimeRange != null)
                  _detailChip(Icons.schedule, job.preferredTimeRange!),
                _detailChip(
                  Icons.location_on,
                  job.providerVisibleLocation(
                    revealFullAddress: job.paymentStatus == PaymentStatus.odemeAlindi,
                  ),
                ),
                if (job.budgetText.isNotEmpty) _detailChip(Icons.attach_money, job.budgetText),
              ],
            ),

            SizedBox(height: 16.h),
            _buildIntakeDetails(context, job),

            SizedBox(height: 16.h),
            _buildMediaGallery(context, job),

            SizedBox(height: 24.h),

            // Açıklama
            Text("Açıklama", style: textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold, color: colorScheme.onBackground)),
            SizedBox(height: 8.h),
            Builder(
              builder: (context) {
                // DEBUG: Raw description
                debugPrint("RAW_JOB_DESC: ${job.description}");
                debugPrint("CLEAN_JOB_DESC: ${cleanDescription(job.description)}");
                return Text(
                  cleanDescription(job.description),
                  style: TextStyle(color: colorScheme.onBackground.withOpacity(0.9), height: 1.5),
                );
              }
            ),


            SizedBox(height: 24.h),

            _buildPaymentStage(context, job, badgeColor),
            SizedBox(height: 8.h),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const ContractScreen()),
                  );
                },
                icon: const Icon(Icons.description_outlined),
                label: const Text("Sözleşme / Haklar"),
              ),
            ),
            SizedBox(height: 12.h),
            _buildProviderPaymentActions(context, ref, job),
            SizedBox(height: 16.h),
            if (job.isProject) _buildProjectInfo(context, job),

            // Müşteri Bilgileri
            _buildCustomerInfo(ref, job.customerId),
            SizedBox(height: 40.h),

            // TEKLİF VERME ALANI
            if (canSubmitOffer)
            Container(
              padding: EdgeInsets.all(20.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text("Teklifiniz", style: textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold, color: colorScheme.onSurface)),
                  SizedBox(height: 16.h),
                  TextField(
                    controller: _priceController,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      labelText: "Fiyat (TL)",
                      labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                        borderSide: BorderSide(color: colorScheme.onSurface.withOpacity(0.3)),
                      ),
                      focusedBorder: const OutlineInputBorder(
                        borderRadius: BorderRadius.all(Radius.circular(12)),
                        borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
                      ),
                      filled: true,
                      fillColor: colorScheme.surface,
                    ),
                  ),
                  SizedBox(height: 16.h),
            TextField(
              controller: _noteController,
              maxLines: 2,
              decoration: InputDecoration(
                labelText: "Mesajınız (Opsiyonel)",
                hintText: "Örn: 1 saat içinde gelebilirim.",
                labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                hintStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.6)),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: colorScheme.onSurface.withOpacity(0.3)),
                ),
                focusedBorder: const OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(12)),
                  borderSide: BorderSide(color: AppTheme.accentMustard, width: 1.5),
                ),
                filled: true,
                fillColor: colorScheme.surface,
              ),
            ),
            SizedBox(height: 12.h),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: const [
                Icon(Icons.info_outline, size: 18, color: AppTheme.accentMustard),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    "İş detayı eksikse müşteriye fiziki keşif önerebilirsin. Keşif sonrası net fiyat verilir ve fiyat değişebilir.",
                    style: TextStyle(color: AppTheme.textCream, fontSize: 12, height: 1.35),
                  ),
                ),
              ],
            ),
            SizedBox(height: 10.h),
            OutlinedButton.icon(
              onPressed: _isRequestingDiscovery
                  ? null
                  : () async {
                      final currentUser = FirebaseAuth.instance.currentUser;
                      if (currentUser == null) {
                        showThemedSnackBar(context, 'Giriş yapmalısınız', type: FeedbackType.error);
                        return;
                      }
                      _showDiscoveryFeeDialog(job.id, job.customerId, currentUser.uid);
                    },
              icon: const Icon(Icons.map_outlined, color: AppTheme.accentMustard),
              label: const Text("Fiziki keşif öner"),
              style: OutlinedButton.styleFrom(
                side: BorderSide(color: AppTheme.accentMustard.withOpacity(0.6)),
                foregroundColor: AppTheme.accentMustard,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
            ),
                ],
              ),
            )
            else
              Container(
                width: double.infinity,
                padding: EdgeInsets.all(16.w),
                decoration: BoxDecoration(
                  color: AppTheme.surfaceOlive,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
                ),
                child: Text(
                  provider == null
                      ? 'Teklif vermek için usta profiliniz yüklenmelidir.'
                      : 'Bu iş için teklif veremezsiniz (kategori, bölge veya usta izinleri uyuşmuyor).',
                  style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
                ),
              ),
             SizedBox(height: 40.h),
          ],
        ),
      ),
      bottomNavigationBar: canSubmitOffer
          ? Container(
        padding: EdgeInsets.all(24.w),
        decoration: BoxDecoration(color: colorScheme.surface, boxShadow: [BoxShadow(color: colorScheme.shadow, blurRadius: 10, offset: const Offset(0, -5))]),
        child: ElevatedButton(
          onPressed: _isSubmitting ? null : _submitOffer,
          style: ElevatedButton.styleFrom(
            backgroundColor: colorScheme.primary,
            foregroundColor: colorScheme.onPrimary,
            padding: EdgeInsets.symmetric(vertical: 16),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          ),
          child: _isSubmitting
              ? const SizedBox(
                  height: 20,
                  width: 20,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    valueColor: AlwaysStoppedAnimation<Color>(AppTheme.textCream),
                  ),
                )
              : Text("Teklifi Gönder", style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: colorScheme.onPrimary)),
        ),
      )
          : null,
    );
  }

  Widget _buildIntakeDetails(BuildContext context, JobCard job) {
    final textTheme = Theme.of(context).textTheme;
    final colorScheme = Theme.of(context).colorScheme;
    final lines = <String>[];

    if (job.floor != null && job.floor!.trim().isNotEmpty) {
      lines.add('Kat: ${job.floor}');
    }
    if (job.elevatorAvailable != null) {
      lines.add('Asansör: ${job.elevatorAvailable}');
    }
    if (job.parkingAvailable != null) {
      lines.add('Park: ${job.parkingAvailable}');
    }
    if (job.materialProvidedBy != null) {
      lines.add('Malzeme: ${job.materialProvidedBy}');
    }

    final site = job.siteConditions;
    if (site != null) {
      for (final entry in site.entries) {
        if (entry.value == null || entry.value.toString().trim().isEmpty) continue;
        if (['floor', 'elevatorAvailable', 'parkingAvailable', 'propertyType']
            .contains(entry.key)) {
          continue;
        }
        lines.add('${entry.key}: ${entry.value}');
      }
    }

    final answers = job.answers;
    if (answers != null) {
      for (final entry in answers.entries) {
        if (entry.key == 'serviceType' ||
            entry.key == 'urgency' ||
            entry.key == 'preferredDateType' ||
            entry.key == 'preferredTimeRange') {
          continue;
        }
        if (entry.value == null || entry.value.toString().trim().isEmpty) continue;
        lines.add('${entry.key}: ${entry.value}');
      }
    }

    if (lines.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'İş detayları',
          style: textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.bold,
            color: colorScheme.onBackground,
          ),
        ),
        SizedBox(height: 8.h),
        ...lines.map(
          (line) => Padding(
            padding: EdgeInsets.only(bottom: 6.h),
            child: Text(
              line,
              style: TextStyle(color: colorScheme.onBackground.withOpacity(0.9), height: 1.35),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildMediaGallery(BuildContext context, JobCard job) {
    final textTheme = Theme.of(context).textTheme;
    final colorScheme = Theme.of(context).colorScheme;
    final items = job.mediaItems
        .where((item) => (item['url'] as String? ?? '').trim().isNotEmpty)
        .toList();
    final count = items.length;
    final mediaMissing = job.hasMedia && count == 0;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          mediaMissing
              ? 'Fotoğraf / Video'
              : (items.isEmpty ? 'Fotoğraf / Video' : 'Fotoğraf / Video ($count)'),
          style: textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.bold,
            color: colorScheme.onBackground,
          ),
        ),
        SizedBox(height: 12.h),
        if (mediaMissing)
          Text(
            'Medya yüklenemedi veya erişilemiyor.',
            style: TextStyle(color: colorScheme.onBackground.withOpacity(0.7), fontSize: 13),
          )
        else if (items.isEmpty)
          Text(
            'Fotoğraf/video yok',
            style: TextStyle(color: colorScheme.onBackground.withOpacity(0.7), fontSize: 13),
          )
        else
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: items.map((item) {
              final url = item['url'] as String? ?? '';
              final type = item['type'] as String? ?? 'image';
              final isVideo = type == 'video';
              return InkWell(
                onTap: url.isEmpty ? null : () => _openMedia(context, url: url, isVideo: isVideo),
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  width: 92,
                  height: 92,
                  decoration: BoxDecoration(
                    color: AppTheme.surfaceOlive,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(11),
                    child: isVideo
                        ? const Center(
                            child: Icon(Icons.play_circle_outline, color: AppTheme.accentMustard, size: 36),
                          )
                        : CachedNetworkImage(
                            imageUrl: url,
                            fit: BoxFit.cover,
                            placeholder: (_, __) => const Center(
                              child: SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              ),
                            ),
                            errorWidget: (_, __, ___) => const Tooltip(
                              message: 'Medya yüklenemedi veya erişilemiyor.',
                              child: Icon(Icons.broken_image_outlined),
                            ),
                          ),
                  ),
                ),
              );
            }).toList(),
          ),
      ],
    );
  }

  Future<void> _openMedia(
    BuildContext context, {
    required String url,
    required bool isVideo,
  }) async {
    if (url.isEmpty) return;
    if (isVideo) {
      final uri = Uri.parse(url);
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
      }
      return;
    }

    if (!context.mounted) return;
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black,
        insetPadding: const EdgeInsets.all(16),
        child: Stack(
          children: [
            InteractiveViewer(
              child: CachedNetworkImage(imageUrl: url, fit: BoxFit.contain),
            ),
            Positioned(
              top: 8,
              right: 8,
              child: IconButton(
                onPressed: () => Navigator.pop(ctx),
                icon: const Icon(Icons.close, color: Colors.white),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _detailChip(IconData icon, String label) {
    return Chip(
      avatar: Icon(icon, size: 16, color: AppTheme.accentMustard),
      label: Text(label, style: TextStyle(color: Theme.of(context).colorScheme.onSurface)),
      backgroundColor: AppTheme.surfaceOlive,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.35)),
      ),
    );
  }

  Widget _buildPaymentStage(BuildContext context, JobCard job, Color badgeColor) {
    final colorScheme = Theme.of(context).colorScheme;
    final text = switch (job.paymentStage) {
      PaymentStage.cleanzaEscrow => "Ödeme bekliyor",
      PaymentStage.inProgress => "Ödeme alındı • İş devam ediyor",
      PaymentStage.releaseable => "İş bitti • Onay bekliyor",
      PaymentStage.released => "Ödeme aktarıldı",
      PaymentStage.dispute => "İtiraz / keşif",
    };
    final desc = switch (job.paymentStage) {
      PaymentStage.cleanzaEscrow =>
          "Adres ve iletişim kilitli. Ödeme yapılınca açılır.",
      PaymentStage.inProgress =>
          "Ödeme Cleanza kasada, iş sürüyor.",
      PaymentStage.releaseable =>
          "Müşteri onayına gönderildi, ödeme serbest bırakılabilir.",
      PaymentStage.released => "İş kapandı, ödeme ustaya aktarıldı.",
      PaymentStage.dispute =>
          "Fiziki keşif / inceleme sürecinde.",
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
        return Colors.red.shade500;
      case PaymentStage.inProgress:
        return Colors.amber.shade500;
      case PaymentStage.releaseable:
      case PaymentStage.released:
        return Colors.green.shade500;
      case PaymentStage.dispute:
        return Colors.red.shade600;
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

  Widget _buildCustomerInfo(WidgetRef ref, String customerId) {
    final customerAsync = ref.watch(userByIdProvider(customerId));

    return customerAsync.when(
      data: (user) {
        if (user == null) return const SizedBox.shrink();
        final colorScheme = Theme.of(context).colorScheme;
        return Container(
          width: double.infinity,
          padding: EdgeInsets.all(16.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text("Müşteri Bilgisi", style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold, color: colorScheme.onSurface)),
              SizedBox(height: 8.h),
              Text(user.displayName ?? "Müşteri", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: colorScheme.onSurface)),
              SizedBox(height: 4.h),
              Text(user.city != null ? "${user.district ?? ""} ${user.city}" : "Konum belirtilmedi", style: TextStyle(color: colorScheme.onSurface.withOpacity(0.8), fontSize: 13)),
              if ((user.bio ?? "").isNotEmpty) ...[
                SizedBox(height: 8.h),
                Text(user.bio!, style: TextStyle(color: colorScheme.onSurface.withOpacity(0.9), fontSize: 13, height: 1.4)),
              ],
            ],
          ),
        );
      },
      loading: () => Center(child: CircularProgressIndicator()),
      error: (err, _) => Text("Müşteri bilgisi alınamadı: $err", style: TextStyle(color: Theme.of(context).colorScheme.error)),
    );
  }
  Future<void> _showDiscoveryFeeDialog(String jobId, String customerId, String providerId) async {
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
