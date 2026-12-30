import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import '../services/firestore_service.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/cleanza_quotes/provider_quotes_banner.dart';
import '../features/fixed_prices/provider_fixed_orders_screen.dart';
import '../models/job_card.dart';
import '../core/jobs/job_display_formatter.dart';
import '../core/auth/dashboard_access.dart';
import '../core/pricing/customer_offer_pricing.dart';
import '../core/marketplace/provider_offer_display.dart';
import '../core/marketplace/provider_home_routing.dart';
import '../core/theme/app_theme.dart';
import 'provider_job_detail_screen.dart';

class ProviderOffersScreen extends ConsumerWidget {
  const ProviderOffersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return ProviderDashboardGate(child: const _ProviderOffersBody());
  }
}

class _ProviderOffersBody extends ConsumerWidget {
  const _ProviderOffersBody();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final access = ref.watch(providerDashboardAccessProvider);
    if (!access.canRunQueries) {
      return const SizedBox.shrink();
    }

    final routeState = ref.watch(providerHomeRouteProvider);
    final offersAsync = ref.watch(providerOffersProvider(access.userId!));
    final providerUid = access.userId!;
    final lockedToJobId = access.profile?.activeJobId;

    return Container(
      color: AppTheme.backgroundOlive,
      child: Column(
        children: [
          if (routeState.decision == ProviderHomeRouteDecision.missingActiveJob)
            ProviderHomeRoutingDebugPanel(routeState: routeState),
          ProviderQuotesBanner(
            uid: providerUid,
            margin: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          ),
          const ProviderFixedOrdersBanner(
            margin: EdgeInsets.fromLTRB(16, 12, 16, 0),
          ),
          Expanded(
            child: offersAsync.when(
              data: (offers) {
                if (offers.isEmpty) {
                  return Center(
                    child: Padding(
                      padding: EdgeInsets.all(40.w),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.inbox_outlined,
                            size: 60,
                            color: AppTheme.textCream,
                          ),
                          const SizedBox(height: 16),
                          Text(
                            'Henüz teklif bulunmuyor',
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 16,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            'Teklifleriniz burada görünecek',
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 12,
                            ),
                            textAlign: TextAlign.center,
                          ),
                        ],
                      ),
                    ),
                  );
                }

                return Container(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [AppTheme.primaryOlive, AppTheme.backgroundOlive],
                    ),
                  ),
                  child: ListView.builder(
                    padding: EdgeInsets.all(16.w),
                    itemCount: offers.length,
                    itemBuilder: (context, index) {
                      final offer = offers[index];
                      final jobId = offer['jobId'] as String?;
                      if (jobId == null || jobId.isEmpty) {
                        return const SizedBox.shrink();
                      }

                      final status = offer['status'] as String? ?? 'pending';
                      final providerPricing = ProviderOfferPricing.fromOfferMap(
                        offer,
                      );
                      final note = offer['note'] as String?;
                      final createdAt = offer['createdAt'] as Timestamp?;
                      final jobAsync = ref.watch(jobByIdProvider(jobId));

                      return jobAsync.when(
                        data: (job) {
                          if (job == null) {
                            return ListTile(
                              leading: Icon(
                                Icons.error,
                                color: AppTheme.accentMustard,
                              ),
                              title: Text(
                                'İş bilgisi alınamadı',
                                style: TextStyle(color: AppTheme.textCream),
                              ),
                            );
                          }

                          return _buildExpandableOfferCard(
                            context,
                            offer,
                            job,
                            status,
                            providerPricing.providerAmount,
                            note,
                            createdAt,
                            providerUid: providerUid,
                            lockedToJobId: lockedToJobId,
                          );
                        },
                        loading: () => ListTile(
                          leading: CircularProgressIndicator(
                            color: AppTheme.textCream,
                          ),
                          title: Text(
                            'İş bilgisi yükleniyor...',
                            style: TextStyle(color: AppTheme.textCream),
                          ),
                        ),
                        error: (error, _) {
                          final closed = FirestoreService.isJobClosedToViewer(
                            error,
                          );
                          return ListTile(
                            leading: Icon(
                              closed ? Icons.lock_outline : Icons.error,
                              color: AppTheme.accentMustard,
                            ),
                            title: Text(
                              closed
                                  ? 'Bu iş artık teklife açık değil'
                                  : 'İş bilgisi alınamadı',
                              style: TextStyle(color: AppTheme.textCream),
                            ),
                            subtitle: closed
                                ? Text(
                                    'Senin teklifin: '
                                    '${providerPricing.providerAmount.toStringAsFixed(0)} TL',
                                    style: TextStyle(
                                      color: AppTheme.secondaryGrey,
                                    ),
                                  )
                                : null,
                          );
                        },
                      );
                    },
                  ),
                );
              },
              loading: () => Center(
                child: CircularProgressIndicator(color: AppTheme.textCream),
              ),
              error: (err, _) => Center(
                child: Text(
                  'Teklifler yüklenemedi: $err',
                  style: TextStyle(color: AppTheme.textCream),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildExpandableOfferCard(
    BuildContext context,
    Map<String, dynamic> offer,
    JobCard job,
    String status,
    num providerAmount,
    String? note,
    Timestamp? createdAt, {
    required String providerUid,
    String? lockedToJobId,
  }) {
    final cardStatus = ProviderOfferDisplay.resolveCardStatus(
      offerStatus: status,
      job: job,
      providerId: providerUid,
      providerLockedToJob: lockedToJobId == job.id,
    );
    final statusColor = Color(cardStatus.colorArgb);

    String dateText = '';
    if (createdAt != null) {
      final date = createdAt.toDate();
      dateText = '${date.day}/${date.month}/${date.year}';
    }

    void openActiveJob() {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => ProviderJobDetailScreen(
            jobId: job.id,
            activeJobMode: cardStatus.opensActiveJob,
          ),
        ),
      );
    }

    return Card(
      elevation: 0,
      color: AppTheme.surfaceOlive,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.35)),
      ),
      child: ExpansionTile(
        tilePadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        shape: const Border(),
        leading: Container(
          padding: EdgeInsets.all(10.w),
          decoration: BoxDecoration(
            color: AppTheme.accentMustard.withOpacity(0.2),
            shape: BoxShape.circle,
          ),
          child: Icon(Icons.description, color: AppTheme.textCream),
        ),
        title: Text(
          job.title,
          style: TextStyle(
            fontWeight: FontWeight.bold,
            fontSize: 16,
            color: AppTheme.textCream,
          ),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(height: 4.h),
            Text(
              'Teklifiniz: ₺${providerAmount.toStringAsFixed(2)}',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w600,
              ),
            ),
            SizedBox(height: 4.h),
            Row(
              children: [
                Icon(Icons.circle, size: 10, color: statusColor),
                SizedBox(width: 6.w),
                Expanded(
                  child: Text(
                    cardStatus.label,
                    style: TextStyle(
                      color: statusColor,
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                if (dateText.isNotEmpty)
                  Text(
                    dateText,
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 12,
                    ),
                  ),
              ],
            ),
          ],
        ),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
            child: Container(
              width: double.infinity,
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withOpacity(0.3),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildDetailRow(
                    Icons.person,
                    'Müşteri',
                    ProviderOfferDisplay.customerLabel(job),
                  ),
                  SizedBox(height: 8.h),
                  _buildDetailRow(
                    Icons.location_on,
                    'Konum',
                    JobDisplayFormatter.formatLocationSummary(
                      job,
                      viewerUid: providerUid,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Divider(color: AppTheme.secondaryGrey),
                  SizedBox(height: 8.h),
                  Text(
                    'İş Açıklaması:',
                    style: TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                      color: AppTheme.textCream,
                    ),
                  ),
                  SizedBox(height: 4.h),
                  Text(
                    job.description,
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 13,
                    ),
                  ),
                  if (note != null && note.isNotEmpty) ...[
                    SizedBox(height: 8.h),
                    Divider(color: AppTheme.secondaryGrey),
                    SizedBox(height: 8.h),
                    Text(
                      'Teklif Notu:',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                        color: AppTheme.textCream,
                      ),
                    ),
                    SizedBox(height: 4.h),
                    Text(
                      note,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 13,
                      ),
                    ),
                  ],
                  if (status == 'pending' || cardStatus.opensActiveJob) ...[
                    SizedBox(height: 16.h),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: openActiveJob,
                        icon: const Icon(Icons.work_outline, size: 18),
                        label: Text(
                          cardStatus.isAccepted
                              ? 'Aktif İşe Git'
                              : 'İş Detayına Git',
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.accentMustard,
                          foregroundColor: AppTheme.backgroundOlive,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDetailRow(IconData icon, String label, String value) {
    return Row(
      children: [
        Icon(icon, size: 16, color: AppTheme.accentMustard),
        SizedBox(width: 8.w),
        Text(
          '$label: ',
          style: TextStyle(color: AppTheme.textCream, fontSize: 13),
        ),
        Expanded(
          child: Text(
            value,
            style: TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 13,
              color: AppTheme.textCream,
            ),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    );
  }
}
