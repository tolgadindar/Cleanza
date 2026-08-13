import 'service_coverage_service.dart';

/// Canonical parsing for [checkCustomerServiceAvailability] callable payloads.
///
/// Enforces: `reasonCode=available` ⇒ `available=true`.
/// Transport/parsing failures are never mapped to business "no provider".
class ServiceAvailabilityResponse {
  const ServiceAvailabilityResponse._({
    required this.result,
    required this.parseOk,
    this.parseIssue,
  });

  final ServiceAvailabilityResult result;
  final bool parseOk;
  final String? parseIssue;

  static const technicalUnavailableMessage =
      'Hizmet uygunluğu şu anda kontrol edilemedi. Lütfen kısa süre sonra tekrar deneyin.';

  static const marketClosedMessage =
      'Cleanza henüz bu bölgede hizmet vermiyor.';

  static ServiceAvailabilityResponse fromCallableMap(
    Map<String, dynamic> data, {
    required bool requiresDiscoveryHint,
  }) {
    final rawAvailable = data['available'];
    final rawReason = data['reasonCode']?.toString().trim();
    final reasonCode = _parseReasonCode(rawReason);
    final matched = (data['matchedProviderCount'] as num?)?.toInt() ?? 0;
    final matchedDiscovery =
        (data['matchedDiscoveryProviderCount'] as num?)?.toInt() ?? 0;
    final requiresDiscovery =
        data['requiresDiscovery'] == true || requiresDiscoveryHint;
    final message = data['message'] as String?;

    if (rawAvailable == null && rawReason == null) {
      return ServiceAvailabilityResponse._(
        parseOk: false,
        parseIssue: 'missing_available_and_reason',
        result: ServiceAvailabilityResult(
          available: false,
          reasonCode: ServiceAvailabilityReasonCode.callableUnavailable,
          message: technicalUnavailableMessage,
          requiresDiscovery: requiresDiscovery,
        ),
      );
    }

    var available = rawAvailable == true;
    if (reasonCode == ServiceAvailabilityReasonCode.available) {
      available = true;
    } else if (available &&
        reasonCode != ServiceAvailabilityReasonCode.available) {
      available = false;
    } else if (!available &&
        reasonCode == ServiceAvailabilityReasonCode.callableUnavailable) {
      available = false;
    }

    if (rawReason != null &&
        rawReason.isNotEmpty &&
        rawReason != 'available' &&
        reasonCode == ServiceAvailabilityReasonCode.callableUnavailable) {
      // Unknown server reason — treat as technical, not business rejection.
      return ServiceAvailabilityResponse._(
        parseOk: false,
        parseIssue: 'unknown_reason_$rawReason',
        result: ServiceAvailabilityResult(
          available: false,
          reasonCode: ServiceAvailabilityReasonCode.callableUnavailable,
          message: technicalUnavailableMessage,
          requiresDiscovery: requiresDiscovery,
        ),
      );
    }

    return ServiceAvailabilityResponse._(
      parseOk: true,
      result: ServiceAvailabilityResult(
        available: available,
        reasonCode: reasonCode,
        message: _resolveMessage(
          reasonCode: reasonCode,
          message: message,
          requiresDiscovery: requiresDiscovery,
        ),
        matchedProviderCount: matched,
        matchedDiscoveryProviderCount: matchedDiscovery,
        requiresDiscovery: requiresDiscovery,
      ),
    );
  }

  static ServiceAvailabilityResponse callableFailed({
    required bool requiresDiscoveryHint,
    String? debugIssue,
  }) {
    return ServiceAvailabilityResponse._(
      parseOk: false,
      parseIssue: debugIssue ?? 'callable_failed',
      result: ServiceAvailabilityResult(
        available: false,
        reasonCode: ServiceAvailabilityReasonCode.callableUnavailable,
        message: technicalUnavailableMessage,
        requiresDiscovery: requiresDiscoveryHint,
      ),
    );
  }

  static ServiceAvailabilityReasonCode _parseReasonCode(String? raw) {
    switch (raw) {
      case 'no_provider':
        return ServiceAvailabilityReasonCode.noProvider;
      case 'no_discovery_provider':
        return ServiceAvailabilityReasonCode.noDiscoveryProvider;
      case 'missing_location':
        return ServiceAvailabilityReasonCode.missingLocation;
      case 'missing_category':
        return ServiceAvailabilityReasonCode.missingCategory;
      case 'market_closed':
        return ServiceAvailabilityReasonCode.marketClosed;
      case 'callable_unavailable':
        return ServiceAvailabilityReasonCode.callableUnavailable;
      case 'available':
        return ServiceAvailabilityReasonCode.available;
      default:
        return ServiceAvailabilityReasonCode.callableUnavailable;
    }
  }

  static String? _resolveMessage({
    required ServiceAvailabilityReasonCode reasonCode,
    required String? message,
    required bool requiresDiscovery,
  }) {
    final trimmed = message?.trim();
    if (trimmed != null && trimmed.isNotEmpty) return trimmed;
    switch (reasonCode) {
      case ServiceAvailabilityReasonCode.available:
        return null;
      case ServiceAvailabilityReasonCode.noProvider:
        return ServiceAvailabilityResult.unavailableMessage;
      case ServiceAvailabilityReasonCode.noDiscoveryProvider:
        return ServiceAvailabilityResult.discoveryUnavailableMessage;
      case ServiceAvailabilityReasonCode.missingLocation:
        return ServiceAvailabilityResult.missingLocationMessage;
      case ServiceAvailabilityReasonCode.missingCategory:
        return ServiceAvailabilityResult.missingCategoryMessage;
      case ServiceAvailabilityReasonCode.marketClosed:
        return marketClosedMessage;
      case ServiceAvailabilityReasonCode.callableUnavailable:
        return technicalUnavailableMessage;
    }
  }

  bool get isTechnicalFailure =>
      result.reasonCode == ServiceAvailabilityReasonCode.callableUnavailable;

  bool get isBusinessRejection =>
      !result.available && !isTechnicalFailure;
}
