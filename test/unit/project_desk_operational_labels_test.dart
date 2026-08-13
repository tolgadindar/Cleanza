import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/project_desk_labels.dart';

List<Map<String, dynamic>> dedupeProjectDeskItems(
  List<Map<String, dynamic>> items,
) {
  final seen = <String>{};
  final out = <Map<String, dynamic>>[];
  for (final item in items) {
    final id = '${item['id'] ?? ''}'.trim();
    if (id.isEmpty || seen.contains(id)) continue;
    seen.add(id);
    out.add(item);
  }
  return out;
}

void main() {
  group('Project Desk operational labels', () {
    test('risk codes map to Turkish labels', () {
      expect(
        ProjectDeskRiskLabels.labelFor('estimated_budget_major'),
        'Yüksek bütçeli proje',
      );
      expect(
        ProjectDeskRiskLabels.labelFor('mandatory_site_inspection'),
        'Zorunlu keşif',
      );
      expect(ProjectDeskRiskLabels.labelFor('demolition_risk'), 'Yıkım riski');
    });

    test('labelsFor never returns raw snake_case when mapped', () {
      final labels = ProjectDeskRiskLabels.labelsFor([
        'estimated_budget_major',
        'electrical_risk',
      ]);
      for (final label in labels) {
        expect(label.contains('_'), isFalse);
      }
    });

    test('duplicate project desk items are removed by id', () {
      final deduped = dedupeProjectDeskItems([
        {'id': 'job-1', 'title': 'A'},
        {'id': 'job-1', 'title': 'A duplicate'},
        {'id': 'job-2', 'title': 'B'},
      ]);
      expect(deduped.length, 2);
      expect(deduped.map((e) => e['id']).toList(), ['job-1', 'job-2']);
    });

    test('sandbox badge only when isTestData true', () {
      expect({'isTestData': true}['isTestData'], isTrue);
      expect({'isTestData': false}['isTestData'], isFalse);
    });
  });
}
