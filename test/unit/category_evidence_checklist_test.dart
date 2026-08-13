import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/marketplace/category_evidence_checklist.dart';

void main() {
  test('Elektrik has a distinct before/after checklist', () {
    expect(CategoryEvidenceChecklist.before('Elektrik'), ['Eski bağlantı', 'Pano']);
    expect(
      CategoryEvidenceChecklist.after('Elektrik'),
      ['Yeni bağlantı', 'Çalışma kontrolü'],
    );
  });

  test('categories without a defined checklist return an empty list', () {
    expect(CategoryEvidenceChecklist.before('Montaj'), isEmpty);
    expect(CategoryEvidenceChecklist.after('Montaj'), isEmpty);
  });
}
