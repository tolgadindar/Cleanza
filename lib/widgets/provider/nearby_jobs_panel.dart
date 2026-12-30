import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/locality/district_from_location.dart';
import '../../core/marketplace/provider_job_match_helpers.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../../utils/turkish_cities.dart';

/// "Yakınımdaki İşler" on the usta home page: finds where the phone is, hands
/// the district distances to the list, and lets an usta away from home open
/// the province they are in for bids ([UserModel.activeTravelCity]).
///
/// The position stays on the phone. Only the province name is saved, and only
/// after the usta says yes.
class NearbyJobsPanel extends StatefulWidget {
  const NearbyJobsPanel({
    super.key,
    required this.provider,
    required this.searching,
    required this.onLocated,
    required this.saveTravelCity,
    this.locate = DistrictFromLocation.nearby,
  });

  final UserModel provider;

  /// The "Yakınımdaki İşler" filter is on. While it is off only an open travel
  /// province is shown.
  final bool searching;
  final ValueChanged<NearbyDistricts?> onLocated;
  final Future<void> Function(String? city) saveTravelCity;
  final Future<NearbyDistricts> Function() locate;

  /// The usta may already bid at [here] without opening the province.
  static bool worksAt(UserModel provider, FoundDistrict here) {
    final same = ProviderJobMatchHelpers.normalizeTr;
    if (same(provider.activeTravelCity) == same(here.city)) return true;
    if (same(provider.serviceCity ?? provider.city) != same(here.city)) {
      return false;
    }
    final districts = provider.serviceDistricts ?? const <String>[];
    final own = districts.isNotEmpty ? districts : [?provider.district];
    return own.isEmpty || own.any((d) => same(d) == same(here.district));
  }

  /// "Bulunduğun ilçede" or "İlçeye yaklaşık 6 km"; null when not known. Says
  /// nothing about where in the district the job is.
  static String? distanceLabel(JobCard job, NearbyDistricts? nearby) {
    final km = kmTo(job, nearby);
    if (km == null) return null;
    if (km == 0) return 'Bulunduğun ilçede';
    return 'İlçeye yaklaşık ${km < 1 ? 1 : km.round()} km';
  }

  static double? kmTo(JobCard job, NearbyDistricts? nearby) {
    final place = ProviderJobMatchHelpers.getJobLocation(job);
    final city = place.city, district = place.district;
    if (nearby == null || city == null || district == null) return null;
    return nearby.km[(city: city, district: district)];
  }

  /// Near to far by district; jobs in the same or an unknown district keep
  /// their order.
  static List<JobCard> sortByDistance(
    List<JobCard> jobs,
    NearbyDistricts nearby,
  ) {
    final ranked = [
      for (final (index, job) in jobs.indexed)
        (index: index, km: kmTo(job, nearby) ?? double.infinity, job: job),
    ];
    ranked.sort((a, b) {
      final byKm = a.km.compareTo(b.km);
      return byKm != 0 ? byKm : a.index.compareTo(b.index);
    });
    return [for (final entry in ranked) entry.job];
  }

  @override
  State<NearbyJobsPanel> createState() => _NearbyJobsPanelState();
}

class _NearbyJobsPanelState extends State<NearbyJobsPanel> {
  bool _locating = false;
  bool _saving = false;
  bool _choosing = false;
  String? _message;
  NearbyDistricts? _nearby;

  @override
  void initState() {
    super.initState();
    if (widget.searching) _locate();
  }

  @override
  void didUpdateWidget(NearbyJobsPanel old) {
    super.didUpdateWidget(old);
    // Asked again each time the filter is chosen: the usta moves.
    if (widget.searching && !old.searching) _locate();
  }

  Future<void> _locate() async {
    if (_locating) return;
    _locating = true;
    _message = null;
    NearbyDistricts? nearby;
    String? message;
    try {
      nearby = await widget.locate();
    } on DistrictLookupFailure catch (failure) {
      message = failure == DistrictLookupFailure.denied
          ? 'Konum izni verilmedi. İzin verip tekrar deneyebilir ya da '
                'bulunduğun şehri seçebilirsin.'
          : failure == DistrictLookupFailure.unavailable
          ? 'Konumun alınamadı. Tekrar deneyebilir ya da bulunduğun şehri '
                'seçebilirsin.'
          : failure.message;
    } catch (_) {
      message = 'Konumun alınamadı. Tekrar deneyebilirsin.';
    }
    if (!mounted) return;
    setState(() {
      _locating = false;
      _nearby = nearby;
      _message = message;
    });
    widget.onLocated(nearby);
  }

  Future<void> _save(String? city) async {
    setState(() {
      _saving = true;
      _message = null;
    });
    String? message;
    try {
      await widget.saveTravelCity(city);
    } catch (_) {
      message = 'Kaydedilemedi. İnternetini kontrol edip tekrar dene.';
    }
    if (!mounted) return;
    setState(() {
      _saving = false;
      _choosing = _choosing && message != null;
      _message = message;
    });
  }

  @override
  Widget build(BuildContext context) {
    final provider = widget.provider;
    final travelCity = provider.activeTravelCity;
    if (!widget.searching && travelCity == null) return const SizedBox.shrink();

    final text = TextStyle(
      color: AppTheme.textCream,
      fontSize: 14,
      height: 1.35,
    );
    final small = TextStyle(
      color: AppTheme.secondaryGrey,
      fontSize: 12,
      height: 1.35,
    );
    final here = widget.searching ? _nearby?.here : null;
    // Site-visit operators have their own request flow and city rule.
    final mayTravel =
        provider.isApprovedProvider && !provider.isDiscoveryOperatorRole;
    final offerCity =
        mayTravel && here != null && !NearbyJobsPanel.worksAt(provider, here)
        ? here.city
        : null;

    return Container(
      key: const Key('nearby_jobs_panel'),
      width: double.infinity,
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 10),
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
          if (travelCity != null) ...[
            Text(
              'Şehir dışı çalışma açık: $travelCity',
              style: text.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 2),
            Text(
              'Bu ildeki işlere de teklif verebilirsin. '
              '${_date(provider.travelCityUntil!)} tarihinde kendiliğinden kapanır.',
              style: small,
            ),
            _button('Kapat', _saving ? null : () => _save(null)),
          ],
          if (widget.searching) ...[
            if (_locating)
              Row(
                children: [
                  SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: AppTheme.accentMustard,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(child: Text('Konumun bulunuyor...', style: text)),
                ],
              )
            else if (_nearby != null) ...[
              Text(
                here == null
                    ? 'İşler sana yakından uzağa sıralandı.'
                    : 'Konumun: ${here.city}, ${here.district}. '
                          'İşler yakından uzağa sıralandı.',
                style: text,
              ),
              const SizedBox(height: 2),
              Text(
                'Uzaklık ilçeye göredir. Konumun kaydedilmez. '
                'İlçe sınırları: © OpenStreetMap',
                style: small,
              ),
            ],
            if (offerCity != null) ...[
              const SizedBox(height: 10),
              Text(
                'Burası çalışma bölgenin dışında. $offerCity ilindeki işlere '
                'de teklif vermek ister misin?',
                style: text.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 2),
              Text(
                '${UserModel.travelCityDays} gün açık kalır. Yalnız ilin adı '
                'kaydedilir, istediğin an kapatırsın.',
                style: small,
              ),
              _button(
                'Evet, $offerCity işlerini aç',
                _saving ? null : () => _save(offerCity),
              ),
            ],
          ],
          if (_message != null) ...[
            const SizedBox(height: 4),
            Text(_message!, style: text),
          ],
          if (widget.searching && !_locating) ...[
            Wrap(
              spacing: 8,
              children: [
                _button(
                  'Konumu yenile',
                  () => setState(() => unawaited(_locate())),
                ),
                if (mayTravel)
                  _button(
                    'Başka şehirdeyim',
                    () => setState(() => _choosing = !_choosing),
                  ),
              ],
            ),
            if (_choosing && mayTravel) ...[
              Text(
                'Hangi ildesin? O ildeki işlere '
                '${UserModel.travelCityDays} gün teklif verebilirsin.',
                style: small,
              ),
              Wrap(
                spacing: 8,
                children: [
                  for (final city in TurkishCities.providerCities)
                    if (city != travelCity)
                      _button(city, _saving ? null : () => _save(city)),
                ],
              ),
            ],
          ],
        ],
      ),
    );
  }

  Widget _button(String label, VoidCallback? onPressed) => TextButton(
    onPressed: onPressed,
    style: TextButton.styleFrom(
      foregroundColor: AppTheme.accentMustard,
      padding: EdgeInsets.zero,
      minimumSize: const Size(48, 44),
      alignment: Alignment.centerLeft,
    ),
    child: Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
  );

  static String _date(DateTime date) {
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(date.day)}.${two(date.month)}.${date.year}';
  }
}
