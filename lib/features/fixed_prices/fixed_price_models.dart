import '../../core/marketplace/usta_tier.dart';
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

/// Where the usta stands and what the next tier takes. All texts come from the server.
class MyUstaTier {
  const MyUstaTier({required this.label, required this.nextLabel, required this.steps, required this.locked});

  factory MyUstaTier.fromMap(Map<dynamic, dynamic> map) {
    final next = map['next'] as Map?;
    return MyUstaTier(
      label: '${map['label']}',
      nextLabel: next == null ? null : '${next['label']}',
      steps: [
        for (final step in (next?['steps'] as List? ?? const []).cast<Map>())
          (text: '${step['text']}', done: step['done'] == true),
      ],
      locked: [
        for (final group in (map['locked'] as List? ?? const []).cast<Map>())
          (label: '${group['label']}', jobs: [for (final job in group['jobs'] as List) '$job']),
      ],
    );
  }

  final String label;

  /// Null at the top tier, or when the server could not work it out just now.
  final String? nextLabel;
  final List<({String text, bool done})> steps;

  /// Jobs of the usta's trades that open with a later tier.
  final List<({String label, List<String> jobs})> locked;
}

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
    this.seen = 0,
    this.orders = 0,
    this.shouldReview = false,
    this.stale = false,
    this.tier,
  });

  factory MyFixedPrices.fromMap(Map<dynamic, dynamic> map) {
    final terms = map['terms'] as Map;
    final activity = map['activity'] as Map? ?? const {};
    return MyFixedPrices(
      eligible: map['eligible'] == true,
      city: '${map['city']}',
      services: _groups(map['services']),
      prices: _amounts(map['prices']),
      fees: _amounts(map['fees']),
      termsVersion: '${terms['version']}',
      terms: [for (final item in terms['items'] as List) '$item'],
      termsAccepted: terms['accepted'] == true,
      seen: (activity['seen'] as num? ?? 0).toInt(),
      orders: (activity['orders'] as num? ?? 0).toInt(),
      shouldReview: activity['review'] == true,
      stale: map['stale'] == true,
      tier: map['tier'] is Map ? MyUstaTier.fromMap(map['tier'] as Map) : null,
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

  /// The usta's own numbers of the last 30 days: times shown to customers, orders.
  final int seen;
  final int orders;

  /// Shown often without an order.
  final bool shouldReview;

  /// Too long unconfirmed: customers do not see the list until the next save.
  final bool stale;

  /// Null from a server that does not know tiers yet.
  final MyUstaTier? tier;
}

/// What a customer sees of an usta's prices: customer totals only.
class PublicProviderPrices {
  const PublicProviderPrices({required this.services, required this.totals, this.name = '', this.city = '', this.order, this.customerOpen = false});

  factory PublicProviderPrices.fromMap(Map<dynamic, dynamic> map) => PublicProviderPrices(
        services: _groups(map['services']),
        totals: (map['totals'] as Map).map(
          (district, jobs) => MapEntry(
            '$district',
            (jobs as Map).map((id, total) => MapEntry('$id', total as num)),
          ),
        ),
        name: '${map['name'] ?? ''}',
        city: '${map['city'] ?? ''}',
        customerOpen: map['customerOpen'] == true,
        order: map['order'] == null ? null : FixedPriceOrderOptions.fromMap(map['order'] as Map),
      );

  final List<FixedPriceServiceGroup> services;

  /// District -> job id -> total for that job alone, service fee included.
  final Map<String, Map<String, num>> totals;
  final String name;

  /// The province of every district in [totals].
  final String city;

  /// Customers see these prices; the usta's own preview says so.
  final bool customerOpen;

  /// Null while this usta's prices can only be looked at.
  final FixedPriceOrderOptions? order;
}

/// What the ustas of one district ask for one job, lowest total first; the
/// ustas who can take an order now come before the rest.
class FixedPriceComparison {
  const FixedPriceComparison({required this.offers, required this.otherDistricts, this.ordering = false});

  factory FixedPriceComparison.fromMap(Map<dynamic, dynamic> map) => FixedPriceComparison(
        offers: [for (final offer in map['offers'] as List) FixedPriceOffer.fromMap(offer as Map)],
        otherDistricts: [for (final district in map['otherDistricts'] as List) '$district'],
        ordering: map['ordering'] == true,
      );

  final List<FixedPriceOffer> offers;

  /// The job can be ordered at these prices here.
  final bool ordering;

  /// Districts of the same province with a price, nearest first, when the chosen one has none.
  final List<String> otherDistricts;
}

/// An usta with at least one price who goes to the chosen district.
class DistrictUsta {
  const DistrictUsta({
    required this.providerId,
    required this.name,
    required this.photoUrl,
    required this.services,
    required this.jobs,
    this.tier = UstaTier.usta,
  });

  factory DistrictUsta.fromMap(Map<dynamic, dynamic> map) => DistrictUsta(
        providerId: '${map['providerId']}',
        name: '${map['name']}',
        photoUrl: map['photoUrl'] as String?,
        services: [for (final service in map['services'] as List) '$service'],
        jobs: [for (final job in (map['jobs'] as List).cast<Map>()) (title: '${job['title']}', total: job['total'] as num)],
        tier: UstaTier.fromId(map['tier']),
      );

  final String providerId;
  final String name;
  final String? photoUrl;
  final List<String> services;

  /// What the customer pays for each job alone, everything included.
  final List<({String title, num total})> jobs;
  final UstaTier tier;
}

/// [otherDistricts]: nearest first, only when [ustas] is empty.
typedef DistrictUstas = ({List<DistrictUsta> ustas, List<String> otherDistricts});

class FixedPriceOffer {
  const FixedPriceOffer({
    required this.providerId,
    required this.name,
    required this.photoUrl,
    required this.total,
    this.canOrder = false,
    this.tier = UstaTier.usta,
  });

  factory FixedPriceOffer.fromMap(Map<dynamic, dynamic> map) => FixedPriceOffer(
        providerId: '${map['providerId']}',
        name: '${map['name']}',
        photoUrl: map['photoUrl'] as String?,
        total: map['total'] as num,
        canOrder: map['canOrder'] == true,
        tier: UstaTier.fromId(map['tier']),
      );

  final String providerId;
  final String name;
  final String? photoUrl;

  /// What the customer pays, everything included.
  final num total;

  /// This usta can take an order right now.
  final bool canOrder;
  final UstaTier tier;
}

enum FixedPriceStatus {
  ready('Fiyat girdi'),
  partial('Eksik'),
  none('Girmedi');

  const FixedPriceStatus(this.label);
  final String label;
}

/// Why the team should talk to an usta today; decided on the server
/// (fixedPriceCallReason), most useful first.
enum FixedPriceCallReason {
  seenNoOrder('seen_no_order'),
  stale('stale'),
  partial('partial'),
  none('none');

  const FixedPriceCallReason(this.id);
  final String id;
}

/// A search for a job nobody has priced in that district.
typedef FixedPriceGap = ({String title, String city, String district, int count});

typedef FixedPriceStaffList = ({List<FixedPriceEntry> ustas, List<FixedPriceGap> gaps});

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
    this.stale = false,
    this.seen = 0,
    this.orders = 0,
    this.callReason,
    this.tier = '',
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
      stale: map['stale'] == true,
      seen: (map['seen'] as num? ?? 0).toInt(),
      orders: (map['orders'] as num? ?? 0).toInt(),
      callReason: FixedPriceCallReason.values.where((r) => r.id == map['callReason']).firstOrNull,
      tier: '${map['tier'] ?? ''}',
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

  /// Unconfirmed for 60 days: customers do not see the list.
  final bool stale;

  /// In the last 30 days.
  final int seen;
  final int orders;

  /// Null: nothing to talk about today.
  final FixedPriceCallReason? callReason;

  /// Tier label as the server names it.
  final String tier;

  String get callText => switch (callReason) {
        FixedPriceCallReason.seenNoOrder => 'Fiyatı 30 günde $seen kez gösterildi, sipariş gelmedi. Fiyatını gözden geçirsin.',
        FixedPriceCallReason.stale => 'Fiyatlarını 60 gündür onaylamadı, müşteri artık göremiyor.',
        FixedPriceCallReason.partial => '$summary. Kalanını yazsın.',
        FixedPriceCallReason.none => 'Hiç fiyat yazmadı. Yazabileceği $jobCount iş var.',
        null => '',
      };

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
enum FixedPriceStep { start, jobs, fees, confirm }

class FixedPriceReminder {
  const FixedPriceReminder({this.step, this.jobCount = 0, this.feeCount = 0, this.againIn});

  factory FixedPriceReminder.fromMap(Map<dynamic, dynamic> map) {
    final againInMs = map['againInMs'] as num?;
    return FixedPriceReminder(
      step: map['show'] == true ? FixedPriceStep.values.where((s) => s.name == map['step']).firstOrNull : null,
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
