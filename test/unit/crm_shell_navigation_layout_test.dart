import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:cleanza/screens/crm/crm_shell_screen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('CRM shell navigation layout', () {
    test('29 admin destinations use scrollable drawer at desktop height', () {
      expect(
        crmShouldUseNavigationRail(
          width: 1536,
          height: 864,
          destinationCount: 29,
        ),
        isFalse,
      );
    });

    test('small destination set may use rail when height is sufficient', () {
      expect(
        crmShouldUseNavigationRail(
          width: 1280,
          height: 900,
          destinationCount: 8,
        ),
        isTrue,
      );
    });

    test('narrow screens always use drawer', () {
      expect(
        crmShouldUseNavigationRail(
          width: 800,
          height: 1400,
          destinationCount: 8,
        ),
        isFalse,
      );
    });
  });

  group('CRM menu badges', () {
    const data = {
      'assignedCases': 2,
      'emergencyCases': 1,
      'openCases': 7,
      'overdueTasks': 0,
    };

    test('maps pending-work counters to the matching menu entries', () {
      expect(CrmSectionX.badgeCount(CrmSection.emergencyDispatch, data), 1);
      expect(CrmSectionX.badgeCount(CrmSection.supportCases, data), 7);
      expect(CrmSectionX.badgeCount(CrmSection.myQueue, data), 2);
    });

    test('overdue tasks badge Görevler only (Takipler opens "Bugün")', () {
      const late = {'overdueTasks': 22};
      expect(CrmSectionX.badgeCount(CrmSection.tasks, late), 22);
      expect(CrmSectionX.badgeCount(CrmSection.followUps, late), 0);
    });

    test('zero, missing and unmapped entries show no badge', () {
      expect(CrmSectionX.badgeCount(CrmSection.tasks, data), 0);
      expect(CrmSectionX.badgeCount(CrmSection.supportCases, const {}), 0);
      expect(CrmSectionX.badgeCount(CrmSection.customers, data), 0);
    });
  });
}
