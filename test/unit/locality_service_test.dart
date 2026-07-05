import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/locality/locality_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    LocalityService.resetForTest();
    await LocalityService.ensureLoaded();
  });

  group('LocalityService', () {
    test('İzmir exists with 30 districts', () {
      expect(LocalityService.getCities(), contains('İzmir'));
      expect(LocalityService.getDistricts('İzmir').length, 30);
    });

    test('Konak exists under İzmir', () {
      final districts = LocalityService.getDistricts('İzmir');
      expect(districts, contains('Konak'));
    });

    test('Konak neighborhoods include official entries when present', () {
      final neighborhoods = LocalityService.getNeighborhoods('İzmir', 'Konak');
      expect(neighborhoods, isNotEmpty);
      for (final name in ['Güzelyalı', 'Fatih', 'Göztepe', 'Küçükada', 'Murat']) {
        expect(
          LocalityService.normalizeNeighborhood(
            city: 'İzmir',
            district: 'Konak',
            neighborhood: name,
          ),
          isNotNull,
          reason: '$name should be selectable in Konak',
        );
      }
    });

    test('invalid combinations are rejected', () {
      expect(
        LocalityService.validate(
          city: 'İzmir',
          district: 'Konak',
          neighborhood: 'Olmayan Mahalle',
        ),
        isNotNull,
      );
      expect(
        LocalityService.validate(
          city: 'İzmir',
          district: 'Bornova',
          neighborhood: 'Alsancak',
        ),
        isNotNull,
      );
    });

    test('valid structured selection passes validation', () {
      expect(
        LocalityService.validate(
          city: 'İzmir',
          district: 'Konak',
          neighborhood: 'Alsancak',
        ),
        isNull,
      );
    });
  });
}
