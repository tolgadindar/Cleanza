import '../../core/pricing/cleanza_pricing.dart';
import 'fixed_price_order.dart';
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

/// What a customer sees of an usta's prices: customer totals only.
class PublicProviderPrices {
  const PublicProviderPrices({required this.services, required this.totals, this.name = '', this.order});

  factory PublicProviderPrices.fromMap(Map<dynamic, dynamic> map) => PublicProviderPrices(
        services: _groups(map['services']),
        totals: (map['totals'] as Map).map(
          (district, jobs) => MapEntry(
            '$district',
            (jobs as Map).map((id, total) => MapEntry('$id', total as num)),
          ),
        ),
        name: '${map['name'] ?? ''}',
        order: map['order'] == null ? null : FixedPriceOrderOptions.fromMap(map['order'] as Map),
      );

  final List<FixedPriceServiceGroup> services;

  /// District -> job id -> total for that job alone, service fee included.
  final Map<String, Map<String, num>> totals;
  final String name;

  /// Null while this usta's prices can only be looked at.
  final FixedPriceOrderOptions? order;
}

/// What the ustas of one district ask for one job, lowest total first.
class FixedPriceComparison {
  const FixedPriceComparison({required this.offers, required this.otherDistricts});

  factory FixedPriceComparison.fromMap(Map<dynamic, dynamic> map) => FixedPriceComparison(
        offers: [for (final offer in map['offers'] as List) FixedPriceOffer.fromMap(offer as Map)],
        otherDistricts: [for (final district in map['otherDistricts'] as List) '$district'],
      );

  final List<FixedPriceOffer> offers;

  /// Districts of the same province with a price, when the chosen one has none.
  final List<String> otherDistricts;
}

class FixedPriceOffer {
  const FixedPriceOffer({required this.providerId, required this.name, required this.photoUrl, required this.total});

  factory FixedPriceOffer.fromMap(Map<dynamic, dynamic> map) => FixedPriceOffer(
        providerId: '${map['providerId']}',
        name: '${map['name']}',
        photoUrl: map['photoUrl'] as String?,
        total: map['total'] as num,
      );

  final String providerId;
  final String name;
  final String? photoUrl;

  /// What the customer pays, everything included.
  final num total;
}

enum FixedPriceStatus {
  ready('Fiyat girdi'),
  partial('Eksik'),
  none('Girmedi');

  const FixedPriceStatus(this.label);
  final String label;
}

/// One approved usta in the CRM price list; amounts are what the usta is paid.
class FixedPriceEntry {
  const FixedPriceEntry({
    required this.providerId,
    required this.name,
    required this.city,
    required this.services,
    required this.status,
    required this.jobCount,
    required this.prices,
    required this.fees,
    required this.confirmedAt,
    this.sawReminder = false,
    this.openedFromReminder = false,
    this.completedAfterReminder = false,
  });

  factory FixedPriceEntry.fromMap(Map<dynamic, dynamic> map) {
    final confirmedAtMs = map['confirmedAtMs'] as num?;
    final reminder = map['reminder'] as Map? ?? const {};
    return FixedPriceEntry(
      providerId: '${map['providerId']}',
      name: '${map['name']}',
      city: '${map['city']}',
      services: [for (final service in map['services'] as List) '$service'],
      status: FixedPriceStatus.values.byName('${map['status']}'),
      jobCount: (map['jobCount'] as num).toInt(),
      prices: {for (final p in map['prices'] as List) '${p['title']}': p['amount'] as num},
      fees: {for (final f in map['fees'] as List) '${f['district']}': f['amount'] as num},
      confirmedAt:
          confirmedAtMs == null ? null : DateTime.fromMillisecondsSinceEpoch(confirmedAtMs.toInt()),
      sawReminder: reminder['seen'] == true,
      openedFromReminder: reminder['opened'] == true,
      completedAfterReminder: reminder['completed'] == true,
    );
  }

  final String providerId;
  final String name;

  /// Empty when the usta's record names no province.
  final String city;
  final List<String> services;
  final FixedPriceStatus status;
  final int jobCount;
  final Map<String, num> prices;
  final Map<String, num> fees;
  final DateTime? confirmedAt;

  /// The home page card "Ustam, fiyatlarını belirle": seen, tapped, and prices
  /// finished after seeing it.
  final bool sawReminder;
  final bool openedFromReminder;
  final bool completedAfterReminder;

  /// What the usta still has to fill in.
  String get summary => switch (status) {
        FixedPriceStatus.ready => '$jobCount işten ${prices.length} fiyat, ${fees.length} ilçe',
        FixedPriceStatus.partial => prices.isEmpty
            ? 'Servis ücreti var, iş fiyatı yok'
            : '${prices.length} iş fiyatı var, ilçe servis ücreti yok',
        FixedPriceStatus.none => 'Yazabileceği $jobCount iş var',
      };
}

/// Which entry the usta's home page card asks for; decided on the server.
enum FixedPriceStep { start, jobs, fees }

class FixedPriceReminder {
  const FixedPriceReminder({this.step, this.jobCount = 0, this.feeCount = 0, this.againIn});

  factory FixedPriceReminder.fromMap(Map<dynamic, dynamic> map) {
    final againInMs = map['againInMs'] as num?;
    return FixedPriceReminder(
      step: map['show'] == true ? FixedPriceStep.values.byName('${map['step']}') : null,
      jobCount: (map['jobCount'] as num? ?? 0).toInt(),
      feeCount: (map['feeCount'] as num? ?? 0).toInt(),
      againIn: againInMs == null ? null : Duration(milliseconds: againInMs.ceil()),
    );
  }

  /// Null: no card.
  final FixedPriceStep? step;
  final int jobCount;
  final int feeCount;

  /// Closed by the usta: when to ask the server again.
  final Duration? againIn;
}

/// A typed amount in whole lira; null when it is not one.
int? parseWholeLira(String raw) {
  final value = parseTlAmount(raw.trim());
  return value == null || value % 1 != 0 ? null : value.toInt();
}

/// What the customer pays when the usta is paid [amount]; null for nothing.
double? customerTotalFor(int? amount) =>
    amount == null || amount <= 0 ? null : CleanzaPricing.calculate(amount.toDouble()).customerTotal;
