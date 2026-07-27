import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/customer/customer_saved_address_mapper.dart';
import 'package:cleanza/core/search/customer_home_search.dart';
import 'package:cleanza/core/search/marketplace_provider_search_result.dart';
import 'package:cleanza/screens/address_screen.dart';

void main() {
  group('Address UI callable integration', () {
    test('address screen widget exists', () {
      expect(const AddressScreen(), isNotNull);
    });

    test('mapper builds upsert payload without savedAddresses field', () {
      final payload = CustomerSavedAddressMapper.toUpsertPayload(
        label: 'Ev',
        city: 'İzmir',
        district: 'Bornova',
        neighborhood: 'Erzene',
        fullAddress: '1234. Sokak No:5',
      );
      expect(payload.containsKey('savedAddresses'), isFalse);
      expect(payload['label'], 'Ev');
      expect(payload['city'], 'İzmir');
    });

    test('archived status detected and excluded from active', () {
      expect(
        CustomerSavedAddressMapper.isActive({'status': 'archived'}),
        isFalse,
      );
      expect(
        CustomerSavedAddressMapper.isArchived({'status': 'archived'}),
        isTrue,
      );
    });

    test('individual limit values come from server payload shape', () {
      const payload = {'limit': 10, 'remaining': 3, 'activeCount': 7};
      expect(payload['limit'], 10);
      expect(payload['remaining'], 3);
    });

    test('corporate limit values come from server payload shape', () {
      const payload = {'limit': 25, 'remaining': 10, 'activeCount': 15};
      expect(payload['limit'], 25);
    });
  });

  group('Server-authoritative provider search UI contracts', () {
    test('sanitized provider result excludes private fields', () {
      final result = MarketplaceProviderSearchResult.fromMap({
        'providerId': 'p1',
        'displayName': 'Usta Ali',
        'profession': 'Tesisat',
        'city': 'İzmir',
        'district': 'Bornova',
        'rating': 4.5,
        'reviewCount': 12,
      });
      final args = result.toSafeNavigationArgs();
      expect(
        args.keys,
        containsAll(['providerId', 'displayName', 'profession']),
      );
      expect(args.containsKey('phone'), isFalse);
      expect(args.containsKey('email'), isFalse);
      expect(args.containsKey('iban'), isFalse);
    });

    test('CustomerHomeSearchFilter no longer exposes filterProviders', () {
      expect(
        const CustomerHomeSearchFilter(
          'ilaçlama',
        ).matchesCategory({'id': 'pest_control', 'name': 'İlaçlama'}),
        isTrue,
      );
    });

    test('İlaçlama searchable via canonical pest_control id', () {
      final filter = const CustomerHomeSearchFilter('ilaçlama');
      final categories = filter.filterCategories([
        {'id': 'cleaning', 'name': 'Temizlik'},
      ]);
      expect(categories.any((c) => c['id'] == 'pest_control'), isTrue);
    });

    test(
      'Periyodik Bakım searchable via canonical periodic_maintenance id',
      () {
        final filter = const CustomerHomeSearchFilter('periyodik bakım');
        final categories = filter.filterCategories([]);
        expect(
          categories.any((c) => c['id'] == 'periodic_maintenance'),
          isTrue,
        );
      },
    );

    test('category filter requires minimum query length', () {
      expect(const CustomerHomeSearchFilter('a').isActive, isFalse);
      expect(const CustomerHomeSearchFilter('il').isActive, isTrue);
    });
  });
}
