import 'package:cloud_functions/cloud_functions.dart';

import '../core/marketplace/category_id_registry.dart';

/// Canonical customer price-research service (non-binding requests).
class PriceResearchService {
  PriceResearchService({FirebaseFunctions? functions})
    : _functions =
          functions ?? FirebaseFunctions.instanceFor(region: region);

  static const region = 'us-central1';

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> submit({
    required String categoryId,
    required String categoryName,
    required String serviceType,
    required String description,
    required String city,
    required String district,
    String? neighborhood,
    String? fullAddress,
    String? addressNote,
    String? serviceId,
    String? urgency,
    String? preferredDateType,
    String? preferredTimeRange,
    String? preferredDate,
    Map<String, dynamic>? categoryAnswers,
    List<Map<String, dynamic>>? media,
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions
        .httpsCallable('submitCustomerPriceResearch')
        .call({
          'categoryId': CategoryIdRegistry.canonicalKey(categoryId),
          'categoryName': categoryName,
          'serviceType': serviceType,
          if (serviceId != null) 'serviceId': serviceId,
          'description': description,
          'city': city,
          'district': district,
          if (neighborhood != null && neighborhood.trim().isNotEmpty)
            'neighborhood': neighborhood,
          if (fullAddress != null && fullAddress.trim().isNotEmpty)
            'fullAddress': fullAddress,
          if (addressNote != null && addressNote.trim().isNotEmpty)
            'addressNote': addressNote,
          'urgency': urgency ?? 'price_research_only',
          if (preferredDateType != null) 'preferredDateType': preferredDateType,
          if (preferredTimeRange != null)
            'preferredTimeRange': preferredTimeRange,
          if (preferredDate != null) 'preferredDate': preferredDate,
          if (categoryAnswers != null) 'categoryAnswers': categoryAnswers,
          if (media != null && media.isNotEmpty) 'media': media,
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<List<Map<String, dynamic>>> list({int limit = 20}) async {
    final result = await _functions
        .httpsCallable('listCustomerPriceResearch')
        .call({'limit': limit});
    final data = Map<String, dynamic>.from(result.data as Map);
    final items = data['items'];
    if (items is! List) return [];
    return items.map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  Future<Map<String, dynamic>> get(String requestId) async {
    final result = await _functions
        .httpsCallable('getCustomerPriceResearch')
        .call({'requestId': requestId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<void> cancel(String requestId) async {
    await _functions.httpsCallable('cancelCustomerPriceResearch').call({
      'requestId': requestId,
    });
  }

  Future<Map<String, dynamic>> convertToJob({
    required String requestId,
    String? selectedIndicationId,
    String? jobId,
    bool publish = false,
  }) async {
    final result = await _functions
        .httpsCallable('convertPriceResearchToJob')
        .call({
          'requestId': requestId,
          if (selectedIndicationId != null)
            'selectedIndicationId': selectedIndicationId,
          if (jobId != null) 'jobId': jobId,
          'publish': publish,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<List<Map<String, dynamic>>> listProviderFeed({
    String? city,
    int limit = 20,
  }) async {
    final result = await _functions
        .httpsCallable('listProviderPriceResearchFeed')
        .call({if (city != null) 'city': city, 'limit': limit});
    final data = Map<String, dynamic>.from(result.data as Map);
    final items = data['items'];
    if (items is! List) return [];
    return items.map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  Future<String> submitProviderIndication({
    required String requestId,
    required int amountMin,
    required int amountMax,
    String? note,
    int validityDays = 7,
    int completionDays = 3,
    String? includedScope,
    String? excludedScope,
  }) async {
    final result = await _functions
        .httpsCallable('submitProviderPriceIndication')
        .call({
          'requestId': requestId,
          'amountMin': amountMin,
          'amountMax': amountMax,
          if (note != null) 'note': note,
          'validityDays': validityDays,
          'completionDays': completionDays,
          if (includedScope != null) 'includedScope': includedScope,
          if (excludedScope != null) 'excludedScope': excludedScope,
        });
    return Map<String, dynamic>.from(
          result.data as Map,
        )['indicationId']?.toString() ??
        '';
  }

  String get functionsRegion => region;
}
