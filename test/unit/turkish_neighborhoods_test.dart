import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/locality/locality_service.dart';
import 'package:cleanza/utils/turkish_neighborhoods.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    await LocalityService.ensureLoaded();
  });

  test('TurkishNeighborhoods delegates to locality dataset for İzmir Konak', () {
    final neighborhoods = TurkishNeighborhoods.neighborhoodsFor(
      city: 'İzmir',
      district: 'Konak',
    );
    expect(neighborhoods, isNotEmpty);
    expect(
      TurkishNeighborhoods.isKnownNeighborhood(
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Alsancak',
      ),
      isTrue,
    );
  });
}
