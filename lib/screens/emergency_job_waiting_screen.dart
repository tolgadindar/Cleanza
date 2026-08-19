import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/marketplace/emergency_job_ux.dart';
import '../core/pricing/customer_offer_pricing.dart';
import '../core/marketplace/job_lifecycle.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../utils/feedback_utils.dart';
import '../widgets/customer/customer_job_actions_bar.dart';
import '../widgets/customer/incoming_provider_offer_card.dart';
import '../widgets/marketplace/emergency_badge.dart';
import '../widgets/marketplace/job_status_chip.dart';
import 'payment_pending_screen.dart';

class EmergencyJobWaitingScreen extends ConsumerWidget {
  const EmergencyJobWaitingScreen({super.key, required this.jobId});

  final String jobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jobAsync = ref.watch(jobByIdProvider(jobId));

    return PopScope(
      canPop: true,
      child: Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.customer,
          title: EmergencyJobUx.waitingTitle,
        ),
        body: jobAsync.when(
          data: (job) {
            if (job == null) {
              return const Center(
                child: Text(
                  'Talep bulunamadı',
                  style: TextStyle(color: AppTheme.textCream),
                ),
              );
            }
            if (job.firestoreStatus == JobLifecycleStatus.cancelled) {
              return _CancelledState(onClose: () => Navigator.pop(context));
            }
            return _WaitingBody(job: job);
          },
          loading: () => const Center(
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          ),
          error: (_, __) => const Center(
            child: Text(
              'Talep yüklenemedi',
              style: TextStyle(color: AppTheme.textCream),
            ),
          ),
        ),
      ),
    );
  }
}

class _WaitingBody extends ConsumerWidget {
  const _WaitingBody({required this.job});

  final JobCard job;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final offersAsync = ref.watch(jobOffersProvider(job.id));

    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: double.infinity,
            padding: EdgeInsets.all(16.w),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: AppTheme.accentMustard.withValues(alpha: 0.45),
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
                    Text(
                      job.category,
                      style: const TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                        fontSize: 18,
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: AppTheme.accentMustard.withValues(alpha: 0.18),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: AppTheme.accentMustard.withValues(alpha: 0.5),
                        ),
                      ),
                      child: Text(
                        JobStatusMapper.turkishLabelForJob(job),
                        style: const TextStyle(
                          color: AppTheme.accentMustard,
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                        ),
                      ),
                    ),
                  ],
                ),
                SizedBox(height: 12.h),
                const EmergencyBadge(showSla: true),
                SizedBox(height: 12.h),
                Text(
                  EmergencyJobUx.waitingPrimaryText,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.9),
                    height: 1.45,
                  ),
                ),
                SizedBox(height: 8.h),
                Text(
                  EmergencyJobUx.waitingSecondaryText,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.72),
                    fontSize: 13,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
          SizedBox(height: 24.h),
          Text(
            'Gelen Teklifler',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16.sp,
            ),
          ),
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
                    border: Border.all(
                      color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
                    ),
                  ),
                  child: Text(
                    EmergencyJobUx.noOffersYetText,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                    ),
                  ),
                );
              }

              return ListView.separated(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: offers.length,
                separatorBuilder: (_, __) => SizedBox(height: 12.h),
                itemBuilder: (context, index) {
                  final offer = offers[index];
                  final status = offer['status'] as String? ?? 'pending';
                  return IncomingProviderOfferCard(
                    providerId: offer['providerId'] as String? ?? '',
                    customerTotal: CustomerOfferPricing.fromOfferMap(
                      offer,
                    ).customerTotal,
                    note: offer['note'] as String?,
                    status: status,
                    onAccept: status == 'pending'
                        ? () async {
                            final offerId = offer['id'] as String? ?? '';
                            final providerId =
                                offer['providerId'] as String? ?? '';
                            if (offerId.isEmpty || providerId.isEmpty) return;
                            try {
                              await ref
                                  .read(firestoreServiceProvider)
                                  .acceptOffer(
                                    offerId: offerId,
                                    jobId: job.id,
                                    providerId: providerId,
                                  );
                              if (!context.mounted) return;
                              ref.invalidate(jobByIdProvider(job.id));
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => PaymentPendingScreen(
                                    jobId: job.id,
                                    acceptedOfferId: offerId,
                                    acceptedProviderId: providerId,
                                    customerTotal:
                                        CustomerOfferPricing.fromOfferMap(
                                          offer,
                                        ).customerTotal,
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
                          }
                        : () {},
                  );
                },
              );
            },
            loading: () => const Center(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: CircularProgressIndicator(color: AppTheme.accentMustard),
              ),
            ),
            error: (_, __) => Text(
              'Teklifler yüklenemedi',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
              ),
            ),
          ),
          SizedBox(height: 32.h),
          CustomerJobActionsBar(job: job, compact: true, onViewOffers: () {}),
        ],
      ),
    );
  }
}

class _CancelledState extends StatelessWidget {
  const _CancelledState({required this.onClose});

  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(
              Icons.cancel_outlined,
              color: AppTheme.textCream,
              size: 48,
            ),
            const SizedBox(height: 16),
            const Text(
              'Bu acil talep iptal edildi.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.textCream, fontSize: 16),
            ),
            const SizedBox(height: 20),
            ElevatedButton(
              onPressed: onClose,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
              ),
              child: const Text(
                'Kapat',
                style: TextStyle(color: AppTheme.backgroundOlive),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
