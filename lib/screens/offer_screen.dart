import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import 'home_screen.dart';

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
      appBar: AppBar(
        backgroundColor: bg,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.close_rounded, color: AppTheme.textCream),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          "Teklifiniz Hazır",
          style: TextStyle(color: text, fontWeight: FontWeight.bold),
        ),
        centerTitle: true,
      ),

      // --- İÇERİK ---
      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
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

            SizedBox(height: 32.h),

            // 2. ÖNERİLEN USTA KARTI (Şimdilik gizli - sistemde usta yoksa yanıltmamak için)
            SizedBox(height: 32.h),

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
      bottomNavigationBar: Container(
        padding: const EdgeInsets.fromLTRB(24, 16, 24, 32),
        decoration: BoxDecoration(
          color: surface,
          boxShadow: [
            BoxShadow(
              color: AppTheme.backgroundOlive.withOpacity(0.35),
              blurRadius: 12,
              offset: const Offset(0, -6),
            ),
          ],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ElevatedButton(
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
                            "Giriş yapmalısınız",
                            type: FeedbackType.error,
                          );
                          setState(() => _isSubmitting = false);
                          return;
                        }

                        // Keşif verilerini hazırla
                        String description =
                            widget.formattedDescription ??
                            "Hizmet talebi - ${widget.serviceName}";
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
                              scheduledDate = now.add(const Duration(days: 2));
                            }
                          }
                        }

                        final job = JobCard(
                          id: const Uuid().v4(),
                          customerId: user.uid,
                          title: widget.serviceName,
                          description: description,
                          category: widget.serviceName,
                          subCategory: null,
                          status: JobStatus.pending,
                          priority: JobPriority.normal,
                          jobType: JobType.ariza,
                          urgency: JobUrgency.planli,
                          materialStatus: MaterialStatus.malzemesiz,
                          equipmentNeed: EquipmentNeed.gereksiz,
                          paymentStatus: PaymentStatus.odemeAlinmadi,
                          riskTags: const [],
                          location: user.address ?? "Konum belirtilmedi",
                          city: user.city,
                          district: user.district,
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

                        await ref.read(firestoreServiceProvider).createJob(job);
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
                              builder: (_) => const HomeScreen(),
                            ),
                            (route) => false,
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
                padding: EdgeInsets.symmetric(vertical: 18),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                elevation: 0,
                minimumSize: const Size(double.infinity, 56),
              ),
              child: const Text(
                "Ustayı Çağır",
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
              ),
            ),
            SizedBox(height: 12.h),
            Text(
              "Ücretsiz iptal hakkınız saklıdır.",
              style: TextStyle(color: text.withOpacity(0.7), fontSize: 12),
            ),
            SizedBox(height: 8.h),
            TextButton(
              onPressed: () => Navigator.pop(context),
              style: TextButton.styleFrom(
                foregroundColor: text.withOpacity(0.8),
                padding: EdgeInsets.symmetric(vertical: 8, horizontal: 16),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.arrow_back_ios, size: 14, color: text.withOpacity(0.8)),
                  SizedBox(width: 4.w),
                  Text(
                    "Geri Dön",
                    style: TextStyle(
                      fontSize: 14,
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
