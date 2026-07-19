import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job({
  required String status,
  String? acceptedProviderId,
  String? assignedTeamMemberId,
  List<String>? addressViewerUids,
  PaymentStatus paymentStatus = PaymentStatus.mockPaid,
  bool fullAddressHidden = true,
}) {
  return JobCard(
    id: 'job_team_1',
    customerId: 'customer_1',
    title: 'Phase 07 paket',
    description: 'team isolation',
    category: 'Tadilat',
    location: 'Akıncı, Konak, İzmir',
    createdAt: DateTime(2026, 1, 1),
    firestoreStatus: status,
    paymentStatus: paymentStatus,
    isTestData: true,
    testRunId: 'run_phase07',
    requiresDiscovery: false,
    discoveryRequired: false,
    parentDiscoveryJobId: 'parent_1',
    isProjectChild: true,
    sequenceIndex: 0,
    fullAddress: 'Akıncı Mah. Test Sok. No:1',
    fullAddressHidden: fullAddressHidden,
    acceptedProviderId: acceptedProviderId,
    assignedTeamMemberId: assignedTeamMemberId,
    addressViewerUids: addressViewerUids,
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Akıncı',
  );
}

void main() {
  group('Phase 07 membership ≠ assignment', () {
    test('team member without assignment cannot see full address', () {
      final job = _job(
        status: JobStatusValue.paymentReceived,
        acceptedProviderId: 'leader_1',
        assignedTeamMemberId: null,
        addressViewerUids: const [],
        fullAddressHidden: true,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(
          job,
          viewerUid: 'member_unassigned',
        ),
        isFalse,
      );
      expect(
        AddressVisibilityPolicy.approximateLocationText(job),
        isNot(contains('Test Sok')),
      );
    });

    test('assigned team member can see full address after pay', () {
      final job = _job(
        status: JobStatusValue.paymentReceived,
        acceptedProviderId: 'leader_1',
        assignedTeamMemberId: 'member_1',
        addressViewerUids: const ['member_1'],
        fullAddressHidden: false,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'member_1'),
        isTrue,
      );
      expect(
        AddressVisibilityPolicy.isAssignedTeamMemberOnJob(job, 'member_1'),
        isTrue,
      );
      expect(
        AddressVisibilityPolicy.fullAddressForAcceptedProvider(job),
        contains('Test Sok'),
      );
    });

    test('other teammate cannot use membership alone for address', () {
      final job = _job(
        status: JobStatusValue.paymentReceived,
        acceptedProviderId: 'leader_1',
        assignedTeamMemberId: 'member_1',
        addressViewerUids: const ['member_1'],
        fullAddressHidden: false,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: 'member_2'),
        isFalse,
      );
    });
  });

  group('Phase 07 leader review gate', () {
    test(
      'payment_received child remains field-ready for assigned provider',
      () {
        expect(
          JobStatusMapper.canTransition(
            JobStatusValue.paymentReceived,
            JobStatusValue.providerOnTheWay,
          ),
          isTrue,
        );
      },
    );
  });
}
