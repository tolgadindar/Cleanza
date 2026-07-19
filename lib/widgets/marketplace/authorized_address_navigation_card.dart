import 'package:flutter/material.dart';

import '../../core/maps/navigation_launcher.dart';
import '../../core/marketplace/address_visibility_policy.dart';
import '../../core/conduct/contextual_conduct_warning_banner.dart';
import '../../core/conduct/contextual_warning_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../utils/feedback_utils.dart';

/// Canonical address card: masked locality before authorization, full address +
/// Google/Yandex navigation after [AddressVisibilityPolicy] allows it.
class AuthorizedAddressNavigationCard extends StatelessWidget {
  const AuthorizedAddressNavigationCard({
    super.key,
    required this.job,
    required this.viewerUid,
    this.customerName,
    this.phone,
    this.showPhone = true,
    this.title = 'Servis Adresi',
    this.showNavigationActions = true,

    /// True only when this viewer has an active package assignment (Law 12).
    this.isAssignedTeamMember = false,
  });

  final JobCard job;
  final String? viewerUid;
  final String? customerName;
  final String? phone;
  final bool showPhone;
  final String title;
  final bool showNavigationActions;
  final bool isAssignedTeamMember;

  bool get _canSeeFull => AddressVisibilityPolicy.canViewFullAddress(
    job,
    viewerUid: viewerUid,
    isAssignedTeamMember: isAssignedTeamMember,
  );

  bool get _canSeeCoords => AddressVisibilityPolicy.canViewExactCoordinates(
    job,
    viewerUid: viewerUid,
    isAssignedTeamMember: isAssignedTeamMember,
  );

  @override
  Widget build(BuildContext context) {
    final city = _field(job.city);
    final district = _field(job.district);
    final neighborhood =
        AddressVisibilityPolicy.safeNeighborhoodLabel(job.neighborhood) ??
        'Belirtilmedi';

    if (!_canSeeFull) {
      return _card(
        children: [
          _title(title),
          const SizedBox(height: 10),
          _row('İl', city),
          _row('İlçe', district),
          _row('Mahalle', neighborhood),
          const SizedBox(height: 6),
          Text(
            AddressVisibilityPolicy.providerLockedAddressText,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 12,
              height: 1.35,
            ),
          ),
        ],
      );
    }

    final fullAddress = AddressVisibilityPolicy.fullAddressForAcceptedProvider(
      job,
    );
    final note = (job.addressNote ?? '').trim();
    final coords = _resolveCoordinates();
    final lat = coords?.$1;
    final lng = coords?.$2;

    return _card(
      children: [
        _title(title),
        const SizedBox(height: 8),
        const ContextualConductWarningBanner(
          placement: ConductWarningPlacement.addressReveal,
          dense: true,
        ),
        const SizedBox(height: 10),
        if ((customerName ?? '').trim().isNotEmpty)
          _row('Ad', customerName!.trim()),
        _row('İl', city),
        _row('İlçe', district),
        _row('Mahalle', neighborhood),
        _row('Açık Adres', fullAddress),
        if (note.isNotEmpty) _row('Adres Notu', note),
        if (showPhone)
          _row(
            'Telefon',
            (phone ?? job.customerPhone)?.trim().isNotEmpty == true
                ? (phone ?? job.customerPhone)!.trim()
                : 'Telefon belirtilmedi',
          ),
        if (showNavigationActions) ...[
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _navButton(
                context,
                label: 'Google Haritalar',
                icon: Icons.map_outlined,
                onPressed: () => _launchGoogle(context, lat, lng, fullAddress),
              ),
              _navButton(
                context,
                label: 'Yandex Navigasyon',
                icon: Icons.navigation_outlined,
                onPressed: () => _launchYandex(context, lat, lng, fullAddress),
              ),
            ],
          ),
          if (lat == null || lng == null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                'Konum koordinatı yok; navigasyon açık adrese göre açılır.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.55),
                  fontSize: 11,
                ),
              ),
            ),
        ],
      ],
    );
  }

  Future<void> _launchGoogle(
    BuildContext context,
    double? lat,
    double? lng,
    String address,
  ) async {
    if (!_canSeeFull) return;
    final result = await NavigationLauncher.openGoogleMaps(
      latitude: _canSeeCoords ? lat : null,
      longitude: _canSeeCoords ? lng : null,
      address: address,
    );
    if (!result.success && context.mounted) {
      showThemedSnackBar(
        context,
        result.userMessage ?? 'Navigasyon açılamadı.',
        type: FeedbackType.error,
      );
    }
  }

  Future<void> _launchYandex(
    BuildContext context,
    double? lat,
    double? lng,
    String address,
  ) async {
    if (!_canSeeFull) return;
    final result = await NavigationLauncher.openYandex(
      latitude: _canSeeCoords ? lat : null,
      longitude: _canSeeCoords ? lng : null,
      address: address,
    );
    if (!result.success && context.mounted) {
      showThemedSnackBar(
        context,
        result.userMessage ?? 'Navigasyon açılamadı.',
        type: FeedbackType.error,
      );
    }
  }

  (double, double)? _resolveCoordinates() {
    if (!_canSeeCoords) return null;
    final coords = job.coordinates;
    if (coords == null) return null;
    final lat = coords['lat'];
    final lng = coords['lng'];
    if (lat == null || lng == null) return null;
    return (lat, lng);
  }

  Widget _card({required List<Widget> children}) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: children,
      ),
    );
  }

  Widget _title(String text) {
    return Text(
      text,
      style: const TextStyle(
        color: AppTheme.textCream,
        fontWeight: FontWeight.w700,
        fontSize: 15,
      ),
    );
  }

  Widget _row(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: RichText(
        text: TextSpan(
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.88),
            fontSize: 13,
          ),
          children: [
            TextSpan(
              text: '$label: ',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            TextSpan(text: value),
          ],
        ),
      ),
    );
  }

  Widget _navButton(
    BuildContext context, {
    required String label,
    required IconData icon,
    required VoidCallback onPressed,
  }) {
    return OutlinedButton.icon(
      onPressed: onPressed,
      icon: Icon(icon, size: 18, color: AppTheme.accentMustard),
      label: Text(
        label,
        style: const TextStyle(
          color: AppTheme.accentMustard,
          fontWeight: FontWeight.w600,
        ),
      ),
      style: OutlinedButton.styleFrom(
        side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.55)),
        foregroundColor: AppTheme.accentMustard,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      ),
    );
  }

  static String _field(String? value) {
    final trimmed = value?.trim();
    if (trimmed == null || trimmed.isEmpty || trimmed == 'Belirtilmedi') {
      return 'Belirtilmedi';
    }
    return trimmed;
  }
}
