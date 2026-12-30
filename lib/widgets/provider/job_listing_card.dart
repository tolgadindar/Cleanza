import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/jobs/job_display_formatter.dart';
import '../../core/marketplace/offer_count_label.dart';
import '../../core/jobs/job_media_display_item.dart';
import '../../core/jobs/job_media_resolver.dart';
import '../../core/marketplace/job_kind.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../../services/discovery_flow_service.dart';
import '../../utils/string_utils.dart';
import 'job_media_thumbnail.dart';

/// Provider job list row with fixed layout constraints (web-safe, no ScreenUtil width scaling).
class JobListingCard extends ConsumerWidget {
  const JobListingCard({
    super.key,
    required this.job,
    required this.timeAgo,
    required this.onOpenDetail,
    required this.onOfferTap,
    this.viewerUid,
    this.ownArea,
    this.bidLocked = false,
    this.distanceLabel,
  });

  final JobCard job;
  final String timeAgo;
  final VoidCallback onOpenDetail;
  final VoidCallback onOfferTap;
  final String? viewerUid;

  /// Provider home feed marker (2026-10-03): `true` = the job matches the
  /// usta's own category/area (orange highlight, biddable); `false` = listed
  /// for browsing only (no bid button); `null` = no marker (other lists).
  final bool? ownArea;

  /// Registered-but-unapproved usta (2026-10-03): the job is shown so the feed
  /// is alive, but the bid button is replaced by a locked "Onay bekleniyor".
  final bool bidLocked;

  /// How far the job's district is, while "Yakınımdaki İşler" is on.
  final String? distanceLabel;

  static const Color ownAreaOrange = Color(0xFFFF8A00);

  static const double maxCardWidth = 1100;
  static const double thumbWidth = 128;
  static const double thumbHeight = 96;
  static const double actionColumnWidth = 140;
  static const double compactBreakpoint = 700;

  static Color get _surface => AppTheme.surfaceOlive;
  static const Color _border = Color(0x66FFFFFF);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final viewer = viewerUid;
    final hasPendingOffer = viewer == null
        ? false
        : ref
                  .watch(
                    providerPendingOfferProvider(
                      ProviderJobOfferKey(jobId: job.id, providerId: viewer),
                    ),
                  )
                  .value !=
              null;

    return LayoutBuilder(
      builder: (context, constraints) {
        final maxWidth = constraints.maxWidth.isFinite
            ? constraints.maxWidth.clamp(0, maxCardWidth)
            : maxCardWidth;
        final isCompact = maxWidth < compactBreakpoint;

        return Align(
          alignment: Alignment.topCenter,
          child: ConstrainedBox(
            constraints: BoxConstraints(maxWidth: maxCardWidth),
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                onTap: onOpenDetail,
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: _surface,
                    borderRadius: BorderRadius.circular(12),
                    border: ownArea == true
                        ? Border.all(color: ownAreaOrange, width: 1.8)
                        : Border.all(color: _border.withValues(alpha: 0.55)),
                  ),
                  child: isCompact
                      ? _buildCompactLayout(hasPendingOffer)
                      : _buildDesktopLayout(hasPendingOffer),
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildDesktopLayout(bool hasPendingOffer) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: thumbWidth,
          height: thumbHeight,
          child: _JobListThumbnail(job: job),
        ),
        const SizedBox(width: 16),
        Expanded(child: _buildInfoColumn(showInlineActions: false)),
        const SizedBox(width: 16),
        SizedBox(
          width: actionColumnWidth,
          child: _buildActionColumn(hasPendingOffer: hasPendingOffer),
        ),
      ],
    );
  }

  Widget _buildCompactLayout(bool hasPendingOffer) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          width: double.infinity,
          height: 120,
          child: _JobListThumbnail(job: job, fill: true),
        ),
        const SizedBox(height: 12),
        _buildInfoColumn(showInlineActions: false),
        const SizedBox(height: 12),
        _buildActionColumn(fullWidth: true, hasPendingOffer: hasPendingOffer),
      ],
    );
  }

  Widget _buildInfoColumn({required bool showInlineActions}) {
    final serviceLine = JobDisplayFormatter.formatServiceLine(job);
    final location = JobDisplayFormatter.formatLocationSummary(
      job,
      viewerUid: viewerUid,
    );
    final dateLabel = job.preferredDateType != null
        ? JobDisplayFormatter.formatDatePreference(job.preferredDateType)
        : null;
    final timeLabel = job.preferredTimeRange != null
        ? JobDisplayFormatter.formatTimePreference(job.preferredTimeRange)
        : null;
    final statusLabel = JobDisplayFormatter.formatJobStatus(job);
    final mediaCount = job.resolvedMediaCount;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Text(
                serviceLine,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Text(
              timeAgo,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.38),
                fontSize: 11,
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            if (ownArea == true) _ownAreaChip(),
            if (location.isNotEmpty) _chip(location),
            if (distanceLabel != null) _chip(distanceLabel!),
            if (dateLabel != null) _chip(dateLabel),
            if (timeLabel != null) _chip(timeLabel),
            _chip(statusLabel),
            _chip(OfferCountLabel.format(job.offerCount)),
            if (mediaCount > 0) _chip('$mediaCount foto/video'),
            if (JobKind.isEmergency(job)) _chip('Acil İş', urgent: true),
          ],
        ),
        const SizedBox(height: 8),
        Text(
          cleanDescription(job.description),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            color: Colors.white.withValues(alpha: 0.78),
            fontSize: 12,
            height: 1.35,
          ),
        ),
        if (bidLocked) ...[
          const SizedBox(height: 6),
          Text(
            'Teklif verebilmek için başvurunun onaylanması gerekir.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.55),
              fontSize: 11,
              height: 1.3,
            ),
          ),
        ] else if (ownArea == false) ...[
          const SizedBox(height: 6),
          Text(
            'Kendi uzmanlık/bölge alanının dışında — bu işe teklif veremezsin.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.55),
              fontSize: 11,
              height: 1.3,
            ),
          ),
        ],
        const SizedBox(height: 6),
        Text(
          'Tam adres, teklif kabulünden sonra paylaşılır.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.38),
            fontSize: 10,
            height: 1.3,
          ),
        ),
      ],
    );
  }

  Widget _buildActionColumn({
    bool fullWidth = false,
    required bool hasPendingOffer,
  }) {
    // Discovery-only jobs never take priced offers (see
    // provider_job_detail_screen.dart's isDiscoveryOperatorTask panel) — the
    // discovery operator sends an acceptance request instead, so this button
    // must not read "Teklif Ver"/"Teklifi Güncelle" for them.
    final isDiscoveryJob = DiscoveryFlowService.isDiscoveryJob(job);
    final buttonLabel = isDiscoveryJob
        ? 'Kabul İsteği Gönder'
        : (hasPendingOffer ? 'Teklifi Güncelle' : 'Teklif Ver');
    final buttonHighlighted = !isDiscoveryJob && hasPendingOffer;
    if (bidLocked) {
      return SizedBox(
        width: fullWidth ? double.infinity : actionColumnWidth,
        child: OutlinedButton.icon(
          onPressed: onOpenDetail,
          icon: const Icon(Icons.lock_outline, size: 16),
          style: OutlinedButton.styleFrom(
            foregroundColor: AppTheme.textCream.withValues(alpha: 0.8),
            side: BorderSide(color: AppTheme.textCream.withValues(alpha: 0.35)),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
            minimumSize: const Size(0, 44),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
          ),
          label: const Text(
            'Onay bekleniyor',
            maxLines: 1,
            softWrap: false,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
          ),
        ),
      );
    }
    if (ownArea == false) {
      return SizedBox(
        width: fullWidth ? double.infinity : actionColumnWidth,
        child: OutlinedButton(
          onPressed: onOpenDetail,
          style: OutlinedButton.styleFrom(
            foregroundColor: AppTheme.textCream,
            side: BorderSide(color: AppTheme.textCream.withValues(alpha: 0.35)),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
            minimumSize: const Size(0, 44),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
          ),
          child: const Text(
            'Detayı Gör',
            maxLines: 1,
            softWrap: false,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
          ),
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox(
          width: fullWidth ? double.infinity : actionColumnWidth,
          child: ElevatedButton(
            onPressed: onOfferTap,
            style: ElevatedButton.styleFrom(
              backgroundColor: buttonHighlighted
                  ? AppTheme.surfaceOlive
                  : AppTheme.accentMustard,
              foregroundColor: buttonHighlighted
                  ? AppTheme.accentMustard
                  : AppTheme.primaryOlive,
              elevation: 0,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
              minimumSize: const Size(0, 44),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
                side: buttonHighlighted
                    ? BorderSide(color: AppTheme.accentMustard)
                    : BorderSide.none,
              ),
            ),
            child: Text(
              buttonLabel,
              maxLines: 1,
              softWrap: false,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
            ),
          ),
        ),
        const SizedBox(height: 6),
        TextButton(
          onPressed: onOpenDetail,
          style: TextButton.styleFrom(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            minimumSize: const Size(0, 32),
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          ),
          child: Text(
            'Detayı Gör',
            maxLines: 1,
            softWrap: false,
            style: TextStyle(color: AppTheme.accentMustard, fontSize: 12),
          ),
        ),
      ],
    );
  }

  Widget _ownAreaChip() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: ownAreaOrange,
        borderRadius: BorderRadius.circular(999),
      ),
      child: const Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.star_rounded, size: 13, color: Colors.black),
          SizedBox(width: 4),
          Text(
            'Senin alanında',
            style: TextStyle(
              color: Colors.black,
              fontSize: 11,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }

  Widget _chip(String label, {bool urgent = false}) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: urgent
            ? Colors.orange.withValues(alpha: 0.16)
            : AppTheme.primaryOlive.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: urgent
              ? Colors.orange.withValues(alpha: 0.35)
              : _border.withValues(alpha: 0.45),
        ),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: urgent
              ? Colors.orange.shade200
              : AppTheme.textCream.withValues(alpha: 0.7),
          fontSize: 11,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _JobListThumbnail extends StatelessWidget {
  const _JobListThumbnail({required this.job, this.fill = false});

  final JobCard job;
  final bool fill;

  static const double _width = JobListingCard.thumbWidth;
  static const double _height = JobListingCard.thumbHeight;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<JobMediaDisplayItem>>(
      future: JobMediaResolver.resolve(job),
      builder: (context, snapshot) {
        final items = snapshot.data ?? const <JobMediaDisplayItem>[];
        final firstImage = items.where((item) => item.isImage).firstOrNull;
        final firstVisual = firstImage ?? items.firstOrNull;
        final extraCount = items.length > 1 ? items.length - 1 : 0;

        final width = fill ? double.infinity : _width;
        final height = fill ? double.infinity : _height;

        if (snapshot.connectionState == ConnectionState.waiting &&
            items.isEmpty) {
          return _placeholderBox(
            width: width,
            height: height,
            child: SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppTheme.accentMustard,
              ),
            ),
          );
        }

        if (firstVisual == null) {
          return _placeholderBox(
            width: width,
            height: height,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(
                  Icons.photo_outlined,
                  color: AppTheme.textCream.withValues(alpha: 0.38),
                  size: 24,
                ),
                SizedBox(height: 4),
                Text(
                  'Fotoğraf yok',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.38),
                    fontSize: 10,
                  ),
                ),
              ],
            ),
          );
        }

        return SizedBox(
          width: width,
          height: height,
          child: LayoutBuilder(
            builder: (context, constraints) {
              final tileWidth = constraints.maxWidth;
              final tileHeight = constraints.maxHeight;
              return Stack(
                fit: StackFit.expand,
                children: [
                  JobMediaThumbnail(
                    item: firstVisual,
                    width: tileWidth,
                    height: tileHeight,
                    compact: true,
                    jobId: job.id,
                  ),
                  if (extraCount > 0)
                    Positioned(
                      right: 6,
                      bottom: 6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 7,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.72),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          '+$extraCount',
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        );
      },
    );
  }

  Widget _placeholderBox({
    required double width,
    required double height,
    required Widget child,
  }) {
    return SizedBox(
      width: width,
      height: height,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: AppTheme.primaryOlive.withValues(alpha: 0.65),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: const Color(0x66FFFFFF).withValues(alpha: 0.5),
          ),
        ),
        child: child,
      ),
    );
  }
}

extension _FirstOrNull<E> on Iterable<E> {
  E? get firstOrNull {
    final iterator = this.iterator;
    if (!iterator.moveNext()) return null;
    return iterator.current;
  }
}
