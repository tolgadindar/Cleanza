import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/provider_favorite_helper.dart';

void main() {
  group('ProviderFavoriteHelper', () {
    test('toggle adds provider id', () {
      final next = ProviderFavoriteHelper.toggle(['a'], 'b');
      expect(next, ['a', 'b']);
      expect(ProviderFavoriteHelper.isFavorite(next, 'b'), isTrue);
    });

    test('toggle removes provider id', () {
      final next = ProviderFavoriteHelper.toggle(['a', 'b'], 'b');
      expect(next, ['a']);
      expect(ProviderFavoriteHelper.isFavorite(next, 'b'), isFalse);
    });
  });
}
