import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/controller/auth_provider.dart';
import '../job_create/job_intake_config.dart';
import '../products/widgets/product_ui.dart';
import 'fixed_price_models.dart';
import 'fixed_price_service.dart';
import 'usta_price_card.dart';

/// The jobs ustas price; null while prices are closed to this customer, and
/// when it cannot be known. The home page then stays as it was.
final openPriceListProvider = FutureProvider<List<FixedPriceServiceGroup>?>((ref) async {
  // Test accounts see the list before it opens, so ask again after signing in.
  ref.watch(currentUserModelProvider.select((user) => user.valueOrNull?.uid));
  try {
    return await ref.read(fixedPriceServiceProvider).comparableJobs();
  } catch (_) {
    return null;
  }
});

typedef CustomerPlace = ({String city, String district});

/// Null until both parts are known.
CustomerPlace? customerPlace(String? city, String? district) {
  final c = city?.trim() ?? '';
  final d = district?.trim() ?? '';
  return c.isEmpty || d.isEmpty ? null : (city: c, district: d);
}

final districtUstasProvider = FutureProvider.autoDispose.family<DistrictUstas, CustomerPlace>(
  (ref, place) => ref.watch(fixedPriceServiceProvider).ustasIn(city: place.city, district: place.district),
);

/// The price list's name of a home page category, when an usta of the district
/// has a price in it. Null sends the customer to the request form as before.
Future<String?> pricedServiceFor(WidgetRef ref, {required String categoryName, required CustomerPlace? place}) async {
  final services = ref.read(openPriceListProvider).valueOrNull;
  if (services == null || place == null) return null;
  final wanted = JobIntakeConfig.resolveCategory(categoryName).id;
  final name = services.map((s) => s.name).where((n) => JobIntakeConfig.resolveCategory(n).id == wanted).firstOrNull;
  if (name == null) return null;
  try {
    final found = await ref.read(districtUstasProvider(place).future).timeout(const Duration(seconds: 4));
    return found.ustas.any((usta) => usta.services.contains(name)) ? name : null;
  } catch (_) {
    return null;
  }
}

/// Under the main button: promises prices only where the district has some.
String priceCtaText(WidgetRef ref, CustomerPlace? place) {
  final found = place == null ? null : ref.watch(districtUstasProvider(place)).valueOrNull;
  return found != null && found.ustas.isNotEmpty
      ? 'Teklif beklemeyin; ilçenizdeki ustaların fiyatları hazır.'
      : 'İlçe seçin, oraya gelen ustaların fiyatlarını görün.';
}

/// Home page: the ustas of the customer's district with their prices.
class HomePriceList extends ConsumerWidget {
  const HomePriceList({super.key, required this.place, required this.onSeeAll});
  final CustomerPlace? place;
  final VoidCallback onSeeAll;

  static const _shownUstas = 3;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final place = this.place;
    if (ref.watch(openPriceListProvider).valueOrNull == null) return const SizedBox.shrink();
    final found = place == null ? null : ref.watch(districtUstasProvider(place));
    final ustas = found?.valueOrNull?.ustas ?? const <DistrictUsta>[];
    final String title;
    final String text;
    if (place == null || (found?.hasError ?? false)) {
      title = 'Bölgendeki usta fiyatları';
      text = 'İlçenizi seçin, oraya gelen ustaların fiyatlarını hemen görün.';
    } else if (found!.isLoading) {
      title = '${place.district} usta fiyatları';
      text = 'Fiyatlar yükleniyor.';
    } else if (ustas.isEmpty) {
      title = '${place.district} henüz açılmadı';
      text = 'Bir ilçe, oraya gelen bir usta fiyatını yazınca açılır.';
    } else {
      title = '${place.district} usta fiyatları';
      text = 'Tutarlar o iş için ödeyeceğiniz toplamdır.';
    }
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText(title),
          mutedText(text),
          for (final usta in ustas.take(_shownUstas)) ...[
            const SizedBox(height: 8),
            DistrictUstaCard(usta: usta, district: place!.district),
          ],
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: onSeeAll,
            child: Text(ustas.isEmpty ? 'İlçe seç, fiyatları gör' : 'Bütün fiyatları gör (${ustas.length} usta)'),
          ),
        ],
      ),
    );
  }
}
