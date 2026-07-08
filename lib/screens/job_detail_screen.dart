import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../widgets/payment/payment_success_dialog.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import 'payment_methods_screen.dart';
import '../core/payment/payment_messages.dart';
import '../core/theme/app_theme.dart';
import '../core/marketplace/customer_job_status_banner.dart';
import '../core/marketplace/job_address_privacy.dart';
import '../core/marketplace/job_kind.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/provider_rating_resolver.dart';
import '../core/marketplace/provider_summary_builder.dart';
import '../core/payment/mock_payment_completion_policy.dart';
import '../core/payment/mock_payment_policy.dart';
import '../core/payment/mock_payment_service.dart';
import '../core/pricing/customer_offer_pricing.dart';
import '../core/users/public_display_name.dart';
import '../widgets/customer/customer_job_status_panel.dart';
import '../widgets/customer/customer_job_timeline.dart';
import '../widgets/customer/incoming_provider_offer_card.dart';
import '../widgets/customer/provider_star_rating.dart';
import '../services/payment_service.dart';
import '../utils/feedback_utils.dart';
import '../core/marketplace/provider_permission_resolver.dart';
import 'crm/crm_dashboard_data.dart';
import 'crm/widgets/crm_dashboard_widgets.dart';
import '../widgets/customer/customer_job_actions_bar.dart';
import '../widgets/marketplace/job_status_chip.dart';
import '../widgets/marketplace/job_workflow_media_gallery.dart';
import 'contract_screen.dart';
import 'payment_pending_screen.dart';

/// Müşteri / admin iş detayı — teklifler ve iş akışı.
///
/// Müşteri teklif görünürlüğü + admin canlı teklif paneli:
/// [CLEANZA_CORE_SPEC.md](../CLEANZA_CORE_SPEC.md) — Bölüm 4, Bölüm 7, AT-05, AT-06, AT-07.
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
    PaymentSuccessDialog.show(context);
  }

  Widget _buildJobDetail(BuildContext context, WidgetRef ref, JobCard job) {
    final isPaid = job.paymentStatus == PaymentStatus.odemeAlindi ||
        job.paymentStatus == PaymentStatus.mockPaid ||
        job.paymentStatus == PaymentStatus.isTamamlandi;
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
            if (job.workflow != null &&
                (job.workflow!.beforeMedia.isNotEmpty ||
                    job.workflow!.afterMedia.isNotEmpty)) ...[
              SizedBox(height: 20.h),
              _buildSectionTitle('İş kanıtları'),
              SizedBox(height: 10.h),
              JobWorkflowMediaGallery(job: job),
            ],
            if (MockPaymentPolicy.isAwaitingPayment(job)) ...[
              SizedBox(height: 12.h),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () {
                    debugPrint('PAYMENT_FLOW_ROUTE_TO_PAYMENT_PENDING jobId=${job.id}');
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => PaymentPendingScreen(jobId: job.id),
                      ),
                    );
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.primaryOlive,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  child: const Text(
                    'Ödeme Ekranına Git',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ],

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
            _MockPaymentSection(job: job),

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
      PaymentStage.cleanzaEscrow => PaymentMessages.checkoutPreparing,
      PaymentStage.inProgress => '${PaymentMessages.received}. İş sürüyor.',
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
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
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
            ],
          ),
          const SizedBox(height: 8),
          Text(
            desc,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.78),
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
      final isMock = MockPaymentCompletionPolicy.isMockPaymentJob(job);
      return Row(
        children: [
          Expanded(
            child: ElevatedButton.icon(
              onPressed: () async {
                try {
                  await ref.read(firestoreServiceProvider).releasePayment(job.id);
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      isMock ? 'Test ödemesi tamamlandı. İş kapatıldı.' : 'Ödeme ustaya aktarıldı.',
                      type: FeedbackType.success,
                    );
                    _showSuccessAnimation(context);
                  }
                } catch (e) {
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      isMock ? 'İş tamamlanamadı: $e' : 'Ödeme serbest bırakılamadı: $e',
                      type: FeedbackType.error,
                    );
                  }
                }
              },
              icon: const Icon(Icons.check_circle),
              label: Text(isMock ? 'Test Ödemesini Tamamla' : 'Ödemeyi Onayla'),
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
    final staff = ref.watch(currentStaffProvider).valueOrNull;
    final isOwner = currentUser?.uid == job.customerId;

    if (staff != null && staff.canAccessCrm) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _CrmAdminJobMetaSection(job: job),
          SizedBox(height: 16.h),
          _CrmAdminOffersSection(job: job),
        ],
      );
    }

    if (!isOwner) {
      return const SizedBox.shrink();
    }

    return _CustomerOffersSection(job: job, currentUserId: currentUser?.uid);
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
    await PaymentService.instance.tryStartCheckout(
      context,
      jobId: job.id,
      amount: job.physicalDiscoveryPrice!,
      customerId: currentUser.uid,
      purpose: 'physical_discovery',
    );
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
            Text("Toplam ödenecek tutar", style: TextStyle(color: colorScheme.onBackground.withOpacity(0.8), fontSize: 14)),
            SizedBox(height: 8.h),
            Text("₺${price.toStringAsFixed(2)}",
                style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: colorScheme.onBackground)),
            SizedBox(height: 16.h),
            const Text(
              "Bu tutara hizmet bedeli ve yasal vergiler dahildir.",
              style: TextStyle(color: AppTheme.textCream, fontSize: 12.5),
            ),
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
                  await PaymentService.instance.tryStartCheckout(
                    context,
                    jobId: jobId,
                    amount: price,
                    providerId: providerId,
                    purpose: 'checkout',
                  );
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: colorScheme.primary,
                  foregroundColor: colorScheme.onPrimary,
                  padding: EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: Text(PaymentMessages.payButton),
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

class _CustomerOffersSection extends ConsumerStatefulWidget {
  const _CustomerOffersSection({
    required this.job,
    this.currentUserId,
  });

  final JobCard job;
  final String? currentUserId;

  @override
  ConsumerState<_CustomerOffersSection> createState() =>
      _CustomerOffersSectionState();
}

class _CustomerOffersSectionState extends ConsumerState<_CustomerOffersSection> {
  bool _markedViewed = false;

  @override
  Widget build(BuildContext context) {
    final offersAsync = ref.watch(jobOffersProvider(widget.job.id));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Gelen Teklifler',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w700,
            fontSize: 16,
          ),
        ),
        SizedBox(height: 12.h),
        offersAsync.when(
          data: (offers) {
            if (!_markedViewed && offers.isNotEmpty) {
              _markedViewed = true;
              WidgetsBinding.instance.addPostFrameCallback((_) {
                final offerIds = offers
                    .map((offer) => offer['id'] as String? ?? '')
                    .where((id) => id.isNotEmpty)
                    .toList();
                ref.read(firestoreServiceProvider).markCustomerViewedOffers(
                      jobId: widget.job.id,
                      offerIds: offerIds,
                    );
              });
            }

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
                final offerId = offer['id'] as String? ?? '';
                final providerId = offer['providerId'] as String? ?? '';
                final customerPricing = CustomerOfferPricing.fromOfferMap(offer);
                final note = offer['note'] as String?;
                final status = offer['status'] as String? ?? 'pending';

                return IncomingProviderOfferCard(
                  providerId: providerId,
                  customerTotal: customerPricing.customerTotal,
                  note: note,
                  status: status,
                  onAccept: () async {
                    final currentUserId = widget.currentUserId;
                    if (currentUserId == null || currentUserId != widget.job.customerId) {
                      showThemedSnackBar(
                        context,
                        'Bu teklifi sadece iş sahibi onaylayabilir.',
                        type: FeedbackType.error,
                      );
                      return;
                    }

                    try {
                      await ref.read(firestoreServiceProvider).acceptOffer(
                            offerId: offerId,
                            jobId: widget.job.id,
                            providerId: providerId,
                            paymentReceived: false,
                          );
                      if (!context.mounted) return;
                      ref.invalidate(jobByIdProvider(widget.job.id));
                      debugPrint(
                        'PAYMENT_FLOW_ROUTE_TO_PAYMENT_PENDING jobId=${widget.job.id}',
                      );
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => PaymentPendingScreen(
                            jobId: widget.job.id,
                            acceptedOfferId: offerId,
                            acceptedProviderId: providerId,
                            customerTotal: customerPricing.customerTotal,
                          ),
                        ),
                      );
                    } catch (e) {
                      if (!context.mounted) return;
                      showThemedSnackBar(
                        context,
                        e.toString().replaceFirst('Exception: ', ''),
                        type: FeedbackType.error,
                      );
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
}

class _MockPaymentSection extends ConsumerStatefulWidget {
  const _MockPaymentSection({required this.job});

  final JobCard job;

  @override
  ConsumerState<_MockPaymentSection> createState() => _MockPaymentSectionState();
}

class _MockPaymentSectionState extends ConsumerState<_MockPaymentSection> {
  var _submitting = false;

  @override
  Widget build(BuildContext context) {
    final customer = ref.watch(currentUserModelProvider).value;
    final staff = ref.watch(currentStaffProvider).valueOrNull;
    final isOwner = customer?.uid == widget.job.customerId;
    final visibility = MockPaymentPolicy.evaluateMockPaymentButton(
      job: widget.job,
      customer: customer,
      staff: staff,
      isOwner: isOwner,
    );

    if (!visibility.visible) {
      if (MockPaymentPolicy.isAwaitingPayment(widget.job)) {
        debugPrint('MOCK_PAYMENT_BUTTON_HIDDEN_REASON ${visibility.hiddenReason}');
      }
      return const SizedBox.shrink();
    }

    debugPrint('MOCK_PAYMENT_BUTTON_VISIBLE jobId=${widget.job.id}');

    return Padding(
      padding: EdgeInsets.only(top: 16.h),
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.all(16.w),
        decoration: BoxDecoration(
          color: AppTheme.accentMustard.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.55)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Test Ödeme Modu',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
                fontSize: 15,
              ),
            ),
            SizedBox(height: 8.h),
            const Text(
              'Gerçek iyzico entegrasyonu olmadan iş akışını test etmek için kullanın.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
            SizedBox(height: 12.h),
            ElevatedButton(
              onPressed: _submitting
                  ? null
                  : () async {
                      setState(() => _submitting = true);
                      try {
                        await MockPaymentService.instance.markMockPaymentReceived(
                          jobId: widget.job.id,
                        );
                        if (!context.mounted) return;
                        ref.invalidate(jobByIdProvider(widget.job.id));
                        await PaymentSuccessDialog.show(context);
                      } catch (e) {
                        if (!context.mounted) return;
                        showThemedSnackBar(
                          context,
                          e.toString().replaceFirst('Exception: ', ''),
                          type: FeedbackType.error,
                        );
                      } finally {
                        if (mounted) setState(() => _submitting = false);
                      }
                    },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.primaryOlive,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
              child: _submitting
                  ? const SizedBox(
                      height: 18,
                      width: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text(
                      'Test Ödemesini Başarılı Say',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CrmAdminJobMetaSection extends ConsumerWidget {
  const _CrmAdminJobMetaSection({required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final providerId = job.acceptedProviderId ?? job.providerId;
    final providerAsync = providerId == null || providerId.isEmpty
        ? const AsyncValue<UserModel?>.data(null)
        : ref.watch(userByIdProvider(providerId));

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Admin — İş Özeti',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                  ),
                ),
              ),
              if (job.isMockPayment || job.paymentStatus == PaymentStatus.mockPaid)
                const CrmStatusChip(label: 'Test Ödemesi', color: Colors.orange),
            ],
          ),
          SizedBox(height: 10.h),
          Text(
            'Durum: ${job.firestoreStatus} • Teklif: ${job.offerStatus}',
            style: const TextStyle(color: AppTheme.textCream, fontSize: 12),
          ),
          Text(
            'Ödeme: ${job.paymentStatus.name} • Sağlayıcı: ${job.paymentProvider ?? '—'}',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if (job.isMockPayment || job.paymentStatus == PaymentStatus.mockPaid) ...[
            Text(
              'Serbest bırakma: ${job.paymentReleaseStatus ?? '—'} • '
              'Payout: ${job.payoutStatus ?? '—'}',
              style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
          ],
          Text(
            'Kabul edilen teklif: ${job.acceptedOfferId ?? '—'}',
            style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          providerAsync.when(
            loading: () => const Text(
              'Usta kilidi kontrol ediliyor...',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
            error: (_, __) => Text(
              'Usta: $providerId',
              style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
            data: (provider) => Text(
              'Usta: ${provider?.displayName ?? providerId ?? '—'} • '
              'Kilit: ${UserModel.parseBool(provider?.isLockedByActiveJob) == true ? 'aktif' : 'yok'} • '
              'activeJobId: ${provider?.activeJobId ?? '—'}',
              style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
          ),
          if (job.mockPaymentConfirmedAt != null)
            Text(
              'Mock ödeme: ${formatDateTime(job.mockPaymentConfirmedAt)}',
              style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
        ],
      ),
    );
  }
}

class _CrmAdminOffersSection extends ConsumerWidget {
  const _CrmAdminOffersSection({required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final offersAsync = ref.watch(jobOffersProvider(job.id));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Admin — Teklifler (canlı)',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w700,
            fontSize: 16.sp,
          ),
        ),
        SizedBox(height: 12.h),
        offersAsync.when(
          loading: () => const Center(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
          ),
          error: (error, _) => CrmQueryErrorCard(
            queryName: 'offers.where(jobId == ${job.id})',
            error: error,
          ),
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
                  'Henüz teklif yok.',
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85)),
                ),
              );
            }

            return Column(
              children: [
                for (final offer in offers)
                  _CrmAdminOfferRow(offer: offer),
              ],
            );
          },
        ),
      ],
    );
  }
}

class _CrmAdminOfferRow extends ConsumerWidget {
  const _CrmAdminOfferRow({required this.offer});

  final Map<String, dynamic> offer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final providerId = offer['providerId'] as String? ?? '';
    final providerAsync = providerId.isEmpty
        ? const AsyncValue<UserModel?>.data(null)
        : ref.watch(userByIdProvider(providerId));
    final pricing = offer['pricing'] as Map<String, dynamic>?;
    final pricingSnapshot = offer['pricingSnapshot'] as Map<String, dynamic>? ?? pricing;
    final providerAmount = (offer['providerAmount'] as num?)?.toDouble();
    final customerTotal = (offer['customerTotal'] as num?)?.toDouble();
    final status = offer['status'] as String? ?? 'pending';
    final createdAt = _parseOfferDate(offer['createdAt']);
    final updatedAt = _parseOfferDate(offer['updatedAt']);

    return Container(
      width: double.infinity,
      margin: EdgeInsets.only(bottom: 12.h),
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: providerAsync.when(
        loading: () => const Text(
          'Usta bilgisi yükleniyor...',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
        ),
        error: (_, __) => Text(
          'Usta: $providerId',
          style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
        ),
        data: (provider) {
          final roleBadge = provider == null
              ? '—'
              : ProviderPermissionResolver.readableTierLabel(provider);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      provider?.displayName ?? offer['providerName'] as String? ?? providerId,
                      style: const TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w600,
                        fontSize: 14,
                      ),
                    ),
                  ),
                  CrmStatusChip(label: roleBadge),
                  const SizedBox(width: 6),
                  CrmStatusChip(label: status),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                provider?.email ?? '—',
                style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
              ),
              const SizedBox(height: 8),
              Text(
                'Usta tutarı: ${providerAmount?.toStringAsFixed(2) ?? '—'} ₺',
                style: const TextStyle(color: AppTheme.textCream, fontSize: 12),
              ),
              Text(
                'Müşteri toplam: ${customerTotal?.toStringAsFixed(2) ?? '—'} ₺',
                style: const TextStyle(color: AppTheme.textCream, fontSize: 12),
              ),
              if (pricingSnapshot != null && pricingSnapshot.isNotEmpty)
                Text(
                  'Fiyat snapshot: $pricingSnapshot',
                  style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
                ),
              Text(
                'Oluşturma: ${formatDateTime(createdAt)} • Güncelleme: ${formatDateTime(updatedAt)}',
                style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
              ),
            ],
          );
        },
      ),
    );
  }
}

DateTime? _parseOfferDate(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value;
  try {
    final converted = (value as dynamic).toDate();
    if (converted is DateTime) return converted;
  } catch (_) {}
  return null;
}
