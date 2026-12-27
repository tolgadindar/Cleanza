import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'fixed_price_models.dart';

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

  Future<void> suggestJob(String suggestion) =>
      _call('suggestFixedPriceJob', {'suggestion': suggestion});

  /// Staff only: every approved usta who can set prices.
  Future<List<FixedPriceEntry>> listForStaff() async {
    final answer = await _call('listProviderFixedPrices');
    return [for (final usta in answer['ustas'] as List) FixedPriceEntry.fromMap(usta as Map)];
  }

  Future<PublicProviderProfile> publicProfile(String providerId) async =>
      PublicProviderProfile.fromMap(await _call('getPublicProviderProfile', {'providerId': providerId}));
}
