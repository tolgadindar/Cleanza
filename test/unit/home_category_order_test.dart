import 'package:cleanza/core/search/category_catalog_search.dart';
import 'package:cleanza/services/firestore_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final defaults = FirestoreService.defaultCategories();

  test('name-sorted Firestore list gets the most-used categories first', () {
    final alphabetical = [...defaults]
      ..sort((a, b) => '${a['name']}'.compareTo('${b['name']}'));
    expect(alphabetical.first['name'], isNot('Temizlik'));

    final ordered = orderHomeCategories(alphabetical, defaults);
    expect(
      ordered.take(6).map((c) => c['name']).toList(),
      ['Temizlik', 'Su Tesisatı', 'Elektrik', 'Boya/Badana', 'Montaj', 'Tadilat'],
    );
    expect(ordered.length, defaults.length);
  });

  test('unknown categories keep their order after the known ones', () {
    final list = [
      {'name': 'Yeni Hizmet B'},
      {'name': 'Elektrik'},
      {'name': 'Yeni Hizmet A'},
    ];
    final ordered = orderHomeCategories(list, defaults);
    expect(ordered.map((c) => c['name']).toList(), [
      'Elektrik',
      'Yeni Hizmet B',
      'Yeni Hizmet A',
    ]);
  });
}
