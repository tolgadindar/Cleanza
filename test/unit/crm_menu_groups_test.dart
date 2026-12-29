import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('CRM menu groups', () {
    test('every section sits in exactly one group', () {
      final listed = [
        for (final sections in CrmSectionX.navGroups.values) ...sections,
      ];
      expect(listed.length, listed.toSet().length, reason: 'listed twice');
      expect(listed.toSet(), CrmSection.values.toSet());
      expect(CrmSectionX.navGroups.keys.toSet(), CrmNavGroup.values.toSet());
    });

    test('the full menu opens on Kontrol Paneli and keeps all sections', () {
      final order = CrmSectionX.menuOrder(CrmSection.values);
      expect(order.first, CrmSection.dashboard);
      expect(order.length, CrmSection.values.length);
      expect(order.toSet(), CrmSection.values.toSet());
    });

    test('daily screens come before rarely opened ones', () {
      final order = CrmSectionX.menuOrder(CrmSection.values);
      int at(CrmSection s) => order.indexOf(s);
      expect(at(CrmSection.tasks), lessThan(at(CrmSection.customers)));
      expect(at(CrmSection.customers), lessThan(at(CrmSection.providers)));
      expect(at(CrmSection.providers), lessThan(at(CrmSection.payments)));
      expect(at(CrmSection.supportCases), lessThan(at(CrmSection.testTools)));
      expect(at(CrmSection.products), lessThan(at(CrmSection.legalManagement)));
    });

    test('no badged section hides in a group that starts folded', () {
      // Every badge key set, so any section that can show a badge shows one.
      const everyBadge = {
        'halletsinNewLeads': 1,
        'providerQuickLeadsNew': 1,
        'providerDocumentsPending': 1,
        'providerFinancePending': 1,
        'assignedCases': 1,
        'emergencyCases': 1,
        'openCases': 1,
        'overdueTasks': 1,
      };
      for (final entry in CrmSectionX.navGroups.entries) {
        if (!entry.key.collapsedByDefault) continue;
        for (final section in entry.value) {
          expect(
            CrmSectionX.badgeCount(section, everyBadge),
            0,
            reason: '${section.name} has a badge but starts folded',
          );
        }
      }
    });

    test('a limited role sees only its own groups, in menu order', () {
      final menu = CrmSectionX.groupedMenu([
        CrmSection.sellerProspects,
        CrmSection.testTools,
        CrmSection.dashboard,
      ]);
      expect(menu.map((g) => g.$1), [
        CrmNavGroup.today,
        CrmNavGroup.providerSeller,
        CrmNavGroup.management,
      ]);
      expect(menu.map((g) => g.$2), [
        [CrmSection.dashboard],
        [CrmSection.sellerProspects],
        [CrmSection.testTools],
      ]);
      expect(CrmSectionX.groupedMenu(const []), isEmpty);
    });
  });
}
