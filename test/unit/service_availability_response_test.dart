import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/service_availability_response.dart';
import 'package:cleanza/core/marketplace/service_coverage_service.dart';

void main() {
  group('ServiceAvailabilityResponse', () {
    test('available=true reason=available matched=0', () {
      final parsed = ServiceAvailabilityResponse.fromCallableMap(
        {
          'available': true,
          'reasonCode': 'available',
          'matchedProviderCount': 0,
          'requiresDiscovery': true,
        },
        requiresDiscoveryHint: true,
      );
      expect(parsed.result.available, isTrue);
      expect(parsed.result.reasonCode, ServiceAvailabilityReasonCode.available);
      expect(parsed.result.matchedProviderCount, 0);
      expect(parsed.result.requiresDiscovery, isTrue);
    });

    test('forces available=true when reason=available but boolean false', () {
      final parsed = ServiceAvailabilityResponse.fromCallableMap(
        {
          'available': false,
          'reasonCode': 'available',
          'matchedProviderCount': 0,
        },
        requiresDiscoveryHint: false,
      );
      expect(parsed.result.available, isTrue);
      expect(parsed.result.reasonCode, ServiceAvailabilityReasonCode.available);
    });

    test('available=true matched>0', () {
      final parsed = ServiceAvailabilityResponse.fromCallableMap(
        {
          'available': true,
          'reasonCode': 'available',
          'matchedProviderCount': 3,
        },
        requiresDiscoveryHint: false,
      );
      expect(parsed.result.available, isTrue);
      expect(parsed.result.matchedProviderCount, 3);
    });

    test('market_closed region', () {
      final parsed = ServiceAvailabilityResponse.fromCallableMap(
        {
          'available': false,
          'reasonCode': 'market_closed',
          'message': 'Cleanza henüz bu bölgede hizmet vermiyor.',
        },
        requiresDiscoveryHint: false,
      );
      expect(parsed.result.available, isFalse);
      expect(parsed.result.reasonCode, ServiceAvailabilityReasonCode.marketClosed);
      expect(parsed.result.message, contains('hizmet vermiyor'));
    });

    test('malformed response without fields is technical failure', () {
      final parsed = ServiceAvailabilityResponse.fromCallableMap(
        {},
        requiresDiscoveryHint: false,
      );
      expect(parsed.parseOk, isFalse);
      expect(parsed.isTechnicalFailure, isTrue);
      expect(parsed.result.available, isFalse);
      expect(
        parsed.result.reasonCode,
        ServiceAvailabilityReasonCode.callableUnavailable,
      );
    });

    test('unknown reason is technical failure not business rejection', () {
      final parsed = ServiceAvailabilityResponse.fromCallableMap(
        {
          'available': false,
          'reasonCode': 'mystery_code',
          'matchedProviderCount': 0,
        },
        requiresDiscoveryHint: false,
      );
      expect(parsed.isTechnicalFailure, isTrue);
      expect(parsed.isBusinessRejection, isFalse);
    });

    test('callableFailed helper', () {
      final parsed = ServiceAvailabilityResponse.callableFailed(
        requiresDiscoveryHint: true,
      );
      expect(parsed.isTechnicalFailure, isTrue);
      expect(parsed.result.requiresDiscovery, isTrue);
    });

    test('discovery zero normal providers stays available', () {
      final parsed = ServiceAvailabilityResponse.fromCallableMap(
        {
          'available': true,
          'reasonCode': 'available',
          'matchedProviderCount': 0,
          'matchedDiscoveryProviderCount': 0,
          'requiresDiscovery': true,
        },
        requiresDiscoveryHint: true,
      );
      expect(parsed.result.available, isTrue);
      expect(parsed.result.requiresDiscovery, isTrue);
    });
  });
}
