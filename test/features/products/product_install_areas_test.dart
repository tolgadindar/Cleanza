import 'dart:io';

import 'package:cleanza/features/products/product_install_areas.dart';
import 'package:cleanza/features/products/widgets/product_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final file = File(ProductInstallAreas.assetPath);

  test('the province list is the server\'s file: 81 provinces in Turkish order', () {
    final areas = ProductInstallAreas.parse(file.readAsStringSync());
    expect(areas.length, 81);
    final names = areas.keys.toList();
    expect(names.first, 'Adana');
    expect(names.last, 'Zonguldak');
    expect(names.indexOf('Çanakkale'), lessThan(names.indexOf('Denizli')));
    expect(names.indexOf('Iğdır'), lessThan(names.indexOf('Isparta')));
    expect(names.indexOf('Isparta'), lessThan(names.indexOf('İstanbul')));
    expect(names.indexOf('İstanbul'), lessThan(names.indexOf('İzmir')));
    expect(names.indexOf('Şanlıurfa'), greaterThan(names.indexOf('Sivas')));
    expect(areas['Ankara'], contains('Çankaya'));
    expect(areas['İstanbul'], contains('Kadıköy'));
  });

  test('İzmir is unchanged: the same districts the screen listed before', () {
    final areas = ProductInstallAreas.parse(file.readAsStringSync());
    expect(areas['İzmir']!.toSet(), izmirDistricts().toSet());
  });

  test('the file is bundled with the app', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final bundled = await rootBundle.loadString(ProductInstallAreas.assetPath);
    expect(ProductInstallAreas.parse(bundled).length, 81);
    expect((await ProductInstallAreas.load())['İzmir'], hasLength(30));
  });
}
