import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../widgets/payment/payment_success_dialog.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import 'payment_methods_screen.dart';
import '../core/payment/payment_messages.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/legal_prerequisite_gate.dart';
import '../core/theme/app_theme.dart';
import '../core/marketplace/customer_job_status_banner.dart';
import '../core/marketplace/job_address_privacy.dart';
import '../core/marketplace/job_kind.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/jobs/job_display_formatter.dart';
import '../core/marketplace/provider_rating_resolver.dart';
import '../core/marketplace/provider_summary_builder.dart';
import '../core/payment/checkout_identity.dart';
import '../core/payment/mock_payment_completion_policy.dart';
import '../core/payment/mock_payment_policy.dart';
import '../core/payment/mock_payment_service.dart';
import '../core/pricing/customer_offer_pricing.dart';
import '../core/users/public_display_name.dart';
import '../widgets/customer/customer_appointment_card.dart';
import '../widgets/customer/customer_job_review_section.dart';
import '../widgets/customer/customer_job_status_panel.dart';
import '../widgets/customer/customer_job_timeline.dart';
import '../widgets/customer/customer_offer_total_display.dart';
import '../widgets/customer/customer_team_project_section.dart';
import '../widgets/customer/incoming_provider_offer_card.dart';
import '../widgets/customer/provider_star_rating.dart';
import '../services/payment_service.dart';
import '../utils/feedback_utils.dart';
import '../core/marketplace/provider_permission_resolver.dart';
import 'crm/crm_dashboard_data.dart';
import 'crm/widgets/crm_dashboard_widgets.dart';
import '../widgets/customer/customer_universal_cancel_section.dart';
import '../widgets/customer/change_order_banner.dart';
import '../widgets/customer/customer_workplan_approval_section.dart';
import '../widgets/marketplace/job_status_chip.dart';
import '../widgets/marketplace/job_workflow_media_gallery.dart';
import '../services/discovery_flow_service.dart';
import '../core/marketplace/customer_job_matcher.dart';
import '../core/marketplace/discovery_flow_constants.dart';
import '../core/pricing/discovery_pricing.dart';
import '../core/errors/safe_user_error.dart';
import '../core/orchestration/current_action_resolver.dart';
import '../core/orchestration/current_action_result.dart';
import 'contract_screen.dart';
import 'customer/customer_support_request_screen.dart';
import 'customer_quality_review_screen.dart';
import 'payment_pending_screen.dart';
import '../features/products/screens/customer_product_orders_screen.dart';
import '../features/products/screens/seller_product_orders_screen.dart';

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
              appBar: const CleanzaWorkspaceAppBar(
                workspace: WorkspaceKind.customer,
                title: 'İş Bulunamadı',
              ),
              body: Center(child: Text('İş bulunamadı')),
            );
          }
          return _buildJobDetail(context, ref, job);
        },
        loading: () =>
            const Scaffold(body: Center(child: CircularProgressIndicator())),
        error: (err, stack) => Scaffold(
          appBar: const CleanzaWorkspaceAppBar(
            workspace: WorkspaceKind.customer,
            title: 'Hata',
          ),
          body: Center(child: Text(SafeUserError.messageFor(err))),
        ),
      );
    }

    return _buildJobDetailWithServiceName(context, serviceName ?? 'İş Detayı');
  }

  void _showSuccessAnimation(BuildContext context) {
    PaymentSuccessDialog.show(context);
  }

  Widget _buildJobDetail(BuildContext context, WidgetRef ref, JobCard job) {
    // Ürün + montaj siparişinin kendi ekranı var (teklif/usta akışı yok).
    if (job.isProductInstallOrder) {
      // A push about an order opens this screen for the seller too: the seller
      // gets the seller's order screen, not the buyer's.
      final viewerUid = ref.watch(currentUserModelProvider).valueOrNull?.uid;
      if (viewerUid != null && viewerUid == job.acceptedProviderId) {
        return SellerProductOrderDetailScreen(jobId: job.id);
      }
      return CustomerProductOrderDetailScreen(jobId: job.id);
    }
    final isPaid =
        job.paymentStatus == PaymentStatus.odemeAlindi ||
        job.paymentStatus == PaymentStatus.mockPaid ||
        job.paymentStatus == PaymentStatus.isTamamlandi;
    final awaitingPayment = MockPaymentPolicy.isAwaitingPayment(job);
    // The customer came to choose: the offers go to the top of the page.
    final choosingOffer =
        job.offerCount > 0 &&
        JobStatusMapper.resolveStatus(job) == JobStatusValue.offerReceived;
    // agreedPrice is the usta's share; the customer only ever sees the total.
    final customerTotal = job.agreedPrice != null
        ? CustomerOfferPricing.acceptedTotal(
            acceptedOfferId: job.acceptedOfferId,
            agreedPrice: job.agreedPrice,
            offers: ref.watch(jobOffersProvider(job.id)).valueOrNull,
          )
        : null;
    final locationText = JobAddressPrivacy.providerLocationLabel(
      job,
      viewerUid: ref.watch(currentUserModelProvider).value?.uid,
      isCustomer: true,
    );

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'İş Detayı',
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: EdgeInsets.fromLTRB(24.w, 8, 24.w, 16),
          child: CustomerUniversalCancelSection(
            job: job,
            onCancelled: () {
              ref.invalidate(jobByIdProvider(job.id));
              ref.invalidate(currentUserModelProvider);
            },
          ),
        ),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(24.w, 24.w, 24.w, 120.h),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildSectionTitle('İş Özeti'),
            SizedBox(height: 12.h),
            Text(
              job.title,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
            // The price and the way to pay come first: this is what the
            // "Teklifiniz hazır" SMS brings the customer here for.
            if (awaitingPayment) ...[
              SizedBox(height: 14.h),
              if (customerTotal != null) ...[
                CustomerOfferTotalDisplay(customerTotal: customerTotal),
                SizedBox(height: 10.h),
              ],
              _paymentScreenButton(context, job),
            ],
            if (choosingOffer) ...[
              SizedBox(height: 14.h),
              _buildOffersSection(context, ref, job),
            ],
            SizedBox(height: 14.h),
            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
                ),
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.location_on_outlined,
                    color: AppTheme.accentMustard,
                  ),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Text(
                      locationText,
                      style: TextStyle(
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
                // While payment is pending the total is in the card above;
                // a second amount next to it would only confuse.
                if (!awaitingPayment)
                  _detailChip(
                    Icons.attach_money,
                    customerTotal != null
                        ? '₺${customerTotal.toStringAsFixed(2)}'
                        : job.budgetText,
                  ),
                JobStatusChip(job: job),
                if (JobKind.isEmergency(job))
                  _detailChip(
                    Icons.flash_on_rounded,
                    JobStatusMapper.urgencyLabel(job),
                  ),
              ],
            ),

            SizedBox(height: 28.h),
            _buildSectionTitle('Randevu'),
            SizedBox(height: 10.h),
            CustomerAppointmentCard(
              appointment: {
                'jobId': job.id,
                'appointmentDate': job.scheduledDate?.toIso8601String(),
                'providerAssigned':
                    job.acceptedProviderId != null &&
                    job.acceptedProviderId!.isNotEmpty,
                'providerStatusLabel':
                    job.acceptedProviderId != null &&
                        job.acceptedProviderId!.isNotEmpty
                    ? 'Usta atandı'
                    : 'Atama süreci devam ediyor',
                'canReschedule':
                    job.status != JobStatus.completed &&
                    job.status != JobStatus.cancelled,
              },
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
                  border: Border.all(
                    color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
                  ),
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
                                  color: AppTheme.textCream.withValues(
                                    alpha: 0.8,
                                  ),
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

            if ((job.selectedTeamProjectId ?? '').trim().isNotEmpty) ...[
              SizedBox(height: 20.h),
              CustomerTeamProjectSection(
                parentJobId: job.id,
                teamProjectId: job.selectedTeamProjectId,
              ),
            ],

            SizedBox(height: 24.h),
            _buildSectionTitle('Durum'),
            SizedBox(height: 10.h),
            CustomerJobTimeline(job: job),
            SizedBox(height: 12.h),
            CustomerJobStatusPanel(job: job),
            _buildQualityOtpAction(context, ref, job),
            SizedBox(height: 12.h),
            _DiscoveryOperatorRequestsSection(job: job),
            _DiscoveryFixedPaymentSection(job: job),
            _buildPaymentStage(context, job),
            if (job.workflow != null &&
                (job.workflow!.beforeMedia.isNotEmpty ||
                    job.workflow!.afterMedia.isNotEmpty)) ...[
              SizedBox(height: 20.h),
              _buildSectionTitle('İş kanıtları'),
              SizedBox(height: 10.h),
              JobWorkflowMediaGallery(job: job),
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
                icon: Icon(
                  Icons.description_outlined,
                  color: AppTheme.accentMustard,
                ),
                label: Text(
                  'Sözleşme / Haklar',
                  style: TextStyle(color: AppTheme.textCream),
                ),
              ),
            ),
            _buildDiscoveryProposalSection(context, ref, job, isPaid),
            _buildPaymentActions(context, ref, job),
            _MockPaymentSection(job: job),

            if (job.providerId != null &&
                job.providerId!.isNotEmpty &&
                isPaid) ...[
              SizedBox(height: 28.h),
              _buildAssignedProviderSection(context, ref, job.providerId!),
              ChangeOrderBanner(job: job),
            ],

            if (job.discoveryReport != null) ...[
              SizedBox(height: 28.h),
              CustomerWorkPlanApprovalSection(parentJob: job),
            ],

            if (!choosingOffer) ...[
              SizedBox(height: 28.h),
              _buildOffersSection(context, ref, job),
            ],
          ],
        ),
      ),
    );
  }

  /// İş sahada bittiğinde (work_completed) müşterinin kaliteyi onaylaması,
  /// sonra (otp_pending) ustaya söyleyeceği kodu beklemesi için tek giriş
  /// noktası — bu ekranda hiç yoktu (2026-10-07, canlı iş ile
  /// doğrulandı): CustomerJobStatusPanel/CustomerUniversalCancelSection
  /// hiçbiri bu adımı göstermiyor, sadece pasif "Onay kodu bekleniyor"
  /// banner'ı var. CurrentActionResolver.fromJob aynı kanonik kaynak —
  /// provider ve customer_active_flow_screen.dart ile aynı karar.
  Widget _buildQualityOtpAction(BuildContext context, WidgetRef ref, JobCard job) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    // otp_pending: the banner of the action bar below carries the code text.
    if (st != JobStatusValue.workCompleted &&
        st != JobStatusValue.correctionResubmitted) {
      return const SizedBox.shrink();
    }
    final directive = CurrentActionResolver.fromJob(
      job,
      base: CurrentActionResolveContext(
        actorKey: 'supertest:customer',
        workspace: 'customer',
        authenticatedUid: job.customerId,
        subjectType: 'job',
        subjectId: job.id,
        isTestData: job.isTestData == true,
        testRunId: job.testRunId,
      ),
    );
    final isApprove =
        directive.currentPrimaryActionKey == CurrentActionKeys.approveQuality;
    return Padding(
      padding: EdgeInsets.only(top: 12.h),
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.all(14.w),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: AppTheme.accentMustard.withValues(alpha: isApprove ? 0.7 : 0.35),
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              directive.labelTr,
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 15,
              ),
            ),
            SizedBox(height: 4.h),
            Text(
              directive.descriptionTr,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
                fontSize: 13,
                height: 1.35,
              ),
            ),
            if (isApprove) ...[
              SizedBox(height: 10.h),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () async {
                    final changed = await Navigator.push<bool>(
                      context,
                      MaterialPageRoute(
                        builder: (_) => CustomerQualityReviewScreen(jobId: job.id),
                      ),
                    );
                    if (changed == true) {
                      ref.invalidate(jobByIdProvider(job.id));
                    }
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                    padding: EdgeInsets.symmetric(vertical: 13.h),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: const Text(
                    'Kaliteyi onayla',
                    style: TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _paymentScreenButton(BuildContext context, JobCard job) {
    return SizedBox(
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
    );
  }

  Widget _buildSectionTitle(String title) {
    return Text(
      title,
      style: TextStyle(
        fontWeight: FontWeight.bold,
        fontSize: 16,
        color: AppTheme.textCream,
      ),
    );
  }

  Widget _buildJobDetailWithServiceName(
    BuildContext context,
    String serviceName,
  ) {
    final Color kNavyBlue = AppTheme.textCream;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Sipariş Detayı',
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
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withOpacity(0.12),
                    blurRadius: 10,
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        "Sipariş #29381",
                        style: TextStyle(color: Colors.grey[400]),
                      ),
                      Container(
                        padding: EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.green.shade50,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          "Aktif",
                          style: TextStyle(
                            color: Colors.green.shade700,
                            fontWeight: FontWeight.bold,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                  SizedBox(height: 20.h),

                  Text(
                    serviceName,
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.bold,
                      color: kNavyBlue,
                    ),
                  ),
                  SizedBox(height: 20.h),
                  Divider(color: AppTheme.secondaryGrey.withOpacity(0.5)),
                  SizedBox(height: 20.h),

                  _infoRow(
                    Icons.calendar_today,
                    "Tarih",
                    JobDisplayFormatter.formatDatePreference(null),
                  ),
                  SizedBox(height: 16.h),
                  _infoRow(
                    Icons.location_on_outlined,
                    "Adres",
                    "Karşıyaka, Bostanlı Mah. 123. Sok",
                  ),
                  SizedBox(height: 16.h),
                  _infoRow(
                    Icons.notes,
                    "Not",
                    "Musluk altından su sızdırıyor, acil.",
                  ),

                  SizedBox(height: 20.h),
                  Divider(color: AppTheme.secondaryGrey.withOpacity(0.5)),
                  SizedBox(height: 20.h),

                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        "Toplam Tutar",
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: AppTheme.textCream,
                        ),
                      ),
                      Text(
                        "₺750",
                        style: TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.accentMustard,
                        ),
                      ),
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
      label: Text(label, style: TextStyle(color: AppTheme.textCream)),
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
      PaymentStage.cleanzaEscrow => PaymentMessages.heldUntilApproval,
      PaymentStage.inProgress => '${PaymentMessages.received}. İş sürüyor.',
      PaymentStage.releaseable =>
        'İş tamamlandı. Onay vererek ödemeyi serbest bırakabilirsiniz.',
      PaymentStage.released => 'İş kapandı, ödeme ustaya aktarıldı.',
      PaymentStage.dispute => 'Fiziki keşif veya inceleme süreci devam ediyor.',
    };

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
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
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 6,
                ),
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

  Widget _buildPaymentActions(
    BuildContext context,
    WidgetRef ref,
    JobCard job,
  ) {
    final currentUser = ref.watch(currentUserModelProvider).value;
    final isOwner = currentUser?.uid == job.customerId;
    if (!isOwner) return const SizedBox.shrink();

    final colorScheme = Theme.of(context).colorScheme;

    if (job.paymentStage == PaymentStage.releaseable) {
      final isMock = MockPaymentCompletionPolicy.isMockPaymentJob(job);
      if (!isMock) {
        return Container(
          width: double.infinity,
          padding: EdgeInsets.all(12.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive.withValues(alpha: 0.35),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.4),
            ),
          ),
          child: Text(
            MockPaymentCompletionPolicy.providerReleasePendingMessage(),
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              fontSize: 13,
              height: 1.35,
            ),
          ),
        );
      }
      return Row(
        children: [
          Expanded(
            child: ElevatedButton.icon(
              onPressed: () async {
                try {
                  await ref
                      .read(firestoreServiceProvider)
                      .releasePayment(job.id);
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      'Test ödemesi tamamlandı. İş kapatıldı.',
                      type: FeedbackType.success,
                    );
                    _showSuccessAnimation(context);
                  }
                } catch (e) {
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      'İş tamamlanamadı: $e',
                      type: FeedbackType.error,
                    );
                  }
                }
              },
              icon: const Icon(Icons.check_circle),
              label: const Text('Test Ödemesini Tamamla'),
              style: ElevatedButton.styleFrom(
                backgroundColor: colorScheme.primary,
                foregroundColor: colorScheme.onPrimary,
                padding: EdgeInsets.symmetric(vertical: 12),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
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
                    showThemedSnackBar(
                      context,
                      "İtiraz açıldı, fiziki keşif yönlendirilecek.",
                      type: FeedbackType.info,
                    );
                  }
                } catch (e) {
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      "İtiraz açılamadı: $e",
                      type: FeedbackType.error,
                    );
                  }
                }
              },
              icon: const Icon(Icons.report_gmailerrorred),
              label: const Text("Sorun var / Keşif iste"),
              style: OutlinedButton.styleFrom(
                side: BorderSide(color: colorScheme.error.withOpacity(0.5)),
                foregroundColor: colorScheme.error,
                padding: EdgeInsets.symmetric(vertical: 12),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
            ),
          ),
        ],
      );
    }

    if (job.paymentStage == PaymentStage.released) {
      return CustomerJobReviewSection(
        jobId: job.id,
        providerId: job.acceptedProviderId ?? job.providerId ?? '',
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
                style: TextStyle(
                  color: colorScheme.onBackground.withOpacity(0.85),
                ),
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
        Icon(icon, size: 20, color: AppTheme.secondaryGrey),
        SizedBox(width: 12.w),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: TextStyle(color: Colors.grey[500], fontSize: 12),
              ),
              SizedBox(height: 2.h),
              Text(
                value,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w500,
                ),
              ),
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
                border: Border.all(
                  color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    PublicDisplayName.forProvider(provider),
                    style: TextStyle(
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
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (_, __) => const SizedBox.shrink(),
    );
  }

  Widget _buildDiscoveryProposalSection(
    BuildContext context,
    WidgetRef ref,
    JobCard job,
    bool isPaid,
  ) {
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
          border: Border.all(
            color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
          ),
        ),
        child: Row(
          children: [
            Icon(
              Icons.check_circle_outline,
              color: AppTheme.accentMustard,
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: Text(
                'Fiziki keşif ücreti (${job.physicalDiscoveryPrice} TL) ödendi. Usta yönlendirilecek.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.9),
                ),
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
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.1),
            blurRadius: 8,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.radar, color: AppTheme.accentMustard),
              SizedBox(width: 8.w),
              Text(
                "Fiziki Keşif Önerisi",
                style: TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 16,
                  color: AppTheme.textCream,
                ),
              ),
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
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: AppTheme.accentMustard,
            ),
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
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
            child: const Text(
              "Keşfi Onayla ve Öde",
              style: TextStyle(fontWeight: FontWeight.bold),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _handleDiscoveryPayment(
    BuildContext context,
    WidgetRef ref,
    JobCard job,
    UserModel currentUser,
  ) async {
    await PaymentService.instance.tryStartCheckout(
      context,
      job: job,
      amount: job.physicalDiscoveryPrice!,
      purpose: CheckoutIdentityResolver.physicalDiscoveryPurpose,
    );
  }
}

class PaymentCheckoutScreen extends ConsumerWidget {
  final String jobId;
  final String providerId;
  final String offerId;
  final double price;

  const PaymentCheckoutScreen({
    super.key,
    required this.jobId,
    required this.providerId,
    required this.offerId,
    required this.price,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colorScheme = Theme.of(context).colorScheme;
    final jobAsync = ref.watch(jobByIdProvider(jobId));
    return Scaffold(
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Ödeme',
      ),
      body: Padding(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              "Toplam ödenecek tutar",
              style: TextStyle(
                color: colorScheme.onBackground.withOpacity(0.8),
                fontSize: 14,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              "₺${price.toStringAsFixed(2)}",
              style: TextStyle(
                fontSize: 28,
                fontWeight: FontWeight.bold,
                color: colorScheme.onBackground,
              ),
            ),
            SizedBox(height: 16.h),
            Text(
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
                border: Border.all(
                  color: AppTheme.secondaryGrey.withOpacity(0.35),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    "Kart Bilgisi",
                    style: TextStyle(fontWeight: FontWeight.bold),
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    "Kayıtlı kartınız yoksa aşağıdan ekleyin, sonra ödemeyi tamamlayın.",
                    style: TextStyle(
                      color: colorScheme.onSurface.withOpacity(0.8),
                      fontSize: 12,
                    ),
                  ),
                  SizedBox(height: 12.h),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => const PaymentMethodsScreen(),
                              ),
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
                onPressed: jobAsync.maybeWhen(
                  data: (job) => job == null
                      ? null
                      : () async {
                          await PaymentService.instance.tryStartCheckout(
                            context,
                            job: job,
                            amount: price,
                            offerId: offerId,
                            providerId: providerId,
                            purpose: 'checkout',
                          );
                        },
                  orElse: () => null,
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: colorScheme.primary,
                  foregroundColor: colorScheme.onPrimary,
                  padding: EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: Text(PaymentMessages.payButton),
              ),
            ),
            SizedBox(height: 12.h),
            Text(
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
  const _CustomerOffersSection({required this.job, this.currentUserId});

  final JobCard job;
  final String? currentUserId;

  @override
  ConsumerState<_CustomerOffersSection> createState() =>
      _CustomerOffersSectionState();
}

class _CustomerOffersSectionState
    extends ConsumerState<_CustomerOffersSection> {
  bool _markedViewed = false;

  @override
  Widget build(BuildContext context) {
    final offersAsync = ref.watch(jobOffersProvider(widget.job.id));
    final isDiscoveryFlow =
        widget.job.requiresDiscovery || widget.job.discoveryRequired;
    final notConverted =
        widget.job.convertedJobIds == null ||
        widget.job.convertedJobIds!.isEmpty;

    // Sabit fiyatlı keşif: dönüştürülene kadar teklif yoktur, teklif listesi gizlenir.
    if (isDiscoveryFlow && notConverted) {
      return const SizedBox.shrink();
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          widget.job.isFixedPriceOrder ? 'Hazır fiyattan siparişiniz' : 'Gelen Teklifler',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w700,
            fontSize: 16,
          ),
        ),
        SizedBox(height: 12.h),
        offersAsync.when(
          data: (offers) {
            final visibleOffers = offers
                .where((o) => !DiscoveryFlowService.isDiscoveryOffer(o))
                .toList()
              // Yumuşak ekipman eşleştirme sinyali: ekipmanlı ustaların
              // teklifleri önce gösterilir (katı filtre değil — ekipmansız
              // ustalar da listede kalır), aynı grup içinde en eski teklif
              // önce gelir.
              ..sort((a, b) {
                final aEquipped = a['providerEquipped'] == true;
                final bEquipped = b['providerEquipped'] == true;
                if (aEquipped != bEquipped) {
                  return aEquipped ? -1 : 1;
                }
                // "Cleanza Halletsin": prices arrive together, cheapest first.
                if (widget.job.cleanzaManaged) {
                  return CustomerOfferPricing.fromOfferMap(a).customerTotal
                      .compareTo(
                        CustomerOfferPricing.fromOfferMap(b).customerTotal,
                      );
                }
                return 0;
              });
            return _buildOffersList(context, visibleOffers, false);
          },
          loading: () => Center(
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

  Widget _buildOffersList(
    BuildContext context,
    List<Map<String, dynamic>> offers,
    bool isDiscoveryOffer,
  ) {
    if (!_markedViewed && offers.isNotEmpty) {
      _markedViewed = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final offerIds = offers
            .map((offer) => offer['id'] as String? ?? '')
            .where((id) => id.isNotEmpty)
            .toList();
        ref
            .read(firestoreServiceProvider)
            .markCustomerViewedOffers(jobId: widget.job.id, offerIds: offerIds);
      });
    }

    if (offers.isEmpty) {
      return Container(
        width: double.infinity,
        padding: EdgeInsets.all(16.w),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
          ),
        ),
        child: Text(
          isDiscoveryOffer
              ? 'Henüz keşif teklifi bulunmuyor. Keşif ustaları teklif verdikçe burada görünecek.'
              : widget.job.isFixedPriceOrder
              ? 'Ustanız siparişinizi inceliyor. Onaylayınca ödemenizi buradan yaparsınız. '
                    '24 saat içinde yanıt vermezse sipariş kapanır, sizden ödeme alınmaz.'
              : 'Henüz teklif bulunmuyor. Ustalar teklif verdikçe burada görünecek.',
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
        final isEquipped = offer['providerEquipped'] == true;

        return IncomingProviderOfferCard(
          providerId: providerId,
          customerTotal: customerPricing.customerTotal,
          note: note,
          status: status,
          isEquipped: isEquipped,
          onAccept: () async {
            final currentUserId = widget.currentUserId;
            if (currentUserId == null ||
                currentUserId != widget.job.customerId) {
              showThemedSnackBar(
                context,
                'Bu teklifi sadece iş sahibi onaylayabilir.',
                type: FeedbackType.error,
              );
              return;
            }

            try {
              final legalOutcome = await LegalPrerequisiteGate.satisfy(
                context,
                ref,
                actionKey: LegalProtectedAction.customerOfferAccept,
                personaRole: 'customer',
                workspace: 'customer',
                scope: {
                  'jobId': widget.job.id,
                  'offerId': offerId,
                  'providerId': providerId,
                },
                testRunId: widget.job.testRunId,
                placeholderData: {
                  'customer.fullName':
                      ref.read(currentUserModelProvider).value?.legalFullName ??
                      'Müşteri',
                  'provider.fullName': providerId,
                  'offer.customerTotal': customerPricing.customerTotal
                      .toStringAsFixed(2),
                  'workPackage.title': widget.job.title,
                },
              );
              if (!context.mounted) return;
              if (legalOutcome == LegalGateOutcome.justAccepted) {
                LegalPrerequisiteGate.showAcceptedSnackBar(context);
                return;
              }
              if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
                showThemedSnackBar(
                  context,
                  'Teklif kabulü için gerekli sözleşmeleri onaylayın.',
                  type: FeedbackType.warning,
                );
                return;
              }
              await ref
                  .read(firestoreServiceProvider)
                  .acceptOffer(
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
                SafeUserError.messageFor(
                  e,
                  fallback: SafeUserError.offerAcceptFailure,
                ),
                type: FeedbackType.error,
              );
            }
          },
        );
      },
    );
  }
}

/// Müşteri sabit keşif bedeli ödeme kartı (teklif yok, sistem fiyatı).
class _DiscoveryFixedPaymentSection extends ConsumerStatefulWidget {
  const _DiscoveryFixedPaymentSection({required this.job});

  final JobCard job;

  @override
  ConsumerState<_DiscoveryFixedPaymentSection> createState() =>
      _DiscoveryFixedPaymentSectionState();
}

class _DiscoveryFixedPaymentSectionState
    extends ConsumerState<_DiscoveryFixedPaymentSection> {
  bool _submitting = false;

  bool get _isPaymentPending =>
      DiscoveryFlowService.canPayDiscovery(widget.job) &&
      widget.job.paymentStatus != PaymentStatus.mockPaid;

  @override
  Widget build(BuildContext context) {
    if (!DiscoveryFlowService.isDiscoveryJob(widget.job)) {
      return const SizedBox.shrink();
    }
    final selectedOp = widget.job.selectedDiscoveryOperatorId?.trim();
    if (selectedOp == null || selectedOp.isEmpty) {
      return Container(
        width: double.infinity,
        margin: EdgeInsets.only(bottom: 12.h),
        padding: EdgeInsets.all(16.w),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
          ),
        ),
        child: Text(
          DiscoveryFlowConstants.customerPaymentRequiresOperator,
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.9),
            fontSize: 13,
          ),
        ),
      );
    }

    if (!_isPaymentPending) return const SizedBox.shrink();

    final customer = ref.watch(currentUserModelProvider).value;
    final staff = ref.watch(currentStaffProvider).valueOrNull;
    final isOwner = customer?.uid == widget.job.customerId;
    final canMock = MockPaymentPolicy.canUseMockPayment(
      customer: customer,
      staff: staff,
      job: widget.job,
    );

    final pricing = DiscoveryPricing.fromMap(widget.job.discoveryPricing);
    // discoveryPricing is only persisted once an operator accepts the job
    // (discovery_operator_requests.ts computes it lazily) — before that,
    // fall back to the same fixed-tier computation so the customer sees
    // the real amount they'll be charged, not a misleading ₺0.00.
    final fallbackPricing = CleanzaDiscoveryPricing.compute(
      widget.job.discoveryTier ?? 'standard',
    );
    final tierLabel = pricing?.label ?? fallbackPricing.label;
    final customerTotal =
        pricing?.customerTotal ?? fallbackPricing.customerTotal;

    return Container(
      width: double.infinity,
      margin: EdgeInsets.only(bottom: 12.h),
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.5),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Bu iş için keşif gerekiyor',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            'İşinizin doğru ustalara yönlendirilmesi için önce saha keşfi yapılacaktır.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontSize: 13,
            ),
          ),
          SizedBox(height: 12.h),
          _row('Keşif paketi', tierLabel),
          _row(
            'Keşif bedeli toplamı',
            '₺${customerTotal.toStringAsFixed(2)}',
            highlight: true,
          ),
          SizedBox(height: 12.h),
          Text(
            'Keşif kapsamı:',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
              fontSize: 13,
            ),
          ),
          SizedBox(height: 4.h),
          ...const [
            'Yerinde kontrol',
            'Foto/video kayıt',
            'Ölçüm',
            'İş kalemlerine ayırma',
            'Keşif raporu',
          ].map(
            (e) => Padding(
              padding: EdgeInsets.symmetric(vertical: 2.h),
              child: Row(
                children: [
                  Icon(
                    Icons.check_circle_outline,
                    size: 16,
                    color: AppTheme.accentMustard,
                  ),
                  SizedBox(width: 8.w),
                  Text(
                    e,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.9),
                      fontSize: 13,
                    ),
                  ),
                ],
              ),
            ),
          ),
          SizedBox(height: 14.h),
          if (isOwner || (staff?.isAdminRole ?? false))
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: _submitting
                    ? null
                    : () => _askTeamForDiscoveryPayment(context),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.primaryOlive,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                child: const Text(
                  'Keşif ödemesi için bize yazın',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
            ),
          if (canMock) ...[
            SizedBox(height: 8.h),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: _submitting ? null : _payMock,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.textCream,
                  side: BorderSide(
                    color: AppTheme.accentMustard.withValues(alpha: 0.7),
                  ),
                  padding: const EdgeInsets.symmetric(vertical: 12),
                ),
                child: Text(
                  _submitting
                      ? 'İşleniyor...'
                      : 'Test Keşif Ödemesini Başarılı Say',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _row(String label, String value, {bool highlight = false}) {
    return Padding(
      padding: EdgeInsets.symmetric(vertical: 3.h),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
              fontSize: 13,
            ),
          ),
          Text(
            value,
            style: TextStyle(
              color: highlight ? AppTheme.accentMustard : AppTheme.textCream,
              fontWeight: highlight ? FontWeight.w700 : FontWeight.w600,
              fontSize: highlight ? 15 : 13,
            ),
          ),
        ],
      ),
    );
  }

  /// The site-visit fee cannot be paid in the app yet: createIyzicoCheckoutSession
  /// only knows accepted offers. The team takes it from here.
  void _askTeamForDiscoveryPayment(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => CustomerSupportRequestScreen(
          relatedJobId: widget.job.id,
          testRunId: widget.job.testRunId,
          initialCategory: 'payment',
          initialSubject: 'Keşif bedeli ödemesi',
        ),
      ),
    );
  }

  Future<void> _payMock() async {
    setState(() => _submitting = true);
    try {
      final legalOutcome = await LegalPrerequisiteGate.satisfy(
        context,
        ref,
        actionKey: LegalProtectedAction.customerDiscoveryPayment,
        personaRole: 'customer',
        workspace: 'customer',
        scope: {
          'jobId': widget.job.id,
          'paymentId': widget.job.id,
          'discoveryRequestId': widget.job.id,
        },
        testRunId: widget.job.testRunId,
        placeholderData: {
          'customer.fullName':
              ref.read(currentUserModelProvider).value?.legalFullName ??
              'Müşteri',
          'workPackage.title': widget.job.title,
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
          'Ödeme için gerekli sözleşmeleri kabul edin.',
          type: FeedbackType.warning,
        );
        return;
      }
      await MockPaymentService.instance.markMockPaymentReceived(
        jobId: widget.job.id,
      );
      if (!mounted) return;
      ref.invalidate(jobByIdProvider(widget.job.id));
      showThemedSnackBar(
        context,
        'Keşif ödemesi alındı. Operatör ataması bekleniyor.',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e, fallback: SafeUserError.paymentFailure),
        type: FeedbackType.error,
      );
      debugPrint('[DISCOVERY_MOCK_PAY] $e');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }
}

class _MockPaymentSection extends ConsumerStatefulWidget {
  const _MockPaymentSection({required this.job});

  final JobCard job;

  @override
  ConsumerState<_MockPaymentSection> createState() =>
      _MockPaymentSectionState();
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
        debugPrint(
          'MOCK_PAYMENT_BUTTON_HIDDEN_REASON ${visibility.hiddenReason}',
        );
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
          border: Border.all(
            color: AppTheme.accentMustard.withValues(alpha: 0.55),
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Test Ödeme Modu',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
                fontSize: 15,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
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
                        final isDiscoveryPay =
                            widget.job.firestoreStatus.trim().toLowerCase() ==
                            'discovery_payment_pending';
                        final legalOutcome =
                            await LegalPrerequisiteGate.satisfy(
                              context,
                              ref,
                              actionKey: isDiscoveryPay
                                  ? LegalProtectedAction
                                        .customerDiscoveryPayment
                                  : LegalProtectedAction
                                        .customerPaymentInitiate,
                              personaRole: 'customer',
                              workspace: 'customer',
                              scope: {
                                'jobId': widget.job.id,
                                'offerId': widget.job.acceptedOfferId,
                                'paymentId': widget.job.id,
                                if (isDiscoveryPay)
                                  'discoveryRequestId': widget.job.id,
                              },
                              testRunId: widget.job.testRunId,
                              placeholderData: {
                                'customer.fullName':
                                    ref
                                        .read(currentUserModelProvider)
                                        .value
                                        ?.legalFullName ??
                                    'Müşteri',
                                'provider.fullName':
                                    widget.job.acceptedProviderId ?? 'Usta',
                                'workPackage.title': widget.job.title,
                                'offer.customerTotal':
                                    (CustomerOfferPricing.acceptedTotal(
                                              acceptedOfferId:
                                                  widget.job.acceptedOfferId,
                                              agreedPrice:
                                                  widget.job.agreedPrice,
                                              offers: ref
                                                  .read(
                                                    jobOffersProvider(
                                                      widget.job.id,
                                                    ),
                                                  )
                                                  .valueOrNull,
                                            ) ??
                                            0)
                                        .toStringAsFixed(2),
                                'materialResponsibility': 'Müşteri',
                                'estimatedDuration': '—',
                              },
                            );
                        if (!context.mounted) return;
                        if (legalOutcome == LegalGateOutcome.justAccepted) {
                          LegalPrerequisiteGate.showAcceptedSnackBar(context);
                          return;
                        }
                        if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
                          showThemedSnackBar(
                            context,
                            'Ödeme için gerekli sözleşmeleri kabul edin.',
                            type: FeedbackType.warning,
                          );
                          return;
                        }
                        await MockPaymentService.instance
                            .markMockPaymentReceived(jobId: widget.job.id);
                        if (!context.mounted) return;
                        ref.invalidate(jobByIdProvider(widget.job.id));
                        await PaymentSuccessDialog.show(context);
                      } catch (e) {
                        if (!context.mounted) return;
                        showThemedSnackBar(
                          context,
                          SafeUserError.messageFor(
                            e,
                            fallback: SafeUserError.paymentFailure,
                          ),
                          type: FeedbackType.error,
                        );
                        debugPrint('[MOCK_PAYMENT] $e');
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
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Admin — İş Özeti',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                  ),
                ),
              ),
              if (job.isMockPayment ||
                  job.paymentStatus == PaymentStatus.mockPaid)
                const CrmStatusChip(
                  label: 'Test Ödemesi',
                  color: Colors.orange,
                ),
            ],
          ),
          SizedBox(height: 10.h),
          Text(
            'Durum: ${job.firestoreStatus} • Teklif: ${job.offerStatus}',
            style: TextStyle(color: AppTheme.textCream, fontSize: 12),
          ),
          Text(
            'Ödeme: ${job.paymentStatus.name} • Sağlayıcı: ${job.paymentProvider ?? '—'}',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if (job.isMockPayment ||
              job.paymentStatus == PaymentStatus.mockPaid) ...[
            Text(
              'Serbest bırakma: ${job.paymentReleaseStatus ?? '—'} • '
              'Payout: ${job.payoutStatus ?? '—'}',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 11,
              ),
            ),
          ],
          Text(
            'Kabul edilen teklif: ${job.acceptedOfferId ?? '—'}',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          providerAsync.when(
            loading: () => Text(
              'Usta kilidi kontrol ediliyor...',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
            ),
            error: (_, __) => Text(
              'Usta: $providerId',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 11,
              ),
            ),
            data: (provider) => Text(
              'Usta: ${provider?.displayName ?? providerId ?? '—'} • '
              'Kilit: ${UserModel.parseBool(provider?.isLockedByActiveJob) == true ? 'aktif' : 'yok'} • '
              'activeJobId: ${provider?.activeJobId ?? '—'}',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 11,
              ),
            ),
          ),
          if (job.mockPaymentConfirmedAt != null)
            Text(
              'Mock ödeme: ${formatDateTime(job.mockPaymentConfirmedAt)}',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 11,
              ),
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
          loading: () => Center(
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
                  border: Border.all(
                    color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
                  ),
                ),
                child: Text(
                  'Henüz teklif yok.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                  ),
                ),
              );
            }

            return Column(
              children: [
                for (final offer in offers) _CrmAdminOfferRow(offer: offer),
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
    final pricingSnapshot =
        offer['pricingSnapshot'] as Map<String, dynamic>? ?? pricing;
    final providerAmount = (offer['providerAmount'] as num?)?.toDouble();
    // customerTotal is intentionally not stored on the shared/public offer
    // doc (other bidding providers must not see it — spec §6.3); recompute
    // it here the same way the customer's own screen does.
    final customerTotal = CustomerOfferPricing.fromOfferMap(
      offer,
    ).customerTotal;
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
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: providerAsync.when(
        loading: () => Text(
          'Usta bilgisi yükleniyor...',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
        ),
        error: (_, __) => Text(
          'Usta: $providerId',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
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
                      provider?.displayName ??
                          offer['providerName'] as String? ??
                          providerId,
                      style: TextStyle(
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
                style: TextStyle(
                  color: AppTheme.secondaryGrey,
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Usta tutarı: ${providerAmount?.toStringAsFixed(2) ?? '—'} ₺',
                style: TextStyle(color: AppTheme.textCream, fontSize: 12),
              ),
              Text(
                'Müşteri toplam: ${customerTotal.toStringAsFixed(2)} ₺',
                style: TextStyle(color: AppTheme.textCream, fontSize: 12),
              ),
              if (pricingSnapshot != null && pricingSnapshot.isNotEmpty)
                Text(
                  'Fiyat snapshot: $pricingSnapshot',
                  style: TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 11,
                  ),
                ),
              Text(
                'Oluşturma: ${formatDateTime(createdAt)} • Güncelleme: ${formatDateTime(updatedAt)}',
                style: TextStyle(
                  color: AppTheme.secondaryGrey,
                  fontSize: 11,
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Müşteri keşif operatörü kabul isteklerini görür ve seçer.
class _DiscoveryOperatorRequestsSection extends ConsumerStatefulWidget {
  const _DiscoveryOperatorRequestsSection({required this.job});

  final JobCard job;

  @override
  ConsumerState<_DiscoveryOperatorRequestsSection> createState() =>
      _DiscoveryOperatorRequestsSectionState();
}

class _DiscoveryOperatorRequestsSectionState
    extends ConsumerState<_DiscoveryOperatorRequestsSection> {
  bool _selecting = false;
  bool _retryStream = false;

  bool get _showSection {
    if (!DiscoveryFlowService.isDiscoveryJob(widget.job)) return false;
    final status = widget.job.firestoreStatus;
    return status == DiscoveryFlowConstants.statusDiscoveryRequestOpen ||
        (status == DiscoveryFlowConstants.statusDiscoveryPaymentPending &&
            widget.job.selectedDiscoveryOperatorId == null);
  }

  @override
  Widget build(BuildContext context) {
    if (!_showSection) return const SizedBox.shrink();

    final customer = ref.watch(currentUserModelProvider).value;
    final isOwner = customer?.uid == widget.job.customerId;
    if (!isOwner) return const SizedBox.shrink();

    final streamKey = _retryStream;
    return StreamBuilder<List<Map<String, dynamic>>>(
      key: ValueKey(streamKey),
      stream: DiscoveryFlowService().watchOperatorRequests(widget.job.id),
      builder: (context, snap) {
        if (snap.hasError) {
          return Container(
            width: double.infinity,
            margin: EdgeInsets.only(bottom: 12.h),
            padding: EdgeInsets.all(16.w),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: Colors.redAccent.withValues(alpha: 0.4),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  DiscoveryFlowConstants.customerSelectOperatorTitle,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
                SizedBox(height: 8.h),
                Text(
                  DiscoveryFlowConstants.customerRequestsLoadError,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    fontSize: 13,
                  ),
                ),
                SizedBox(height: 10.h),
                OutlinedButton(
                  onPressed: () => setState(() => _retryStream = !_retryStream),
                  child: const Text('Tekrar Dene'),
                ),
              ],
            ),
          );
        }

        final requests = (snap.data ?? [])
            .where((r) => r['status'] == 'pending_customer_selection')
            .toList();

        return Container(
          width: double.infinity,
          margin: EdgeInsets.only(bottom: 12.h),
          padding: EdgeInsets.all(16.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: AppTheme.accentMustard.withValues(alpha: 0.4),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                DiscoveryFlowConstants.customerSelectOperatorTitle,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                ),
              ),
              SizedBox(height: 8.h),
              Text(
                DiscoveryFlowConstants.customerSelectOperatorBody,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  fontSize: 13,
                ),
              ),
              SizedBox(height: 10.h),
              if (snap.connectionState == ConnectionState.waiting &&
                  !snap.hasData)
                Center(
                  child: Padding(
                    padding: EdgeInsets.all(12),
                    child: CircularProgressIndicator(
                      color: AppTheme.accentMustard,
                    ),
                  ),
                )
              else if (requests.isEmpty)
                Text(
                  DiscoveryFlowConstants.customerNoOperatorRequests,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    fontSize: 13,
                  ),
                )
              else
                ...requests.map((req) => _requestCard(req)),
            ],
          ),
        );
      },
    );
  }

  Widget _requestCard(Map<String, dynamic> req) {
    final operatorId =
        req['operatorId']?.toString() ?? req['id']?.toString() ?? '';
    final name = req['operatorName']?.toString() ?? 'Operatör';
    final city = req['operatorCity']?.toString();
    final rating = (req['operatorRating'] as num?)?.toDouble();
    final completed =
        (req['operatorCompletedDiscoveryCount'] as num?)?.toInt() ?? 0;
    final tierLabel =
        req['discoveryTierLabel']?.toString() ??
        widget.job.discoveryTier ??
        'Keşif';
    final customerTotal =
        (req['customerTotal'] as num?)?.toDouble() ??
        (widget.job.discoveryPricing?['customerTotal'] as num?)?.toDouble();
    final createdAt = req['createdAt'];
    String? requestTime;
    if (createdAt is Timestamp) {
      requestTime = CustomerJobMatcher.formatTimeAgo(createdAt.toDate());
    }

    return Container(
      margin: EdgeInsets.only(bottom: 10.h),
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.35),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            name,
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
            ),
          ),
          if (city != null && city.isNotEmpty)
            Text(
              'Bölge: $city',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
          if (rating != null)
            Text(
              'Puan: ${rating.toStringAsFixed(1)}',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
          if (completed > 0)
            Text(
              'Tamamlanan keşif: $completed',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
          Text(
            'Paket: $tierLabel',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          if (customerTotal != null)
            Text(
              'Keşif bedeli: ₺${customerTotal.toStringAsFixed(2)}',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontSize: 13,
              ),
            ),
          if (requestTime != null)
            Text(
              'İstek zamanı: $requestTime',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
          SizedBox(height: 8.h),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: _selecting
                  ? null
                  : () async {
                      setState(() => _selecting = true);
                      try {
                        await DiscoveryFlowService().selectOperator(
                          jobId: widget.job.id,
                          operatorId: operatorId,
                        );
                        if (!mounted) return;
                        showThemedSnackBar(
                          context,
                          DiscoveryFlowConstants
                              .customerOperatorSelectedMessage,
                          type: FeedbackType.success,
                        );
                      } catch (e) {
                        if (!mounted) return;
                        showThemedSnackBar(
                          context,
                          SafeUserError.messageFor(
                            e,
                            fallback: SafeUserError.operatorSelectFailure,
                          ),
                          type: FeedbackType.error,
                        );
                      } finally {
                        if (mounted) setState(() => _selecting = false);
                      }
                    },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.primaryOlive,
              ),
              child: _selecting
                  ? const SizedBox(
                      height: 18,
                      width: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Bu Operatörü Seç'),
            ),
          ),
        ],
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
