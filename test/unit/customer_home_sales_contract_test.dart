import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  late String source;

  setUpAll(() {
    source = File('lib/screens/home_screen.dart').readAsStringSync();
  });

  test(
    'customer home leads with a benefit and one canonical conversion CTA',
    () {
      expect(source, contains('Evinizdeki işi güvenle çözdürün'));
      expect(source, contains('Hizmet seç ve teklif al'));
      expect(source, contains('Scrollable.ensureVisible'));
      expect(source, contains('_categoryGridKey'));
    },
  );

  test('customer home explains the sale without fabricated metrics', () {
    expect(source, contains('Talep oluşturmak bu kadar kolay'));
    expect(source, contains('Neden Cleanza üzerinden talep oluşturmalısınız?'));
    expect(source, contains('Usta profillerini ve teklifleri inceleyip'));
    expect(source, isNot(contains('%100')));
  });

  test('marketing and sales domain responsibilities remain explicit', () {
    expect(source, contains('Cleanza hakkında daha fazla bilgi'));
    expect(source, contains('LegalCompanyConfig.website'));
    expect(source, contains('JobIntakeWizardScreen'));
  });

  test('all categories and problem-first subcategories are discoverable', () {
    expect(source, contains('Kategori bilmeniz gerekmez'));
    expect(source, contains('_buildQuickServiceGrid'));
    expect(source, contains('_buildAllSubcategoryDirectory'));
    expect(source, contains('Tüm alt hizmetleri listele'));
    expect(source, isNot(contains('final previewCount =')));
  });

  test('mobile storefront uses readable single-column sales cards', () {
    expect(source, contains('crossAxisCount: compact ? 1 : 4'));
    expect(source, contains('crossAxisCount: isCompactGrid ? 1 : 4'));
    expect(source, contains('childAspectRatio: compact ? 4.0 : 2.35'));
    expect(source, contains('childAspectRatio: isCompactGrid ? 1.42 : 0.98'));
  });
}
