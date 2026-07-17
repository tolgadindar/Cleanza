import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/marketplace/project_orchestration.dart';
import '../core/marketplace/workplan_child_ordering.dart';
import '../core/pricing/customer_offer_pricing.dart';
import '../core/theme/app_theme.dart';
import '../core/time/job_timestamp_formatter.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../services/discovery_flow_service.dart';
import '../utils/feedback_utils.dart';
import '../widgets/customer/incoming_provider_offer_card.dart';
import 'payment_pending_screen.dart';
import 'pro_profile_screen.dart';

/// [İş Adı] Teklifleri — child jobId ile sorgular.
class CustomerChildOffersScreen extends ConsumerWidget {
  const CustomerChildOffersScreen({
    super.key,
    required this.parentJobId,
    required this.childJobId,
  });

  final String parentJobId;
  final String childJobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final childAsync = ref.watch(jobByIdProvider(childJobId));
    final offersAsync = ref.watch(jobOffersProvider(childJobId));

    return childAsync.when(
      loading: () => const Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        body: Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
      ),
      error: (e, _) => Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          title: const Text('Teklifler'),
          backgroundColor: AppTheme.surfaceOlive,
          foregroundColor: AppTheme.textCream,
        ),
        body: Center(
          child: Text('$e', style: const TextStyle(color: AppTheme.textCream)),
        ),
      ),
      data: (child) {
        if (child == null) {
          return Scaffold(
            backgroundColor: AppTheme.backgroundOlive,
            appBar: AppBar(
              title: const Text('Teklifler'),
              backgroundColor: AppTheme.surfaceOlive,
              foregroundColor: AppTheme.textCream,
            ),
            body: const Center(
              child: Text(
                'İş bulunamadı.',
                style: TextStyle(color: AppTheme.textCream),
              ),
            ),
          );
        }

        return StreamBuilder<List<JobCard>>(
          stream: DiscoveryFlowService().watchChildJobs(parentJobId),
          builder: (context, snap) {
            final siblings = snap.data ?? const <JobCard>[];
            final parent = ref.watch(jobByIdProvider(parentJobId)).valueOrNull;
            final title = WorkPlanChildOrdering.displayName(
              child,
              discoveryReport: parent?.discoveryReport,
            );
            final blocked = ProjectOrchestration.isOfferDependencyBlocked(
              child,
              siblings,
            );

            return Scaffold(
              backgroundColor: AppTheme.backgroundOlive,
              appBar: AppBar(
                title: Text('$title Teklifleri'),
                backgroundColor: AppTheme.surfaceOlive,
                foregroundColor: AppTheme.textCream,
              ),
              body: offersAsync.when(
                loading: () => const Center(
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                ),
                error: (e, _) => Center(
                  child: Text(
                    'Teklifler yüklenemedi: $e',
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                ),
                data: (offers) {
                  final pending = offers.where((o) {
                    final st = (o['status']?.toString() ?? '').toLowerCase();
                    return st == 'pending' ||
                        st == 'submitted' ||
                        st == 'active' ||
                        st.isEmpty;
                  }).toList();

                  if (pending.isEmpty) {
                    return const Center(
                      child: Padding(
                        padding: EdgeInsets.all(24),
                        child: Text(
                          'Bu iş adımı için henüz teklif gelmedi.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: AppTheme.textCream,
                            height: 1.4,
                          ),
                        ),
                      ),
                    );
                  }

                  return ListView(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                    children: [
                      if (blocked) ...[
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(14),
                          margin: const EdgeInsets.only(bottom: 14),
                          decoration: BoxDecoration(
                            color: Colors.orange.withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: Colors.orangeAccent.withValues(alpha: 0.5),
                            ),
                          ),
                          child: const Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Bu teklif sonraki bir iş aşamasına aittir.',
                                style: TextStyle(
                                  color: AppTheme.textCream,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              SizedBox(height: 6),
                              Text(
                                'Teklif saklandı. Önce önceki iş adımlarının '
                                'tamamlanması gerekiyor. Kabul ve ödeme şimdilik kapalı.',
                                style: TextStyle(
                                  color: AppTheme.textCream,
                                  height: 1.4,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                      for (final offer in pending) ...[
                        _OfferBlock(
                          offer: offer,
                          blocked: blocked,
                          child: child,
                        ),
                        SizedBox(height: 12.h),
                      ],
                    ],
                  );
                },
              ),
            );
          },
        );
      },
    );
  }
}

class _OfferBlock extends ConsumerWidget {
  const _OfferBlock({
    required this.offer,
    required this.blocked,
    required this.child,
  });

  final Map<String, dynamic> offer;
  final bool blocked;
  final JobCard child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final providerId = offer['providerId']?.toString() ?? '';
    final pricing = CustomerOfferPricing.fromOfferMap(offer);
    final createdAt = offer['createdAt'];
    DateTime? created;
    if (createdAt is DateTime) {
      created = createdAt;
    } else {
      try {
        created = (createdAt as dynamic).toDate() as DateTime?;
      } catch (_) {}
    }
    final note = offer['note']?.toString();
    final duration =
        offer['estimatedDuration']?.toString() ??
        offer['durationText']?.toString();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        IncomingProviderOfferCard(
          providerId: providerId,
          customerTotal: pricing.customerTotal,
          status: offer['status']?.toString() ?? 'pending',
          note: note,
          onAccept: blocked
              ? () {
                  showThemedSnackBar(
                    context,
                    'Önceki iş adımı tamamlanmadan teklif seçilemez.',
                    type: FeedbackType.warning,
                  );
                }
              : () async {
                  try {
                    await ref
                        .read(firestoreServiceProvider)
                        .acceptOffer(
                          jobId: child.id,
                          offerId: offer['id']?.toString() ?? '',
                          providerId: providerId,
                        );
                    if (!context.mounted) return;
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => PaymentPendingScreen(
                          jobId: child.id,
                          acceptedOfferId: offer['id']?.toString(),
                          acceptedProviderId: providerId,
                          customerTotal: pricing.customerTotal,
                        ),
                      ),
                    );
                  } catch (e) {
                    if (context.mounted) {
                      showThemedSnackBar(
                        context,
                        '$e',
                        type: FeedbackType.error,
                      );
                    }
                  }
                },
        ),
        if (created != null || duration != null) ...[
          const SizedBox(height: 6),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: Text(
              [
                if (created != null)
                  'Teklif: ${JobTimestampFormatter.exact(created)}',
                if (duration != null) 'Süre: $duration',
              ].join(' · '),
              style: const TextStyle(color: Colors.white38, fontSize: 12),
            ),
          ),
        ],
        TextButton(
          onPressed: providerId.isEmpty
              ? null
              : () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => ProProfileScreen(providerId: providerId),
                    ),
                  );
                },
          child: const Text('Usta Profilini İncele'),
        ),
      ],
    );
  }
}
