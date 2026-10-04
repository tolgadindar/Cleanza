import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('CRM menu sorts alphabetically in Turkish order', () {
    final sorted = [...CrmSection.values]..sort(CrmSectionX.compareTitles);
    final titles = sorted.map((s) => s.title).toList();
    expect(titles.first, 'Acil Sevk');
    // Çalışanlar (Ç) comes after Cleanza Ekibi (C) and before D...
    expect(
      titles.indexOf('Cleanza Ekibi'),
      lessThan(titles.indexOf('Çalışanlar')),
    );
    expect(
      titles.indexOf('Çalışanlar'),
      lessThan(titles.indexOf('Fiyatlandırma ve Büyüme')),
    );
    // I (dotless) before İ (dotted): "Işık"-like ordering - İşler after Hukuki.
    expect(titles.indexOf('Hukuki Yayın'), lessThan(titles.indexOf('İşler')));
    // Ö/Ş/Ü fold correctly: Ödemeler after Muhasebe, Süpervizör after Sistem Sağlığı.
    expect(titles.indexOf('Muhasebe'), lessThan(titles.indexOf('Ödemeler')));
    expect(
      titles.indexOf('Sistem Sağlığı'),
      lessThan(titles.indexOf('Süpervizör')),
    );
    // Every section is still present exactly once.
    expect(titles.toSet().length, CrmSection.values.length);
  });
}
