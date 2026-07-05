import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lottie/lottie.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import 'chat_detail_screen.dart';
import 'payment_methods_screen.dart';
import 'payment_webview_screen.dart';
import '../core/theme/app_theme.dart';
import '../core/marketplace/customer_job_status_banner.dart';
import '../core/marketplace/job_address_privacy.dart';
import '../core/marketplace/job_kind.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/provider_rating_resolver.dart';
import '../core/marketplace/provider_summary_builder.dart';
import '../core/users/public_display_name.dart';
import '../widgets/customer/customer_job_status_panel.dart';
import '../widgets/customer/customer_job_timeline.dart';
import '../widgets/customer/incoming_provider_offer_card.dart';
import '../widgets/customer/provider_star_rating.dart';
import '../services/paytr_service.dart';
import '../utils/feedback_utils.dart';
import '../widgets/customer/customer_job_actions_bar.dart';
import '../widgets/marketplace/job_status_chip.dart';
import 'contract_screen.dart';

class JobDetailScreen extends ConsumerWidget {
  final String? jobId;
  final String? serviceName;

  const JobDetailScreen({super.key, this.jobId, this.serviceName});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (jobId != null) {
      final jobAsync = ref.watch(jobByIdProvider(jobId!));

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
          body: Center(child: CircularProgressIndicator()),
        ),
        error: (err, stack) => Scaffold(
          appBar: AppBar(title: const Text("Hata")),
          body: Center(child: Text('Hata: $err')),
        ),
      );
    }

    return _buildJobDetailWithServiceName(context, serviceName ?? 'İş Detayı');
  }

  void _showSuccessAnimation(BuildContext context) {
    showDialog(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => Center(
        child: Container(
          padding: EdgeInsets.all(16.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppTheme.accentMustard.withOpacity(0.6)),
          ),
          width: 260,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Lottie.network(
                'https://assets8.lottiefiles.com/packages/lf20_jbrw3hcz.json',
                repeat: false,
                width: 180,
              ),
              SizedBox(height: 12.h),
              const Text(
                "Başarıyla Tamamlandı",
                style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold, fontSize: 18),
              ),
              SizedBox(height: 8.h),
              Text(
                "Ödeme onaylandı ve işlem tamamlandı.",
                textAlign: TextAlign.center,
                style: TextStyle(color: AppTheme.textCream.withOpacity(0.8)),
              ),
              SizedBox(height: 12.h),
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text("Kapat", style: TextStyle(color: AppTheme.textCream)),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildJobDetail(BuildContext context, WidgetRef ref, JobCard job) {
    final isPaid = job.paymentStatus == PaymentStatus.odemeAlindi;
    final locationText = JobAddressPrivacy.providerLocationLabel(
      job,
      viewerUid: ref.watch(currentUserModelProvider).value?.uid,
      isCustomer: true,
    );

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('İş Detayı'),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppTheme.textCream),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildSectionTitle('İş Özeti'),
            SizedBox(height: 12.h),
            Text(
              job.title,
              style: const TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
            SizedBox(height: 14.h),
            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.location_on_outlined, color: AppTheme.accentMustard),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Text(
                      locationText,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        color: AppTheme.textCream,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            SizedBox(height: 14.h),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _detailChip(Icons.category, job.category),
                _detailChip(Icons.attach_money, job.budgetText),
                JobStatusChip(job: job),
                if (JobKind.isEmergency(job))
                  _detailChip(Icons.flash_on_rounded, JobStatusMapper.urgencyLabel(job)),
              ],
            ),

            SizedBox(height: 28.h),
            _buildSectionTitle('Açıklama'),
            SizedBox(height: 10.h),
            Text(
              job.description,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
                height: 1.5,
              ),
            ),

            if (job.isProject) ...[
              SizedBox(height: 16.h),
              Container(
                width: double.infinity,
                padding: EdgeInsets.all(12.w),
                decoration: BoxDecoration(
                  color: AppTheme.surfaceOlive,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.groups_3, color: AppTheme.accentMustard),
                    SizedBox(width: 12.w),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Proje / Ekip İşi',
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          if (job.requiredCrew != null)
                            Padding(
                              padding: const EdgeInsets.only(top: 4),
                              child: Text(
                                '${job.requiredCrew}+ usta veya ekip gerekebilir.',
                                style: TextStyle(
                                  color: AppTheme.textCream.withValues(alpha: 0.8),
                                  fontSize: 12.5,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],

            SizedBox(height: 24.h),
            _buildSectionTitle('Durum'),
            SizedBox(height: 10.h),
            CustomerJobTimeline(job: job),
            SizedBox(height: 12.h),
            CustomerJobStatusPanel(job: job),
            SizedBox(height: 12.h),
            _buildPaymentStage(context, job),

            SizedBox(height: 16.h),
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
                label: const Text('Sözleşme / Haklar', style: TextStyle(color: AppTheme.textCream)),
              ),
            ),
            _buildDiscoveryProposalSection(context, ref, job, isPaid),
            _buildPaymentActions(context, ref, job),

            if (job.providerId != null && job.providerId!.isNotEmpty && isPaid) ...[
              SizedBox(height: 28.h),
              _buildAssignedProviderSection(context, ref, job.providerId!),
            ],

            SizedBox(height: 28.h),
            _buildOffersSection(context, ref, job),
            SizedBox(height: 24.h),
            CustomerJobActionsBar(job: job),
          ],
        ),
      ),
    );
  }

  Widget _buildSectionTitle(String title) {
    return Text(
      title,
      style: const TextStyle(
        fontWeight: FontWeight.bold,
        fontSize: 16,
        color: AppTheme.textCream,
      ),
    );
  }

  Widget _buildJobDetailWithServiceName(BuildContext context, String serviceName) {
    const Color kNavyBlue = AppTheme.textCream;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text("Sipariş Detayı", style: TextStyle(color: AppTheme.textCream)),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppTheme.textCream),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(20.w),
        child: Column(
          children: [
            Container(
              padding: EdgeInsets.all(20.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(16),
                boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.12), blurRadius: 10)],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text("Sipariş #29381", style: TextStyle(color: Colors.grey[400])),
                      Container(
                        padding: EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(color: Colors.green.shade50, borderRadius: BorderRadius.circular(8)),
                        child: Text("Aktif", style: TextStyle(color: Colors.green.shade700, fontWeight: FontWeight.bold, fontSize: 12)),
                      ),
                    ],
                  ),
                  SizedBox(height: 20.h),

                  Text(serviceName, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: kNavyBlue)),
                  SizedBox(height: 20.h),
                  Divider(color: AppTheme.secondaryGrey.withOpacity(0.5)),
                  SizedBox(height: 20.h),

                  _infoRow(Icons.calendar_today, "Tarih", "Bugün, 14:30"),
                  SizedBox(height: 16.h),
                  _infoRow(Icons.location_on_outlined, "Adres", "Karşıyaka, Bostanlı Mah. 123. Sok"),
                  SizedBox(height: 16.h),
                  _infoRow(Icons.notes, "Not", "Musluk altından su sızdırıyor, acil."),

                  SizedBox(height: 20.h),
                  Divider(color: AppTheme.secondaryGrey.withOpacity(0.5)),
                  SizedBox(height: 20.h),

                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text("Toplam Tutar", style: TextStyle(fontWeight: FontWeight.bold, color: AppTheme.textCream)),
                      const Text("₺750", style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AppTheme.accentMustard)),
                    ],
                  ),
                ],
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
      label: Text(label, style: const TextStyle(color: AppTheme.textCream)),
      backgroundColor: AppTheme.surfaceOlive,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.35)),
      ),
    );
  }

  Widget _buildPaymentStage(BuildContext context, JobCard job) {
    final badgeColor = _paymentColor(job.paymentStage);
    final text = CustomerJobStatusBanner.paymentStageLabel(job.paymentStage);
    final desc = switch (job.paymentStage) {
      PaymentStage.cleanzaEscrow => 'Teklif onayı sonrası ödeme adımına geçilir.',
      PaymentStage.inProgress => 'Ödeme güvenli kasada, iş sürüyor.',
      PaymentStage.releaseable => 'İş tamamlandı. Onay vererek ödemeyi serbest bırakabilirsiniz.',
      PaymentStage.released => 'İş kapandı, ödeme ustaya aktarıldı.',
      PaymentStage.dispute => 'Fiziki keşif veya inceleme süreci devam ediyor.',
    };

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: badgeColor.withValues(alpha: 0.18),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              text,
              style: TextStyle(
                color: badgeColor,
                fontWeight: FontWeight.bold,
                fontSize: 12,
              ),
            ),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: Text(
              desc,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.78),
                fontSize: 12,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Color _paymentColor(PaymentStage stage) {
    switch (stage) {
      case PaymentStage.cleanzaEscrow:
        return AppTheme.secondaryGrey;
      case PaymentStage.inProgress:
        return AppTheme.accentMustard;
      case PaymentStage.releaseable:
      case PaymentStage.released:
        return AppTheme.accentMustard;
      case PaymentStage.dispute:
        return AppTheme.secondaryGrey;
    }
  }

  Widget _buildPaymentActions(BuildContext context, WidgetRef ref, JobCard job) {
    final currentUser = ref.watch(currentUserModelProvider).value;
    final isOwner = currentUser?.uid == job.customerId;
    if (!isOwner) return const SizedBox.shrink();

    final colorScheme = Theme.of(context).colorScheme;

    if (job.paymentStage == PaymentStage.releaseable) {
      return Row(
        children: [
          Expanded(
            child: ElevatedButton.icon(
              onPressed: () async {
                try {
                  await ref.read(firestoreServiceProvider).releasePayment(job.id);
                  if (context.mounted) {
                    showThemedSnackBar(context, "Ödeme ustaya aktarıldı.", type: FeedbackType.success);
                    _showSuccessAnimation(context);
                  }
                } catch (e) {
                  if (context.mounted) {
                    showThemedSnackBar(context, "Ödeme serbest bırakılamadı: $e", type: FeedbackType.error);
                  }
                }
              },
              icon: const Icon(Icons.check_circle),
              label: const Text("Ödemeyi Onayla"),
              style: ElevatedButton.styleFrom(
                backgroundColor: colorScheme.primary,
                foregroundColor: colorScheme.onPrimary,
                padding: EdgeInsets.symmetric(vertical: 12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
            ),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: OutlinedButton.icon(
              onPressed: () async {
                try {
                  await ref.read(firestoreServiceProvider).openDispute(job.id);
                  if (context.mounted) {
                    showThemedSnackBar(context, "İtiraz açıldı, fiziki keşif yönlendirilecek.", type: FeedbackType.info);
                  }
                } catch (e) {
                  if (context.mounted) {
                    showThemedSnackBar(context, "İtiraz açılamadı: $e", type: FeedbackType.error);
                  }
                }
              },
              icon: const Icon(Icons.report_gmailerrorred),
              label: const Text("Sorun var / Keşif iste"),
              style: OutlinedButton.styleFrom(
                side: BorderSide(color: colorScheme.error.withOpacity(0.5)),
                foregroundColor: colorScheme.error,
                padding: EdgeInsets.symmetric(vertical: 12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
            ),
          ),
        ],
      );
    }

    if (job.paymentStage == PaymentStage.dispute) {
      return Container(
        width: double.infinity,
        padding: EdgeInsets.all(12.w),
        decoration: BoxDecoration(
          color: colorScheme.error.withOpacity(0.08),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: colorScheme.error.withOpacity(0.4)),
        ),
        child: Row(
          children: [
            Icon(Icons.warning_amber_rounded, color: colorScheme.error),
            SizedBox(width: 10.w),
            Expanded(
              child: Text(
                "İtiraz sürecindesiniz. Fiziki keşif sonrası ödeme güncellenecek.",
                style: TextStyle(color: colorScheme.onBackground.withOpacity(0.85)),
              ),
            ),
          ],
        ),
      );
    }

    return const SizedBox.shrink();
  }

  Widget _infoRow(IconData icon, String label, String value) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 20, color: Colors.grey),
        SizedBox(width: 12.w),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: TextStyle(color: Colors.grey[500], fontSize: 12)),
              SizedBox(height: 2.h),
              Text(value, style: const TextStyle(color: Colors.black87, fontWeight: FontWeight.w500)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildOffersSection(BuildContext context, WidgetRef ref, JobCard job) {
    final currentUser = ref.watch(currentUserModelProvider).value;
    final isOwner = currentUser?.uid == job.customerId;
    final offersAsync = ref.watch(jobOffersProvider(job.id));

    if (!isOwner) {
      return const SizedBox.shrink();
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _buildSectionTitle('Gelen Teklifler'),
        SizedBox(height: 12.h),
        offersAsync.when(
          data: (offers) {
            if (offers.isEmpty) {
              return Container(
                width: double.infinity,
                padding: EdgeInsets.all(16.w),
                decoration: BoxDecoration(
                  color: AppTheme.surfaceOlive,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
                ),
                child: Text(
                  'Henüz teklif bulunmuyor. Ustalar teklif verdikçe burada görünecek.',
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85)),
                ),
              );
            }

            return ListView.separated(
              separatorBuilder: (_, __) => SizedBox(height: 16.h),
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: offers.length,
              itemBuilder: (context, index) {
                final offer = offers[index];
                final providerId = offer['providerId'] as String? ?? '';
                final price = (offer['price'] as num?)?.toDouble() ?? 0;
                final note = offer['note'] as String?;
                final status = offer['status'] as String? ?? 'pending';

                return IncomingProviderOfferCard(
                  providerId: providerId,
                  price: price,
                  note: note,
                  status: status,
                  onAccept: () async {
                    try {
                      if (currentUser == null || currentUser.uid != job.customerId) {
                        showThemedSnackBar(
                          context,
                          'Bu teklifi sadece iş sahibi onaylayabilir.',
                          type: FeedbackType.error,
                        );
                        return;
                      }

                      showDialog(
                        context: context,
                        barrierDismissible: false,
                        builder: (c) => const Center(
                          child: CircularProgressIndicator(color: AppTheme.accentMustard),
                        ),
                      );

                      final String merchantOid = '${job.id}_${DateTime.now().millisecondsSinceEpoch}';
                      final String userAddress =
                          job.location.isNotEmpty ? job.location : 'Teslimat Adresi';

                      final safeUser = currentUser;
                      final email =
                          safeUser.email.isNotEmpty ? safeUser.email : 'musteri@cleanza.com';
                      final phone = safeUser.phoneNumber ?? '905555555555';
                      final name = safeUser.legalFullName.isNotEmpty ? safeUser.legalFullName : 'Müşteri';

                      final paytrService = PaytrService();
                      final token = await paytrService.getPaymentToken(
                        amount: price,
                        userEmail: email,
                        userName: name,
                        userAddress: userAddress,
                        userPhone: phone,
                        merchantOid: merchantOid,
                      );

                      Navigator.pop(context);

                      if (!context.mounted) return;
                      final bool? success = await Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => PaymentWebviewScreen(token: token),
                        ),
                      );

                      if (success == true) {
                        try {
                          await ref.read(firestoreServiceProvider).acceptOffer(
                                offerId: offer['id'] as String,
                                jobId: job.id,
                                providerId: providerId,
                                paymentReceived: true,
                              );

                          ref.invalidate(jobByIdProvider(job.id));
                          ref.invalidate(jobOffersProvider(job.id));

                          if (context.mounted) {
                            showThemedSnackBar(
                              context,
                              'Ödeme başarılı! İş başladı.',
                              type: FeedbackType.success,
                            );
                            _showSuccessAnimation(context);
                          }
                        } catch (verifyErr) {
                          if (context.mounted) {
                            showThemedSnackBar(
                              context,
                              'Ödeme alındı fakat sistem onayı sırasında hata: $verifyErr',
                              type: FeedbackType.warning,
                            );
                          }
                        }
                      } else {
                        if (context.mounted) {
                          showThemedSnackBar(
                            context,
                            'Ödeme tamamlanamadı veya iptal edildi.',
                            type: FeedbackType.warning,
                          );
                        }
                      }
                    } catch (e) {
                      Navigator.pop(context);
                      if (context.mounted) {
                        showThemedSnackBar(
                          context,
                          'Ödeme başlatılamadı: $e',
                          type: FeedbackType.error,
                        );
                      }
                    }
                  },
                );
              },
            );
          },
          loading: () => const Center(
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          ),
          error: (err, _) => Text(
            'Teklifler yüklenemedi',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.8)),
          ),
        ),
      ],
    );
  }

  Widget _buildAssignedProviderSection(
    BuildContext context,
    WidgetRef ref,
    String providerId,
  ) {
    final providerAsync = ref.watch(userByIdProvider(providerId));

    return providerAsync.when(
      data: (provider) {
        if (provider == null) return const SizedBox.shrink();

        final rating = ProviderRatingResolver.resolve(provider);
        final summary = ProviderSummaryBuilder.build(provider);
        final specialty = ProviderSummaryBuilder.specialtyTitle(provider);

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildSectionTitle('Atanan Usta'),
            SizedBox(height: 12.h),
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    PublicDisplayName.forProvider(provider),
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 16,
                      color: AppTheme.textCream,
                    ),
                  ),
                  SizedBox(height: 4.h),
                  Text(
                    specialty,
                    style: TextStyle(
                      color: AppTheme.accentMustard.withValues(alpha: 0.95),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  SizedBox(height: 10.h),
                  ProviderStarRating(rating: rating),
                  SizedBox(height: 10.h),
                  Text(
                    summary,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.88),
                      fontSize: 13,
                      height: 1.45,
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
      loading: () => const Center(child: CircularProgressIndicator(color: AppTheme.accentMustard)),
      error: (_, __) => const SizedBox.shrink(),
    );
  }
  Widget _buildDiscoveryProposalSection(BuildContext context, WidgetRef ref, JobCard job, bool isPaid) {
    final currentUser = ref.watch(currentUserModelProvider).value;
    final isOwner = currentUser?.uid == job.customerId;
    if (!isOwner) return const SizedBox.shrink();

    if (!job.physicalDiscoveryRequested || job.physicalDiscoveryPrice == null) {
      return const SizedBox.shrink();
    }

    if (isPaid && job.paymentStage == PaymentStage.dispute) {
       return Container(
         margin: EdgeInsets.only(bottom: 16.w),
         padding: EdgeInsets.all(16.w),
         decoration: BoxDecoration(
           color: AppTheme.surfaceOlive,
           borderRadius: BorderRadius.circular(12),
           border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
         ),
         child: Row(
           children: [
             const Icon(Icons.check_circle_outline, color: AppTheme.accentMustard),
             SizedBox(width: 12.w),
             Expanded(
               child: Text(
                 'Fiziki keşif ücreti (${job.physicalDiscoveryPrice} TL) ödendi. Usta yönlendirilecek.',
                 style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.9)),
               ),
             ),
           ],
         ),
       );
    }

    if (isPaid) return const SizedBox.shrink();

    return Container(
      margin: EdgeInsets.only(bottom: 24.w),
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.accentMustard),
        boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.1), blurRadius: 8, offset: const Offset(0, 4))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.radar, color: AppTheme.accentMustard),
              SizedBox(width: 8.w),
              const Text("Fiziki Keşif Önerisi", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AppTheme.textCream)),
            ],
          ),
          SizedBox(height: 12.h),
          Text(
            "Usta bu iş için fiyat vermeden önce yerinde keşif yapmak istiyor.",
            style: TextStyle(color: AppTheme.textCream.withOpacity(0.9)),
          ),
          SizedBox(height: 8.h),
          Text(
            "Keşif Bedeli: ₺${job.physicalDiscoveryPrice!.toStringAsFixed(2)}",
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.accentMustard),
          ),
          SizedBox(height: 16.h),
          ElevatedButton(
            onPressed: () async {
               if (currentUser == null) return;
               await _handleDiscoveryPayment(context, ref, job, currentUser);
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.primaryOlive,
              minimumSize: const Size(double.infinity, 48),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            child: const Text("Keşfi Onayla ve Öde", style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  Future<void> _handleDiscoveryPayment(BuildContext context, WidgetRef ref, JobCard job, UserModel currentUser) async {
       final price = job.physicalDiscoveryPrice!;

       try {
           showDialog(context: context, barrierDismissible: false, builder: (c) => const Center(child: CircularProgressIndicator()));

           final merchantOid = "${job.id}_discovery_${DateTime.now().millisecondsSinceEpoch}";
           final paytr = PaytrService();

           final userEmail = currentUser.email.isNotEmpty
               ? currentUser.email
               : 'musteri@cleanza.com';
           final userPhone = currentUser.phoneNumber ?? '905555555555';
           final userName = currentUser.legalFullName.isNotEmpty ? currentUser.legalFullName : 'Müşteri';

           final token = await paytr.getPaymentToken(
             amount: price,
             userEmail: userEmail,
             userName: userName,
             userAddress: job.location,
             userPhone: userPhone,
             merchantOid: merchantOid,
           );

           Navigator.pop(context);

           if (!context.mounted) return;

           final bool? success = await Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => PaymentWebviewScreen(token: token)),
           );

           if (success == true) {
               await ref.read(firestoreServiceProvider).updatePaymentStage(
                 jobId: job.id,
                 stage: PaymentStage.dispute,
                 paymentStatus: PaymentStatus.odemeAlindi,
                 status: JobStatus.active
               );

               if (context.mounted) {
                 showThemedSnackBar(context, "Keşif ücreti ödendi, usta bilgilendirildi.", type: FeedbackType.success);
                 ref.invalidate(jobByIdProvider(job.id));
               }
           } else {
              if (context.mounted) showThemedSnackBar(context, "Ödeme tamamlanamadı.", type: FeedbackType.warning);
           }
       } catch (e) {
           if (context.mounted) {
              showThemedSnackBar(context, "Hata: $e", type: FeedbackType.error);
           }
       }
  }
}

class PaymentCheckoutScreen extends ConsumerWidget {
  final String jobId;
  final String providerId;
  final double price;

  const PaymentCheckoutScreen({
    super.key,
    required this.jobId,
    required this.providerId,
    required this.price,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colorScheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        title: const Text("Ödeme"),
        backgroundColor: colorScheme.background,
        foregroundColor: colorScheme.onBackground,
        elevation: 0,
      ),
      body: Padding(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text("Ödenecek Tutar", style: TextStyle(color: colorScheme.onBackground.withOpacity(0.8), fontSize: 14)),
            SizedBox(height: 8.h),
            Text("₺${price.toStringAsFixed(2)}",
                style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: colorScheme.onBackground)),
            SizedBox(height: 16.h),
            const Text(
              "Bu bedel Cleanza’nın hizmet ve organizasyon bedelidir.",
              style: TextStyle(color: AppTheme.textCream, fontSize: 12.5),
            ),
            SizedBox(height: 16.h),
            _PricingTiers(),
            SizedBox(height: 24.h),
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text("Kart Bilgisi", style: TextStyle(fontWeight: FontWeight.bold)),
                  SizedBox(height: 8.h),
                  Text(
                    "Kayıtlı kartınız yoksa aşağıdan ekleyin, sonra ödemeyi tamamlayın.",
                    style: TextStyle(color: colorScheme.onSurface.withOpacity(0.8), fontSize: 12),
                  ),
                  SizedBox(height: 12.h),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => const PaymentMethodsScreen()),
                            );
                          },
                          icon: const Icon(Icons.credit_card),
                          label: const Text("Kart Ekle / Seç"),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () async {
                  try {
                    showDialog(
                      context: context,
                      barrierDismissible: false,
                      builder: (c) => Center(child: CircularProgressIndicator(color: AppTheme.accentMustard)),
                    );

                    final user = ref.read(currentUserModelProvider).value;
                    if (user == null) {
                      Navigator.pop(context);
                      showThemedSnackBar(context, "Kullanıcı bilgisi bulunamadı", type: FeedbackType.error);
                      return;
                    }

                    final merchantOid = "${jobId}_checkout_${DateTime.now().millisecondsSinceEpoch}";

                    final paytrService = PaytrService();
                    final token = await paytrService.getPaymentToken(
                      amount: price,
                      userEmail: user.email.isNotEmpty ? user.email : "user@cleanza.com",
                      userName: user.legalFullName.isNotEmpty ? user.legalFullName : 'Müşteri',
                      userAddress: "Teslimat Adresi",
                      userPhone: user.phoneNumber ?? "905555555555",
                      merchantOid: merchantOid,
                    );

                    Navigator.pop(context);

                    if (!context.mounted) return;
                    final bool? success = await Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => PaymentWebviewScreen(token: token),
                      ),
                    );

                    if (success == true) {
                      await ref.read(firestoreServiceProvider).markPaymentReceived(jobId);
                      if (context.mounted) {
                        showThemedSnackBar(context, "Ödeme başarıyla alındı. Usta ile sohbet başlatıldı.", type: FeedbackType.success);
                        _showPaymentSuccessAnimation(context);

                        Navigator.pushAndRemoveUntil(
                          context,
                          MaterialPageRoute(
                            builder: (_) => ChatDetailScreen(
                              receiverId: providerId,
                              jobId: jobId,
                              receiverName: null,
                            ),
                          ),
                          (route) => false,
                        );
                      }
                    } else {
                       if (context.mounted) {
                        showThemedSnackBar(context, "Ödeme iptal edildi.", type: FeedbackType.warning);
                       }
                    }
                  } catch (e) {
                    Navigator.pop(context);
                    if (context.mounted) showThemedSnackBar(context, "Hata: $e", type: FeedbackType.error);
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: colorScheme.primary,
                  foregroundColor: colorScheme.onPrimary,
                  padding: EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: const Text("Ödemeyi Tamamla ve Sohbete Başla"),
              ),
            ),
            SizedBox(height: 12.h),
            const Text(
              "Cleanza bir aracı platformdur; hizmet bağımsız sağlayıcılar tarafından sunulur.",
              style: TextStyle(color: AppTheme.textCream, fontSize: 12),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}

  void _showPaymentSuccessAnimation(BuildContext context) {
    showDialog(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => Center(
        child: Container(
          padding: EdgeInsets.all(16.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppTheme.accentMustard.withOpacity(0.6)),
          ),
          width: 260,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Lottie.network(
                'https://assets8.lottiefiles.com/packages/lf20_jbrw3hcz.json',
                repeat: false,
                width: 180,
              ),
              SizedBox(height: 12.h),
              const Text(
                "Ödeme Tamamlandı",
                style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold, fontSize: 18),
              ),
              SizedBox(height: 8.h),
              Text(
                "Temizlik kasası onaylandı, sohbet başlatıldı.",
                textAlign: TextAlign.center,
                style: TextStyle(color: AppTheme.textCream.withOpacity(0.8)),
              ),
              SizedBox(height: 12.h),
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text("Kapat", style: TextStyle(color: AppTheme.textCream)),
              ),
            ],
          ),
        ),
      ),
    );
  }

class _PricingTiers extends StatelessWidget {
  const _PricingTiers();

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _tierCard(
          title: "Seviye 1",
          range: "0 – 3.000 TL",
          fee: "300 TL Sabit Hizmet Bedeli",
          color: AppTheme.accentMustard.withOpacity(0.15),
        ),
        SizedBox(height: 8.h),
        _tierCard(
          title: "Seviye 2",
          range: "3.000 – 15.000 TL",
          fee: "599 TL Sabit Hizmet Bedeli",
          color: AppTheme.accentMustard.withOpacity(0.18),
        ),
        SizedBox(height: 8.h),
        _tierCard(
          title: "Seviye 3",
          range: "15.000 TL+",
          fee: "%8 Organizasyon Bedeli",
          color: AppTheme.accentMustard.withOpacity(0.22),
          isPercentage: true,
        ),
      ],
    );
  }

  Widget _tierCard({
    required String title,
    required String range,
    required String fee,
    required Color color,
    bool isPercentage = false,
  }) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.bold, color: AppTheme.textCream)),
          SizedBox(height: 4.h),
          Text(range, style: TextStyle(color: AppTheme.textCream.withOpacity(0.9))),
          SizedBox(height: 4.h),
          Text(
            fee,
            style: TextStyle(
              color: isPercentage ? AppTheme.textCream : AppTheme.textCream.withOpacity(0.95),
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }


}
