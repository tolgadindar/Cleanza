import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../screens/pro_profile_screen.dart';
import '../../widgets/common/use_my_location_button.dart';
import '../auth/controller/auth_provider.dart';
import '../products/product_install_areas.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import '../products/widgets/product_ui.dart';
import '../provider_profile/provider_review_summary.dart';
import 'fixed_price_models.dart';
import 'fixed_price_service.dart';

/// One finished search, for saving it.
typedef PriceSearch = ({FixedPriceJob job, String city, String district, num min, num max});

/// Price research on the ustas' own fixed prices: pick a job and a district,
/// see what each usta asks in total. Says so when one usta or none has a
/// price; it never fills the gap with a guess.
class PriceComparisonView extends ConsumerStatefulWidget {
  const PriceComparisonView({
    super.key,
    required this.services,
    required this.onSave,
    required this.onCreateRequest,
    required this.onJobNotListed,
    this.initialService,
    this.initialCity,
    this.initialDistrict,
  });

  final List<FixedPriceServiceGroup> services;
  final Future<void> Function(PriceSearch search) onSave;
  final void Function(String serviceName) onCreateRequest;
  final VoidCallback onJobNotListed;
  final String? initialService;
  final String? initialCity;
  final String? initialDistrict;

  @override
  ConsumerState<PriceComparisonView> createState() => _PriceComparisonViewState();
}

class _PriceComparisonViewState extends ConsumerState<PriceComparisonView> {
  Map<String, List<String>> _areas = const {};
  FixedPriceServiceGroup? _service;
  FixedPriceJob? _job;
  String? _city;
  String? _district;
  Future<FixedPriceComparison>? _result;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _service = widget.services.where((s) => s.name == widget.initialService).firstOrNull;
    _loadAreas();
  }

  Future<void> _loadAreas() async {
    final areas = await ProductInstallAreas.load();
    if (!mounted) return;
    final user = ref.read(currentUserModelProvider).valueOrNull;
    var city = widget.initialCity ?? user?.city;
    var district = widget.initialDistrict ?? user?.district;
    if (!areas.containsKey(city)) {
      // A guest's place, picked on the home page (HomeScreen).
      final prefs = await SharedPreferences.getInstance();
      if (!mounted) return;
      city = prefs.getString('guest_customer_city');
      district = prefs.getString('guest_customer_district');
    }
    _choose(() {
      _areas = areas;
      _setPlace(city, district);
    });
  }

  /// A place the official list does not know stays empty: the customer picks it.
  void _setPlace(String? city, String? district) {
    _city = _areas.containsKey(city) ? city : null;
    _district = (_areas[_city] ?? const []).contains(district) ? district : null;
  }

  /// Changes the search and, once it is complete, looks the prices up.
  void _choose(VoidCallback change) => setState(() {
        change();
        final job = _job;
        final city = _city;
        final district = _district;
        _result = job == null || city == null || district == null
            ? null
            : ref.read(fixedPriceServiceProvider).compare(jobId: job.id, city: city, district: district);
      });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        mutedText('İşi ve ilçenizi seçin, oraya giden ustaların fiyatlarını hemen görün.'),
        const SizedBox(height: 16),
        _picker<FixedPriceServiceGroup>(
          'Hizmet',
          _service,
          {for (final s in widget.services) s: s.name},
          (s) => _choose(() {
            _service = s;
            _job = null;
          }),
        ),
        _picker<FixedPriceJob>(
          'Yapılacak iş',
          _job,
          {for (final j in _service?.jobs ?? const <FixedPriceJob>[]) j: j.title},
          (j) => _choose(() => _job = j),
        ),
        _picker<String>(
          'İl',
          _city,
          {for (final c in _areas.keys) c: c},
          (c) => _choose(() {
            _city = c;
            _district = null;
          }),
        ),
        _picker<String>(
          'İlçe',
          _district,
          {for (final d in [...?_areas[_city]]..sort(ProductInstallAreas.compareTurkish)) d: d},
          (d) => _choose(() => _district = d),
        ),
        if (_areas.isNotEmpty && _district == null) ...[
          UseMyLocationButton(onAccepted: (city, district) => _choose(() => _setPlace(city, district))),
          const SizedBox(height: 12),
        ],
        if (_result != null)
          FutureBuilder<FixedPriceComparison>(
            future: _result,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) {
                return const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()));
              }
              final found = snap.data;
              if (found == null) {
                return Column(
                  children: [
                    mutedText(SafeUserError.messageFor(snap.error!, fallback: 'Fiyatlar şu an yüklenemedi.')),
                    TextButton(onPressed: () => _choose(() {}), child: const Text('Tekrar dene')),
                  ],
                );
              }
              return found.offers.isEmpty ? _noPrice(found.otherDistricts) : _prices(found);
            },
          ),
        const SizedBox(height: 8),
        TextButton(onPressed: widget.onJobNotListed, child: const Text('Aradığım iş listede yok')),
      ],
    );
  }

  Widget _picker<T>(String label, T? value, Map<T, String> options, ValueChanged<T?> onChanged) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: DropdownButtonFormField<T>(
          key: ValueKey('$label-$value-${options.length}'),
          initialValue: value,
          isExpanded: true,
          dropdownColor: AppTheme.surfaceOlive,
          style: Theme.of(context).textTheme.bodyLarge!.copyWith(color: AppTheme.textCream),
          decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
          items: [
            for (final e in options.entries)
              DropdownMenuItem(value: e.key, child: Text(e.value, overflow: TextOverflow.ellipsis)),
          ],
          onChanged: options.isEmpty ? null : onChanged,
        ),
      );

  Widget _requestButton() => FilledButton(
        onPressed: () => widget.onCreateRequest(_service!.name),
        child: const Text('Talep oluştur'),
      );

  Widget _noPrice(List<String> otherDistricts) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText('$_district için henüz fiyat yok'),
          const SizedBox(height: 4),
          mutedText(
            otherDistricts.isEmpty
                ? '$_city ilinde bu işe fiyat yazan usta henüz yok. Talep oluşturursanız ustalar size özel teklif verebilir.'
                : 'Bu işe fiyat yazan ustalar şimdilik aşağıdaki ilçelere gidiyor. '
                    'Talep oluşturursanız size özel teklif de isteyebilirsiniz.',
          ),
          if (otherDistricts.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final d in otherDistricts)
                  ActionChip(label: Text(d), onPressed: () => _choose(() => _district = d)),
              ],
            ),
          ],
          const SizedBox(height: 16),
          _requestButton(),
        ],
      );

  Widget _prices(FixedPriceComparison found) {
    final job = _job!;
    final offers = found.offers;
    final totals = [for (final offer in offers) offer.total]..sort();
    final min = totals.first;
    final max = totals.last;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                min == max ? formatTry(min) : '${formatTry(min)} – ${formatTry(max)}',
                style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 26),
              ),
              const SizedBox(height: 4),
              Text(
                offers.length == 1
                    ? '$_district için şimdilik tek ustanın fiyatı var. Bu bir piyasa aralığı değildir.'
                    : '$_district için ${offers.length} ustanın yazdığı fiyatlar.',
                style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              mutedText('Toplam tutardır: servis ücreti, Cleanza hizmet bedeli ve KDV’si içindedir.'),
              mutedText('Dahil: ${job.includes}'),
              mutedText('Hariç: ${job.excludes}'),
            ],
          ),
        ),
        const SizedBox(height: 16),
        titleText('Ustalar'),
        if (offers.any((o) => o.canOrder)) mutedText('Ustayı seçin, bu fiyata sipariş verin.'),
        for (final offer in offers) ...[const SizedBox(height: 8), _offer(offer, ordering: found.ordering)],
        const SizedBox(height: 16),
        _requestButton(),
        TextButton(
          onPressed: _saving ? null : () => _save((job: job, city: _city!, district: _district!, min: min, max: max)),
          child: const Text('Bu aramayı kaydet'),
        ),
      ],
    );
  }

  Future<void> _save(PriceSearch search) async {
    setState(() => _saving = true);
    await widget.onSave(search);
    if (mounted) setState(() => _saving = false);
  }

  Widget _offer(FixedPriceOffer offer, {required bool ordering}) => Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => ProProfileScreen(
                providerId: offer.providerId,
                initialTab: ProProfileTab.prices,
                pricesDistrict: _district,
              ),
            ),
          ),
          child: SectionCard(
            child: Row(
              children: [
                CircleAvatar(
                  radius: 24,
                  backgroundColor: AppTheme.backgroundOlive,
                  foregroundImage: offer.photoUrl == null ? null : NetworkImage(offer.photoUrl!),
                  onForegroundImageError: offer.photoUrl == null ? null : (_, __) {},
                  child: Icon(Icons.person, color: AppTheme.accentMustard),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(offer.name, style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
                      ProviderReviewSummary(providerId: offer.providerId),
                      if (ordering && !offer.canOrder) mutedText('Şu an sipariş alamıyor'),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  formatTry(offer.total),
                  style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 18),
                ),
                Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
              ],
            ),
          ),
        ),
      );
}
