import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../widgets/phone_verification_gate.dart';
import '../core/trust/trust_validation.dart';
import '../core/layout/customer_flow_layout.dart';
import '../models/job_card.dart';
import '../core/utils/safe_dropdown.dart';
import '../utils/turkish_cities.dart';
import 'job_detail_screen.dart';

class OfferScreen extends ConsumerStatefulWidget {
  final String serviceName; // Örn: Su Tesisatı
  final Map<String, dynamic>?
  discoveryAnswers; // Keşif modülünden gelen veriler
  final String? selectedDate; // Kullanıcının seçtiği tarih (Bugün, Yarın, vs.)
  final String? formattedDescription;

  const OfferScreen({
    super.key,
    required this.serviceName,
    this.discoveryAnswers,
    this.selectedDate,
    this.formattedDescription,
  });

  @override
  ConsumerState<OfferScreen> createState() => _OfferScreenState();
}

class _OfferScreenState extends ConsumerState<OfferScreen> {
  bool _isSubmitting = false;
  double? _cachedPrice;
  String? _selectedCity;
  String? _selectedDistrict;
  final _addressController = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final user = ref.read(currentUserModelProvider).value;
      if (user == null || !mounted) return;
      setState(() {
        final location = TurkishCities.normalizeLocationPair(
          city: user.city,
          district: user.district,
        );
        _selectedCity = location.city;
        _selectedDistrict = location.district;
        _addressController.text = user.address ?? '';
      });
    });
  }

  @override
  void dispose() {
    _addressController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bg = AppTheme.backgroundOlive;
    final surface = AppTheme.surfaceOlive;
    final primary = AppTheme.accentMustard;
    final text = AppTheme.textCream;
    final serviceTypesAsync = ref.watch(serviceTypesProvider);
    final services = serviceTypesAsync.asData?.value ?? [];

    // Eğer keşif verisi varsa fiyat gösterme (henüz teklif yok)
    final bool isDiscoveryFlow =
        widget.discoveryAnswers != null && widget.discoveryAnswers!.isNotEmpty;
    final price = isDiscoveryFlow ? null : _estimatePrice(services);

    final hasPrice = price != null;
    final priceText = hasPrice
        ? "₺${price.toStringAsFixed(0)}"
        : (isDiscoveryFlow ? "Teklif Bekleniyor" : "Veri toplanıyor");

    return Scaffold(
      backgroundColor: bg,

      // --- APP BAR ---
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Teklifiniz Hazır',
      ),

      // --- İÇERİK ---
      body: CustomerFlowContent(
        child: Column(
          children: [
            // 1. FİYAT KARTI (Vurgulu Alan)
            Container(
              width: double.infinity,
              padding: EdgeInsets.symmetric(vertical: 24, horizontal: 20),
              decoration: BoxDecoration(
                color: surface,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withOpacity(0.35),
                ),
                boxShadow: [
                  BoxShadow(
                    color: AppTheme.backgroundOlive.withOpacity(0.35),
                    blurRadius: 12,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: Column(
                children: [
                  Text(
                    widget.serviceName,
                    style: TextStyle(
                      color: text,
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    priceText,
                    style: TextStyle(
                      color: text,
                      fontSize: hasPrice ? 32 : 20,
                      fontWeight: hasPrice ? FontWeight.w800 : FontWeight.w600,
                      letterSpacing: hasPrice ? -1 : 0,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Container(
                    padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: primary.withOpacity(0.18),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      hasPrice
                          ? "Ortalama piyasa fiyatıdır"
                          : (isDiscoveryFlow
                                ? "Keşif verilerinize göre size özel fiyat teklifleri oluşturulacak"
                                : "Konum ve talep verisi biriktikçe ortalama fiyatı göstereceğiz"),
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: primary,
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                  if (!hasPrice) ...[
                    SizedBox(height: 12.h),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(
                          Icons.info_outline,
                          size: 18,
                          color: AppTheme.textCream,
                        ),
                        SizedBox(width: 8.w),
                        Expanded(
                          child: Text(
                            isDiscoveryFlow
                                ? "Cevaplarınız ve fotoğraflarınız ustalara iletildikten sonra en doğru fiyat tekliflerini alacaksınız."
                                : "Bölge, geçmiş talep ve ustaların verdiği fiyatlar yeterli sayıya ulaştığında ortalama tutarı burada paylaşacağız.",
                            style: TextStyle(
                              color: text.withOpacity(0.85),
                              fontSize: 12,
                              height: 1.4,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),

            SizedBox(height: 24.h),

            Text(
              'Hizmet Konumu',
              style: TextStyle(
                color: text,
                fontWeight: FontWeight.bold,
                fontSize: 16,
              ),
            ),
            SizedBox(height: 12.h),
            SafeDropdownButtonFormField(
              name: 'offer-city',
              value: _selectedCity,
              normalizeAsCity: true,
              decoration: InputDecoration(
                labelText: 'İl',
                labelStyle: TextStyle(color: text.withOpacity(0.7)),
                filled: true,
                fillColor: surface,
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: text.withOpacity(0.25)),
                ),
              ),
              dropdownColor: surface,
              style: TextStyle(color: text),
              items: TurkishCities.allCities,
              onChanged: (city) {
                setState(() {
                  _selectedCity = city;
                  final districts = TurkishCities.districtsForCity(city);
                  _selectedDistrict = districts.isNotEmpty
                      ? districts.first
                      : null;
                });
              },
            ),
            SizedBox(height: 12.h),
            SafeDropdownButtonFormField(
              name: 'offer-district',
              value: _selectedDistrict,
              cityForDistrict: _selectedCity,
              decoration: InputDecoration(
                labelText: 'İlçe',
                labelStyle: TextStyle(color: text.withOpacity(0.7)),
                filled: true,
                fillColor: surface,
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: text.withOpacity(0.25)),
                ),
              ),
              dropdownColor: surface,
              style: TextStyle(color: text),
              items: TurkishCities.districtsForCity(_selectedCity),
              onChanged: _selectedCity == null
                  ? null
                  : (district) => setState(() => _selectedDistrict = district),
            ),
            SizedBox(height: 12.h),
            TextField(
              controller: _addressController,
              style: TextStyle(color: text),
              decoration: InputDecoration(
                labelText: 'Adres / Konum',
                hintText: 'Mahalle, sokak, bina no',
                labelStyle: TextStyle(color: text.withOpacity(0.7)),
                filled: true,
                fillColor: surface,
                prefixIcon: const Icon(Icons.location_on_outlined),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: text.withOpacity(0.25)),
                ),
              ),
            ),

            SizedBox(height: 24.h),

            // 3. GÜVENLİK UYARISI (Ödeme Kilidi)
            // Dokümandaki "Adres ödeme yapılmadan gizli kalır" kuralı için.
            Container(
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: primary.withOpacity(0.12),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: primary.withOpacity(0.35)),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.lock_outline_rounded,
                    color: AppTheme.accentMustard,
                  ),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          "Adresiniz Gizli Tutuluyor",
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            color: text,
                          ),
                        ),
                        SizedBox(height: 2.h),
                        Text(
                          "Ödemeyi onaylayana kadar açık adresiniz ustayla paylaşılmaz.",
                          style: TextStyle(
                            color: text.withOpacity(0.85),
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),

      // --- ALT BUTON (ONAYLA) ---
      bottomNavigationBar: CustomerFlowBottomBar(
        backgroundColor: surface,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: _isSubmitting
                    ? null
                    : () async {
                        if (_isSubmitting) return;
                        setState(() => _isSubmitting = true);
                        try {
                          final user = ref.read(currentUserModelProvider).value;
                          if (user == null) {
                            showThemedSnackBar(
                              context,
                              "Bu işlem için müşteri hesabı gerekir.",
                              type: FeedbackType.error,
                            );
                            setState(() => _isSubmitting = false);
                            return;
                          }

                          final phoneOk = await requireVerifiedPhoneBefore(
                            context: context,
                            ref: ref,
                            user: user,
                          );
                          if (!phoneOk || !mounted) {
                            setState(() => _isSubmitting = false);
                            return;
                          }

                          final refreshedUser =
                              ref.read(currentUserModelProvider).valueOrNull ??
                              user;
                          final fullAddress = _addressController.text.trim();
                          String description =
                              widget.formattedDescription ??
                              "Hizmet talebi - ${widget.serviceName}";

                          final payloadError =
                              TrustValidation.validateJobCreatePayload(
                                customerId: refreshedUser.uid,
                                category: widget.serviceName,
                                city: _selectedCity,
                                district: _selectedDistrict,
                                fullAddress: fullAddress,
                                description: description,
                              );
                          if (payloadError != null) {
                            showThemedSnackBar(
                              context,
                              payloadError,
                              type: FeedbackType.error,
                            );
                            setState(() => _isSubmitting = false);
                            return;
                          }

                          final trustError =
                              TrustValidation.validateCustomerCanCreateJob(
                                email: refreshedUser.email,
                                phoneNumber: refreshedUser.phoneNumber,
                                phoneVerified: refreshedUser.isPhoneVerified,
                                city: _selectedCity,
                                district: _selectedDistrict,
                                fullAddress: fullAddress,
                                category: widget.serviceName,
                                description: description,
                              );
                          if (trustError != null) {
                            showThemedSnackBar(
                              context,
                              trustError,
                              type: FeedbackType.error,
                            );
                            setState(() => _isSubmitting = false);
                            return;
                          }

                          final normalizedPhone =
                              TrustValidation.normalizeTurkishPhone(
                                refreshedUser.phoneNumber,
                              );
                          List<String> imageUrls = [];

                          if (widget.discoveryAnswers != null) {
                            // Resimleri ayıkla
                            widget.discoveryAnswers!.forEach((key, value) {
                              if (value is List) {
                                for (var item in value) {
                                  if (item is String &&
                                      (item.endsWith('.jpg') ||
                                          item.endsWith('.png') ||
                                          item.startsWith('/'))) {
                                    imageUrls.add(item);
                                  }
                                }
                              } else if (value is String &&
                                  (value.endsWith('.jpg') ||
                                      value.startsWith('/'))) {
                                imageUrls.add(value);
                              }
                            });

                            // Eğer description gelmediyse eski mantık (fallback)
                            // NOT: Bu fallback artık teknik key isimlerini (q_main_type gibi) göstermiyor
                            // Sadece okunabilir cevapları listeler
                            if (widget.formattedDescription == null) {
                              StringBuffer sb = StringBuffer();
                              sb.writeln("Hizmet Detayları:");
                              widget.discoveryAnswers!.forEach((key, value) {
                                // Fotoğraf ve image içeren key'leri atla
                                if (!key.contains("foto") &&
                                    !key.contains("image") &&
                                    !key.contains("photo") &&
                                    !(value is List &&
                                        value.any(
                                          (v) => v.toString().endsWith('.jpg'),
                                        ))) {
                                  // Sadece cevapları göster, teknik key isimlerini (q_ ile başlayanlar) gizle
                                  final displayValue = value is List
                                      ? value.join(", ")
                                      : value.toString();
                                  if (displayValue.isNotEmpty) {
                                    sb.writeln("• $displayValue");
                                  }
                                }
                              });
                              description = sb.toString();
                            }
                          }

                          // Tarih hesapla
                          DateTime? scheduledDate;
                          if (widget.selectedDate != null) {
                            final now = DateTime.now();
                            if (widget.selectedDate == 'Bugün') {
                              scheduledDate = now;
                            } else if (widget.selectedDate == 'Yarın') {
                              scheduledDate = now.add(const Duration(days: 1));
                            } else {
                              final parsed = DateTime.tryParse(
                                widget.selectedDate!,
                              );
                              if (parsed != null) {
                                scheduledDate = DateTime(
                                  parsed.year,
                                  parsed.month,
                                  parsed.day,
                                );
                              } else {
                                scheduledDate = now.add(
                                  const Duration(days: 2),
                                );
                              }
                            }
                          }

                          final job = JobCard(
                            id: const Uuid().v4(),
                            customerId: user.uid,
                            customerName: refreshedUser.abbreviatedPublicName,
                            title: widget.serviceName,
                            description: description,
                            category: widget.serviceName,
                            subCategory: null,
                            status: JobStatus.pending,
                            priority: JobPriority.normal,
                            jobType: JobType.onarim,
                            urgency: JobUrgency.planli,
                            materialStatus: MaterialStatus.malzemesiz,
                            equipmentNeed: EquipmentNeed.gereksiz,
                            paymentStatus: PaymentStatus.odemeAlinmadi,
                            riskTags: const [],
                            location: fullAddress,
                            fullAddress: fullAddress,
                            customerPhone: normalizedPhone,
                            city: _selectedCity,
                            district: _selectedDistrict,
                            neighborhood: null,
                            coordinates: null,
                            budgetMin: null,
                            budgetMax: null,
                            agreedPrice: price,
                            createdAt: DateTime.now(),
                            updatedAt: DateTime.now(),
                            scheduledDate: scheduledDate,
                            completedDate: null,
                            imageUrls: imageUrls.isNotEmpty
                                ? imageUrls
                                : const [],
                            customerNote: null,
                            providerNote: null,
                            rating: null,
                          );

                          final jobId = await ref
                              .read(firestoreServiceProvider)
                              .createJob(job);
                          ref.invalidate(customerJobsProvider(user.uid));
                          ref.invalidate(pendingJobsProvider);

                          if (mounted) {
                            showThemedSnackBar(
                              context,
                              "Talep oluşturuldu, ustalara iletildi.",
                              type: FeedbackType.success,
                            );
                            Navigator.pushAndRemoveUntil(
                              context,
                              MaterialPageRoute(
                                builder: (_) => JobDetailScreen(jobId: jobId),
                              ),
                              (_) => false,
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
                          if (mounted) setState(() => _isSubmitting = false);
                        }
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: primary,
                  foregroundColor: AppTheme.backgroundOlive,
                  padding: EdgeInsets.symmetric(
                    vertical: CustomerFlowLayout.buttonVerticalPadding(context),
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: CustomerFlowLayout.buttonRadius(context),
                  ),
                  elevation: 0,
                  minimumSize: const Size(double.infinity, 44),
                ),
                child: Text(
                  "Ustayı Çağır",
                  style: TextStyle(
                    fontSize: CustomerFlowLayout.buttonFontSize(context),
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
            SizedBox(height: CustomerFlowLayout.isWide(context) ? 6 : 8.h),
            Text(
              "Ücretsiz iptal hakkınız saklıdır.",
              style: TextStyle(
                color: text.withValues(alpha: 0.7),
                fontSize: CustomerFlowLayout.subtitleFontSize(context),
              ),
            ),
            TextButton(
              onPressed: () => Navigator.pop(context),
              style: TextButton.styleFrom(
                foregroundColor: text.withValues(alpha: 0.8),
                padding: const EdgeInsets.symmetric(
                  vertical: 4,
                  horizontal: 12,
                ),
                minimumSize: const Size(0, 36),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.arrow_back_ios,
                    size: 12,
                    color: text.withValues(alpha: 0.8),
                  ),
                  SizedBox(width: 4.w),
                  Text(
                    "Geri Dön",
                    style: TextStyle(
                      fontSize: CustomerFlowLayout.subtitleFontSize(context),
                      fontWeight: FontWeight.w500,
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

  double? _estimatePrice(List<Map<String, dynamic>> services) {
    if (_cachedPrice != null) return _cachedPrice;
    final service = services.firstWhere(
      (s) => (s['name'] as String?) == widget.serviceName,
      orElse: () => <String, dynamic>{},
    );

    // Ortalama fiyatı göstermek için yeterli veri olup olmadığını kontrol et
    final int sampleSize = (service['sampleSize'] as num?)?.toInt() ?? 0;
    final bool hasEnoughData = sampleSize >= 25; // zamanla dolacak eşik
    if (!hasEnoughData) return null;

    final double unitPrice = (service['unitPrice'] as num?)?.toDouble() ?? 12.0;
    final double extraPerRoom =
        (service['extraPerRoom'] as num?)?.toDouble() ?? 150.0;
    // Basit varsayılan: 90 m2, 3 oda
    final estimate = (90 * unitPrice) + (3 * extraPerRoom);
    _cachedPrice = estimate;
    return estimate;
  }
}
