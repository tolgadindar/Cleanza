import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/shell/workspace_destinations.dart';
import '../../core/teams/customer_team_offer_query.dart';
import '../../core/teams/customer_team_offer_service.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../../models/team_project_offer_model.dart';
import '../../models/user_model.dart';
import '../../services/team_service.dart';
import '../../core/errors/safe_user_error.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import 'customer_team_offer_detail_screen.dart';
import 'customer_team_project_payment_screen.dart';

/// Resolves a deep-linked preferred offer within an already-filtered visible list.
@visibleForTesting
TeamProjectOfferModel? resolvePreferredTeamOffer({
  required List<TeamProjectOfferModel> visibleOffers,
  required String? preferredOfferId,
  required String projectId,
  required String packageId,
  required String customerId,
  UserModel? user,
  JobCard? project,
}) {
  final pref = preferredOfferId?.trim() ?? '';
  if (pref.isEmpty) return null;

  for (final o in visibleOffers) {
    if (o.offerId != pref) continue;
    if (packageId.trim().isNotEmpty && o.packageId.trim() != packageId.trim()) {
      continue;
    }
    if (customerId.trim().isNotEmpty &&
        o.customerId.trim().isNotEmpty &&
        o.customerId.trim() != customerId.trim()) {
      continue;
    }
    final offerProject = (o.projectId ?? o.parentJobId).trim();
    if (projectId.trim().isNotEmpty &&
        offerProject.isNotEmpty &&
        offerProject != projectId.trim() &&
        o.parentJobId.trim() != projectId.trim()) {
      continue;
    }
    if (!CustomerTeamOfferQuery.actionableStatuses.contains(o.status)) {
      continue;
    }

    // Same-UID: hide real self-deals; allow isolated Super Test boundary.
    final creator = (o.createdByUserId ?? '').trim();
    if (creator.isNotEmpty && creator == customerId.trim()) {
      if (o.isTestData != true) continue;
      final customerKey = (o.customerActorKey ?? '').trim();
      final teamKey = (o.teamActorKey ?? o.testActorKey ?? '').trim();
      final customerOk =
          customerKey.isEmpty || customerKey == 'supertest:customer';
      final teamOk =
          teamKey.isEmpty ||
          teamKey == 'supertest:team_owner' ||
          teamKey == 'supertest:team';
      if (!customerOk || !teamOk) continue;
      if (user != null &&
          (user.isTestAccount != true || user.isSuperTestAccount != true)) {
        continue;
      }
      if (project != null && project.isTestData != true) continue;
    }
    return o;
  }
  return null;
}

/// Customer comparison list for team project offers (canonical package query).
class CustomerTeamOffersScreen extends ConsumerStatefulWidget {
  const CustomerTeamOffersScreen({
    super.key,
    required this.projectId,
    required this.packageId,
    this.preferredOfferId,
    this.embedded = false,
  });

  final String projectId;
  final String packageId;

  /// Optional deep-link target from a notification.
  final String? preferredOfferId;
  final bool embedded;

  @override
  ConsumerState<CustomerTeamOffersScreen> createState() =>
      _CustomerTeamOffersScreenState();
}

class _CustomerTeamOffersScreenState
    extends ConsumerState<CustomerTeamOffersScreen> {
  bool _openedPreferred = false;

  @override
  Widget build(BuildContext context) {
    final userAsync = ref.watch(currentUserModelProvider);
    final jobAsync = ref.watch(jobByIdProvider(widget.projectId));

    final body = userAsync.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => Center(child: Text(SafeUserError.messageFor(e))),
      data: (user) {
        return jobAsync.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => Center(child: Text(SafeUserError.messageFor(e))),
          data: (job) {
            if (job == null) {
              return const Center(
                child: Text(
                  'Proje bulunamadı',
                  style: TextStyle(color: AppTheme.textCream),
                ),
              );
            }
            return _OffersList(
              project: job,
              packageId: widget.packageId,
              customerId: user?.uid ?? job.customerId,
              user: user,
              preferredOfferId: widget.preferredOfferId,
              onPreferredReady: (offer) {
                if (_openedPreferred || !mounted) return;
                _openedPreferred = true;
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (!mounted) return;
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => CustomerTeamOfferDetailScreen(
                        offer: offer,
                        project: job,
                      ),
                    ),
                  );
                });
              },
            );
          },
        );
      },
    );

    if (widget.embedded) {
      return ColoredBox(color: AppTheme.backgroundOlive, child: body);
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Ekip Teklifleri',
      ),
      body: body,
    );
  }
}

class _OffersList extends ConsumerWidget {
  const _OffersList({
    required this.project,
    required this.packageId,
    required this.customerId,
    required this.user,
    required this.preferredOfferId,
    required this.onPreferredReady,
  });

  final JobCard project;
  final String packageId;
  final String customerId;
  final UserModel? user;
  final String? preferredOfferId;
  final ValueChanged<TeamProjectOfferModel> onPreferredReady;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return StreamBuilder<CustomerTeamOfferQueryResult>(
      stream: ref
          .read(customerTeamOfferServiceProvider)
          .watchOffersResult(
            projectId: project.id,
            packageId: packageId,
            customerId: customerId,
            preferOfferId: preferredOfferId,
          ),
      builder: (context, snap) {
        if (snap.connectionState == ConnectionState.waiting && !snap.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final result = snap.data;
        final offers = result?.offers ?? const <TeamProjectOfferModel>[];

        final preferred = resolvePreferredTeamOffer(
          visibleOffers: offers,
          preferredOfferId: preferredOfferId,
          projectId: project.id,
          packageId: packageId,
          customerId: customerId,
          user: user,
          project: project,
        );
        if (preferred != null) {
          onPreferredReady(preferred);
        }

        if (offers.isEmpty) {
          final reason = result?.visibilityReason;
          return Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Henüz incelenebilir ekip teklifi yok.',
                  style: TextStyle(color: AppTheme.textCream, height: 1.4),
                ),
                if (kDebugMode &&
                    reason != null &&
                    reason.isNotEmpty &&
                    reason != 'visible') ...[
                  const SizedBox(height: 12),
                  Text(
                    'Tanı: $reason',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.55),
                      fontSize: 12,
                      height: 1.35,
                    ),
                  ),
                ],
              ],
            ),
          );
        }

        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          children: [
            const Text(
              'Ekip Teklifleri',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 20,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Projenizi üstlenmek isteyen ekiplerin tekliflerini karşılaştırın.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
              ),
            ),
            const SizedBox(height: 16),
            ...offers.map(
              (o) => _OfferCard(
                offer: o,
                highlighted: preferred?.offerId == o.offerId,
                onSelect: () => _accept(context, ref, o),
                onPay: () {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => CustomerTeamProjectPaymentScreen(
                        parentJobId: project.id,
                        offerId: o.offerId,
                        teamProjectId: project.selectedTeamProjectId,
                      ),
                    ),
                  );
                },
                onDetail: () {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => CustomerTeamOfferDetailScreen(
                        offer: o,
                        project: project,
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        );
      },
    );
  }

  Future<void> _accept(
    BuildContext context,
    WidgetRef ref,
    TeamProjectOfferModel offer,
  ) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          'Bu ekibi seç',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          '${offer.teamNameSnapshot ?? 'Ekip'} teklifini kabul etmek istiyor musunuz?',
          style: const TextStyle(color: AppTheme.textCream),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Bu Ekibi Seç'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref
          .read(teamServiceProvider)
          .acceptTeamProjectOffer(offerId: offer.offerId);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Ekip seçildi. Proje ödemesine geçebilirsiniz.'),
          ),
        );
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => CustomerTeamProjectPaymentScreen(
              parentJobId: project.id,
              offerId: offer.offerId,
            ),
          ),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(SafeUserError.messageFor(e))));
      }
    }
  }
}

class _OfferCard extends StatelessWidget {
  const _OfferCard({
    required this.offer,
    required this.onSelect,
    required this.onDetail,
    required this.onPay,
    this.highlighted = false,
  });

  final TeamProjectOfferModel offer;
  final VoidCallback onSelect;
  final VoidCallback onDetail;
  final VoidCallback onPay;
  final bool highlighted;

  @override
  Widget build(BuildContext context) {
    final df = DateFormat('dd.MM.yyyy HH:mm');
    final memberCount = offer.tradeBreakdown
        .expand((r) => r.assignedQualifiedMemberIds)
        .toSet()
        .length;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: highlighted ? AppTheme.accentMustard : Colors.white12,
          width: highlighted ? 1.5 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                backgroundColor: Colors.white12,
                backgroundImage: (offer.teamLogoSnapshot ?? '').isNotEmpty
                    ? NetworkImage(offer.teamLogoSnapshot!)
                    : null,
                child: (offer.teamLogoSnapshot ?? '').isEmpty
                    ? const Icon(Icons.groups, color: AppTheme.textCream)
                    : null,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      offer.teamNameSnapshot ?? 'Ekip',
                      style: const TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                      ),
                    ),
                    Text(
                      'Lider: ${offer.teamLeaderSnapshot ?? '-'}',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(
                Icons.verified,
                color: AppTheme.accentMustard,
                size: 20,
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            'Nitelikli üye: ${memberCount > 0 ? memberCount : '-'} · '
            'Tamamlanan: ${offer.teamCompletedProjectCountSnapshot} · '
            'Puan: ${offer.teamRatingSnapshot.toStringAsFixed(1)}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
              fontSize: 13,
            ),
          ),
          Text(
            'Başlangıç: ${offer.proposedStartDate != null ? DateFormat('dd.MM.yyyy').format(offer.proposedStartDate!) : '-'} · '
            'Süre: ${offer.estimatedDurationDays} gün',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
              fontSize: 13,
            ),
          ),
          Text(
            'Garanti: ${offer.guaranteeDays} gün · '
            'Malzeme: ${offer.materialIncluded ? 'Dahil' : 'Hariç'}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            '${offer.customerTotal.toStringAsFixed(0)} TL',
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w800,
              fontSize: 20,
            ),
          ),
          if (offer.createdAt != null)
            Text(
              'Gönderim: ${df.format(offer.createdAt!)}',
              style: const TextStyle(color: Colors.white38, fontSize: 11),
            ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton(
                onPressed: onDetail,
                child: const Text('Teklif Detayını Gör'),
              ),
              if (CustomerTeamOfferQuery.canSelectOffer(offer))
                FilledButton(
                  onPressed: onSelect,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: Colors.black,
                  ),
                  child: const Text('Bu Ekibi Seç'),
                )
              else if (CustomerTeamOfferQuery.isAlreadySelectedOffer(offer))
                FilledButton(
                  onPressed: onPay,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: Colors.black,
                  ),
                  child: const Text('Ödemeye Geç'),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
