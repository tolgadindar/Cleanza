import 'package:cleanza/core/corporate/organization_permissions.dart';
import 'package:cleanza/core/corporate/organization_roles.dart';
import 'package:cleanza/core/orchestration/corporate_current_action.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('OrganizationPermissions role separation', () {
    test('finance cannot approve; approver cannot manage budget', () {
      final finance = OrganizationPermissions.forRole(
        OrganizationRoles.finance,
      );
      final approver = OrganizationPermissions.forRole(
        OrganizationRoles.approver,
      );
      final viewer = OrganizationPermissions.forRole(OrganizationRoles.viewer);

      expect(finance.canManageBudget, isTrue);
      expect(finance.canApproveRequests, isFalse);
      expect(finance.canCreateRequests, isFalse);

      expect(approver.canApproveRequests, isTrue);
      expect(approver.canManageBudget, isFalse);

      expect(viewer.canCreateRequests, isFalse);
      expect(viewer.canApproveRequests, isFalse);
      expect(viewer.canManageBudget, isFalse);
    });
  });

  group('CorporateCurrentAction', () {
    test('approver sees approve CTA while pending', () {
      final result = CorporateCurrentAction.forJob(
        actorKey: 'supertest:corporate_approver',
        role: 'approver',
        job: {
          'jobId': 'job_1',
          'organizationId': 'org_1',
          'status': 'approval_required',
          'approvalStatus': 'pending',
        },
      );
      expect(result.currentPrimaryActionKey, 'corporate_approve');
      expect(result.isExecutable, isTrue);
    });

    test('finance sees payment CTA after offer selected', () {
      final result = CorporateCurrentAction.forJob(
        actorKey: 'supertest:corporate_finance',
        role: 'finance',
        job: {
          'jobId': 'job_1',
          'organizationId': 'org_1',
          'status': 'payment_pending',
          'approvalStatus': 'approved',
          'acceptedOfferId': 'offer_1',
          'corporateStatus': 'payment_required',
        },
      );
      expect(result.currentPrimaryActionKey, 'corporate_payment');
      expect(result.isExecutable, isTrue);
    });

    test('viewer cannot select offer', () {
      final result = CorporateCurrentAction.forJob(
        actorKey: 'supertest:corporate_viewer',
        role: 'viewer',
        job: {
          'jobId': 'job_1',
          'organizationId': 'org_1',
          'status': 'waiting_offers',
          'approvalStatus': 'approved',
          'corporateStatus': 'offerable',
        },
      );
      expect(result.isExecutable, isFalse);
    });
  });
}
