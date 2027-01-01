/// Ordering at an usta's fixed price. Which jobs, questions and districts are
/// open comes from functions/src/marketplace/fixed_price_order_core.ts; there
/// is no copy here.
library;

class OrderAnswerOption {
  const OrderAnswerOption({required this.id, required this.label, this.blocks});

  factory OrderAnswerOption.fromMap(Map<dynamic, dynamic> map) =>
      OrderAnswerOption(id: '${map['id']}', label: '${map['label']}', blocks: map['blocks'] as String?);

  final String id;
  final String label;

  /// Why the job cannot be ordered at the fixed price with this answer.
  final String? blocks;
}

class OrderQuestion {
  const OrderQuestion({required this.id, required this.text, required this.options});

  factory OrderQuestion.fromMap(Map<dynamic, dynamic> map) => OrderQuestion(
        id: '${map['id']}',
        text: '${map['text']}',
        options: [for (final option in map['options'] as List) OrderAnswerOption.fromMap(option as Map)],
      );

  final String id;
  final String text;
  final List<OrderAnswerOption> options;
}

class FixedPriceOrderOptions {
  const FixedPriceOrderOptions({required this.districts, required this.questions, required this.maxQuantity});

  factory FixedPriceOrderOptions.fromMap(Map<dynamic, dynamic> map) => FixedPriceOrderOptions(
        districts: [for (final district in map['districts'] as List) '$district'],
        questions: {
          for (final job in (map['jobs'] as List).cast<Map>())
            '${job['id']}': [for (final q in job['questions'] as List) OrderQuestion.fromMap(q as Map)],
        },
        maxQuantity: (map['maxQuantity'] as num).toInt(),
      );

  final List<String> districts;

  /// Orderable job id -> what the customer answers for it.
  final Map<String, List<OrderQuestion>> questions;
  final int maxQuantity;
}

/// The separate yes to "the service fee may stay with the usta". Text, version
/// and amount come from the server (feeConsentFor); the version and amount go back.
class FixedPriceFeeConsent {
  const FixedPriceFeeConsent({required this.version, required this.fee, required this.text});

  factory FixedPriceFeeConsent.fromMap(Map<dynamic, dynamic> map) =>
      FixedPriceFeeConsent(version: '${map['version']}', fee: map['fee'] as num, text: '${map['text']}');

  final String version;
  final num fee;
  final String text;

  bool sameAs(FixedPriceFeeConsent? other) => other?.version == version && other?.fee == fee;
}

/// What a basket costs in one district; [feeConsent] is null when the usta comes for free.
typedef FixedPriceQuote = ({num total, FixedPriceFeeConsent? feeConsent});

/// A finished basket on its way to the photo, address and login steps.
class FixedPriceOrderDraft {
  const FixedPriceOrderDraft({
    required this.providerId,
    required this.providerName,
    required this.city,
    required this.district,
    required this.categoryName,
    required this.title,
    required this.quantities,
    required this.answers,
    required this.answerLines,
    required this.total,
    this.feeConsent,
  });

  final String providerId;
  final String providerName;
  final String city;
  final String district;

  /// The intake form's category; the server decides the job's own service.
  final String categoryName;
  final String title;
  final Map<String, int> quantities;

  /// Job id -> question id -> option id.
  final Map<String, Map<String, String>> answers;

  /// The same answers in words, for the summary.
  final Map<String, String> answerLines;
  final num total;

  /// Ticked by the customer; null when there was nothing to agree to.
  final FixedPriceFeeConsent? feeConsent;

  static List<Map<String, Object>> itemsOf(Map<String, int> quantities) =>
      [for (final e in quantities.entries) {'jobId': e.key, 'quantity': e.value}];

  /// [total] is what the customer saw: the server refuses another amount.
  Map<String, Object> toPayload() => {
        'providerId': providerId,
        'items': itemsOf(quantities),
        'answers': answers,
        'seenTotal': total,
        if (feeConsent case final consent?) 'feeConsent': {'version': consent.version, 'fee': consent.fee},
      };
}

/// One order on the usta's page; amounts are what the usta is paid.
class ProviderFixedOrder {
  const ProviderFixedOrder({
    required this.jobId,
    required this.waiting,
    required this.title,
    required this.place,
    required this.lines,
    required this.answers,
    required this.serviceFee,
    required this.amount,
    required this.expiresAt,
  });

  factory ProviderFixedOrder.fromMap(Map<dynamic, dynamic> map) => ProviderFixedOrder(
        jobId: '${map['jobId']}',
        waiting: map['status'] == 'waiting',
        title: '${map['title']}',
        place: '${map['place']}',
        lines: [
          for (final item in (map['items'] as List).cast<Map>())
            (
              title: '${item['title']}',
              quantity: (item['quantity'] as num).toInt(),
              amount: (item['unitPrice'] as num) * (item['quantity'] as num),
            ),
        ],
        answers: [for (final line in map['answers'] as List) '$line'],
        serviceFee: map['serviceFee'] as num,
        amount: map['providerAmount'] as num,
        expiresAt: DateTime.fromMillisecondsSinceEpoch((map['expiresAtMs'] as num).toInt()),
      );

  final String jobId;

  /// False: approved, the customer has not paid yet.
  final bool waiting;
  final String title;
  final String place;
  final List<({String title, int quantity, num amount})> lines;
  final List<String> answers;
  final num serviceFee;
  final num amount;
  final DateTime expiresAt;
}

class ProviderFixedOrders {
  const ProviderFixedOrders({required this.orders, required this.declineReasons});

  factory ProviderFixedOrders.fromMap(Map<dynamic, dynamic> map) => ProviderFixedOrders(
        orders: [for (final order in map['orders'] as List) ProviderFixedOrder.fromMap(order as Map)],
        declineReasons: (map['reasons'] as Map).map((id, label) => MapEntry('$id', '$label')),
      );

  /// The server sends this route with the notification (PROVIDER_ORDERS_ROUTE).
  static const route = '/provider_fixed_orders';

  final List<ProviderFixedOrder> orders;
  final Map<String, String> declineReasons;
}
