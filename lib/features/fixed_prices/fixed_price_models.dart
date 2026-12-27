import '../../core/pricing/cleanza_pricing.dart';
import '../products/product_marketplace_models.dart' show parseTlAmount;

/// A job Cleanza defined. The list and its texts come from the server
/// (functions/src/marketplace/fixed_price_core.ts); there is no copy here.
class FixedPriceJob {
  const FixedPriceJob({
    required this.id,
    required this.title,
    required this.includes,
    required this.excludes,
  });

  factory FixedPriceJob.fromMap(Map<dynamic, dynamic> map) => FixedPriceJob(
        id: '${map['id']}',
        title: '${map['title']}',
        includes: '${map['includes']}',
        excludes: '${map['excludes']}',
      );

  final String id;
  final String title;
  final String includes;
  final String excludes;
}

class FixedPriceServiceGroup {
  const FixedPriceServiceGroup({required this.name, required this.jobs});

  factory FixedPriceServiceGroup.fromMap(Map<dynamic, dynamic> map) => FixedPriceServiceGroup(
        name: '${map['name']}',
        jobs: [for (final job in map['jobs'] as List) FixedPriceJob.fromMap(job as Map)],
      );

  final String name;
  final List<FixedPriceJob> jobs;
}

List<FixedPriceServiceGroup> _groups(dynamic raw) =>
    [for (final group in raw as List) FixedPriceServiceGroup.fromMap(group as Map)];

Map<String, int> _amounts(dynamic raw) =>
    (raw as Map).map((key, value) => MapEntry('$key', (value as num).toInt()));

/// The usta's own list, amounts being what the usta is paid.
class MyFixedPrices {
  const MyFixedPrices({
    required this.eligible,
    required this.city,
    required this.services,
    required this.prices,
    required this.fees,
    required this.termsVersion,
    required this.terms,
    required this.termsAccepted,
  });

  factory MyFixedPrices.fromMap(Map<dynamic, dynamic> map) {
    final terms = map['terms'] as Map;
    return MyFixedPrices(
      eligible: map['eligible'] == true,
      city: '${map['city']}',
      services: _groups(map['services']),
      prices: _amounts(map['prices']),
      fees: _amounts(map['fees']),
      termsVersion: '${terms['version']}',
      terms: [for (final item in terms['items'] as List) '$item'],
      termsAccepted: terms['accepted'] == true,
    );
  }

  final bool eligible;
  final String city;
  final List<FixedPriceServiceGroup> services;
  final Map<String, int> prices;

  /// District -> service fee. 0 = comes for free; missing = does not go there.
  final Map<String, int> fees;
  final String termsVersion;
  final List<String> terms;
  final bool termsAccepted;
}

/// What a customer sees of an usta: customer totals only, no phone or surname.
class PublicProviderProfile {
  const PublicProviderProfile({
    required this.name,
    required this.photoUrl,
    required this.rating,
    required this.reviewCount,
    required this.city,
    required this.services,
    required this.totals,
  });

  factory PublicProviderProfile.fromMap(Map<dynamic, dynamic> map) => PublicProviderProfile(
        name: '${map['name']}',
        photoUrl: map['photoUrl'] as String?,
        rating: (map['rating'] as num?)?.toDouble(),
        reviewCount: (map['reviewCount'] as num).toInt(),
        city: '${map['city']}',
        services: _groups(map['services']),
        totals: (map['totals'] as Map).map(
          (district, jobs) => MapEntry(
            '$district',
            (jobs as Map).map((id, total) => MapEntry('$id', total as num)),
          ),
        ),
      );

  final String name;
  final String? photoUrl;
  final double? rating;
  final int reviewCount;
  final String city;
  final List<FixedPriceServiceGroup> services;

  /// District -> job id -> total for that job alone, service fee included.
  final Map<String, Map<String, num>> totals;
}

/// A typed amount in whole lira; null when it is not one.
int? parseWholeLira(String raw) {
  final value = parseTlAmount(raw.trim());
  return value == null || value % 1 != 0 ? null : value.toInt();
}

/// What the customer pays when the usta is paid [amount]; null for nothing.
double? customerTotalFor(int? amount) =>
    amount == null || amount <= 0 ? null : CleanzaPricing.calculate(amount.toDouble()).customerTotal;
