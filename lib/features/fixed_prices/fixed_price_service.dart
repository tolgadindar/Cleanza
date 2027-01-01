import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'fixed_price_models.dart';
import 'fixed_price_order.dart';

final fixedPriceServiceProvider = Provider<FixedPriceService>((ref) => FixedPriceService());

class FixedPriceService {
  Future<Map<dynamic, dynamic>> _call(String name, [Map<String, dynamic> data = const {}]) async {
    final result = await FirebaseFunctions.instance.httpsCallable(name).call(data);
    return result.data as Map;
  }

  Future<MyFixedPrices> load() async => MyFixedPrices.fromMap(await _call('getMyFixedPrices'));

  /// Saves the whole list. Returns the jobs whose price looks like a typing
  /// mistake; nothing was saved then, until they come back in [confirmedJobIds].
  Future<List<String>> save({
    required String city,
    required Map<String, int> prices,
    required Map<String, int> fees,
    required String? acceptedTermsVersion,
    List<String> confirmedJobIds = const [],
  }) async {
    final answer = await _call('setMyFixedPrices', {
      'city': city,
      'prices': prices,
      'fees': fees,
      'acceptedTermsVersion': acceptedTermsVersion,
      'confirmedJobIds': confirmedJobIds,
    });
    return [for (final id in answer['confirmJobIds'] as List? ?? const []) '$id'];
  }

  Future<FixedPriceReminder> reminder() async => FixedPriceReminder.fromMap(await _call('fixedPriceReminder'));

  /// [event]: shown, opened or dismissed.
  Future<void> reportReminder(String event) => _call('fixedPriceReminder', {'event': event});

  Future<void> suggestJob(String suggestion) =>
      _call('suggestFixedPriceJob', {'suggestion': suggestion});

  /// Staff only: every approved usta who can set prices, and the searches that found none.
  Future<FixedPriceStaffList> listForStaff() async {
    final answer = await _call('listProviderFixedPrices');
    return (
      ustas: [for (final usta in answer['ustas'] as List) FixedPriceEntry.fromMap(usta as Map)],
      gaps: [
        for (final gap in (answer['gaps'] as List? ?? const []).cast<Map>())
          (
            title: '${gap['title']}',
            city: '${gap['city']}',
            district: '${gap['district']}',
            count: (gap['count'] as num).toInt(),
          ),
      ],
    );
  }

  /// Staff only: takes the usta off the call list for a week.
  Future<void> markContacted(String providerId) => _call('markFixedPriceContact', {'providerId': providerId});

  /// The jobs a customer can compare; null while prices are closed to customers.
  Future<List<FixedPriceServiceGroup>?> comparableJobs() async {
    final answer = await _call('getFixedPriceComparison');
    if (answer['open'] != true) return null;
    return [for (final service in answer['services'] as List) FixedPriceServiceGroup.fromMap(service as Map)];
  }

  /// Every usta with a price who goes to the district, whatever the job.
  Future<DistrictUstas> ustasIn({required String city, required String district}) async {
    final answer = await _call('getFixedPriceComparison', {'city': city, 'district': district});
    return (
      ustas: [for (final usta in answer['ustas'] as List? ?? const []) DistrictUsta.fromMap(usta as Map)],
      otherDistricts: [for (final name in answer['otherDistricts'] as List? ?? const []) '$name'],
    );
  }

  Future<FixedPriceComparison> compare({
    required String jobId,
    required String city,
    required String district,
  }) async {
    final answer = await _call('getFixedPriceComparison', {'jobId': jobId, 'city': city, 'district': district});
    // Closed again while the page was open: nothing to show, not an error.
    if (answer['open'] != true) return const FixedPriceComparison(offers: [], otherDistricts: []);
    return FixedPriceComparison.fromMap(answer);
  }

  Future<PublicProviderPrices> publicPrices(String providerId) async =>
      PublicProviderPrices.fromMap(await _call('getPublicProviderProfile', {'providerId': providerId}));

  /// What the customer pays for the whole basket, service fee counted once.
  Future<FixedPriceQuote> quoteOrder({
    required String providerId,
    required String district,
    required Map<String, int> quantities,
  }) async {
    final answer = await _call('quoteFixedPriceOrder', {
      'providerId': providerId,
      'district': district,
      'items': FixedPriceOrderDraft.itemsOf(quantities),
    });
    final consent = answer['feeConsent'] as Map?;
    return (
      total: answer['total'] as num,
      feeConsent: consent == null ? null : FixedPriceFeeConsent.fromMap(consent),
    );
  }

  /// The usta's orders that still wait for them or for the payment.
  Future<ProviderFixedOrders> myOrders() async =>
      ProviderFixedOrders.fromMap(await _call('listMyFixedPriceOrders'));

  /// [declineReason] null = approve.
  Future<void> respondToOrder(String jobId, {String? declineReason}) => _call('respondFixedPriceOrder', {
        'jobId': jobId,
        'accept': declineReason == null,
        if (declineReason != null) 'reason': declineReason,
      });
}
