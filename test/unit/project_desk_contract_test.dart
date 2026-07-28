import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_permission_guard.dart';
import 'package:cleanza/core/crm/project_desk_models.dart';
import 'package:cleanza/core/crm/staff_permission_catalog.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/marketplace/job_visibility_service.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cleanza/models/user_model.dart';

StaffModel _staff(
  Map<String, bool> scopes, {
  String role = 'customer_support_agent',
}) {
  return StaffModel(
    uid: 'agent_1',
    email: 'agent@cleanza.com.tr',
    role: role,
    roleTemplate: role,
    isActive: true,
    permissions: StaffPermissions.fromMap(scopes),
    testRunId: 'run_a',
    environment: 'sandbox',
  );
}

UserModel _approvedProvider() {
  return UserModel(
    uid: 'provider-1',
    email: 'p@test.com',
    userType: 'provider',
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    documentsApprovedFlag: true,
    interviewApproved: true,
    createdAt: DateTime(2024),
  );
}

void main() {
  group('project desk contracts', () {
    test('queues cover all ten CRM workspace states', () {
      expect(ProjectDeskQueues.all, hasLength(10));
      expect(
        ProjectDeskQueues.labelFor(ProjectDeskQueues.yeniInceleme),
        'Yeni İnceleme',
      );
    });

    test('customer status message is canonical', () {
      expect(
        JobStatusMapper.turkishLabel(JobStatusValue.projectReviewRequired),
        customerProjectDeskMessage,
      );
    });

    test('restricted job is invisible to general providers', () {
      final provider = _approvedProvider();
      final job = JobCard(
        id: 'job-1',
        customerId: 'cust-1',
        title: 'Tadilat',
        description: 'Açıklama yeterince uzun proje masası testi',
        category: 'Tadilat',
        location: 'Konak, İzmir',
        createdAt: DateTime(2026, 1, 1),
        firestoreStatus: JobStatusValue.projectReviewRequired,
      );
      final result = JobVisibilityService.checkProviderJob(provider, job);
      expect(result.visible, isFalse);
      expect(result.reasonCode, 'project_desk_review');
    });

    test('advisor cannot decide without final_decide permission', () {
      final advisor = _staff({
        'crm.access': true,
        'project.advisor.view_assigned': true,
        'project.advisor.recommend': true,
      }, role: 'strategic_field_advisor');
      expect(
        CrmPermissionGuard.canSubmitAdvisorRecommendation(advisor),
        isTrue,
      );
      expect(CrmPermissionGuard.canDecideProjectDesk(advisor), isFalse);
      expect(CrmPermissionGuard.canAssignProjectAdvisor(advisor), isFalse);
    });

    test('operations manager can decide and assign advisor', () {
      final manager = _staff({
        'crm.access': true,
        'project.read': true,
        'project.final_decide': true,
        'project.assign_advisor': true,
      }, role: 'operations_manager');
      expect(CrmPermissionGuard.canDecideProjectDesk(manager), isTrue);
      expect(CrmPermissionGuard.canAssignProjectAdvisor(manager), isTrue);
      expect(CrmPermissionGuard.canViewProjectDesk(manager), isTrue);
    });

    test('project desk CRM section requires project permission', () {
      final advisor = _staff({
        'crm.access': true,
        'project.advisor.view_assigned': true,
      }, role: 'strategic_field_advisor');
      expect(CrmPermissionGuard.sectionAllowed(advisor, 'projectDesk'), isTrue);
    });

    test('firestore rules keep project desk audit server-write only', () {
      final rules = File('firestore.rules').readAsStringSync();
      expect(rules, contains('match /project_desk_audit_events/{eventId}'));
      expect(rules, contains("staffHasPermission('project.read')"));
      expect(
        rules,
        contains(
          RegExp(
            r'match /project_desk_audit_events/\{eventId\}[\s\S]*allow create, update, delete: if false;',
          ),
        ),
      );
    });

    test('staged payment architecture scopes exist in permission catalog', () {
      expect(
        StaffPermissionCatalog.scopes,
        contains('project.approve_payment_plan'),
      );
      expect(
        StaffPermissionCatalog.scopes,
        contains('project.advisor.recommend'),
      );
      expect(
        StaffPermissionCatalog.roleTemplates,
        contains('strategic_field_advisor'),
      );
    });
  });
}
