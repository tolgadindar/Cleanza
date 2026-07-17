import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';

import '../core/corporate/organization_permissions.dart';
import '../models/organization_location_models.dart';
import '../models/organization_model.dart';

class CreateOrganizationInput {
  const CreateOrganizationInput({
    required this.organizationType,
    required this.displayName,
    this.legalName,
    this.taxNumber,
    this.taxOffice,
    this.invoiceEmail,
    this.invoiceAddress,
    required this.branchName,
    this.branchCity,
    this.branchDistrict,
    this.branchAddressLine,
    this.buildingName,
    this.blockCode,
    required this.serviceLocationName,
    this.serviceLocationFloor,
    this.serviceLocationUnit,
  });

  final String organizationType;
  final String displayName;
  final String? legalName;
  final String? taxNumber;
  final String? taxOffice;
  final String? invoiceEmail;
  final String? invoiceAddress;
  final String branchName;
  final String? branchCity;
  final String? branchDistrict;
  final String? branchAddressLine;
  final String? buildingName;
  final String? blockCode;
  final String serviceLocationName;
  final String? serviceLocationFloor;
  final String? serviceLocationUnit;

  Map<String, dynamic> toCallablePayload() => {
    'organizationType': organizationType,
    'displayName': displayName,
    if (legalName != null) 'legalName': legalName,
    if (taxNumber != null) 'taxNumber': taxNumber,
    if (taxOffice != null) 'taxOffice': taxOffice,
    if (invoiceEmail != null) 'invoiceEmail': invoiceEmail,
    if (invoiceAddress != null) 'invoiceAddress': invoiceAddress,
    'branchName': branchName,
    if (branchCity != null) 'branchCity': branchCity,
    if (branchDistrict != null) 'branchDistrict': branchDistrict,
    if (branchAddressLine != null) 'branchAddressLine': branchAddressLine,
    if (buildingName != null) 'buildingName': buildingName,
    if (blockCode != null) 'blockCode': blockCode,
    'serviceLocationName': serviceLocationName,
    if (serviceLocationFloor != null)
      'serviceLocationFloor': serviceLocationFloor,
    if (serviceLocationUnit != null) 'serviceLocationUnit': serviceLocationUnit,
  };
}

class CreateOrganizationResult {
  const CreateOrganizationResult({
    required this.organizationId,
    required this.branchId,
    required this.serviceLocationId,
    this.buildingId,
  });

  final String organizationId;
  final String branchId;
  final String serviceLocationId;
  final String? buildingId;
}

class OrganizationService {
  OrganizationService({
    FirebaseFirestore? firestore,
    FirebaseFunctions? functions,
  }) : _db = firestore ?? FirebaseFirestore.instance,
       _functions =
           functions ?? FirebaseFunctions.instanceFor(region: 'us-central1');

  final FirebaseFirestore _db;
  final FirebaseFunctions _functions;

  static const organizationsCollection = 'organizations';
  static const membersCollection = 'organizationMembers';
  static const branchesCollection = 'organizationBranches';
  static const buildingsCollection = 'organizationBuildings';
  static const serviceLocationsCollection = 'organizationServiceLocations';

  Future<CreateOrganizationResult> createOrganization(
    CreateOrganizationInput input,
  ) async {
    final callable = _functions.httpsCallable('createOrganization');
    final result = await callable.call(input.toCallablePayload());
    final data = Map<String, dynamic>.from(result.data as Map);
    return CreateOrganizationResult(
      organizationId: data['organizationId']?.toString() ?? '',
      branchId: data['branchId']?.toString() ?? '',
      serviceLocationId: data['serviceLocationId']?.toString() ?? '',
      buildingId: data['buildingId']?.toString(),
    );
  }

  Future<List<OrganizationMemberModel>> listMemberships(String uid) async {
    final id = uid.trim();
    if (id.isEmpty) return const [];
    try {
      final snap = await _db
          .collection(membersCollection)
          .where('userId', isEqualTo: id)
          .where('status', isEqualTo: 'active')
          .limit(50)
          .get();
      return snap.docs
          .map((d) => OrganizationMemberModel.fromMap(d.data(), id: d.id))
          .where((m) => m.organizationId.isNotEmpty)
          .toList();
    } catch (_) {
      return const [];
    }
  }

  Future<OrganizationModel?> getOrganization(String organizationId) async {
    final id = organizationId.trim();
    if (id.isEmpty) return null;
    try {
      final snap = await _db.collection(organizationsCollection).doc(id).get();
      if (!snap.exists || snap.data() == null) return null;
      return OrganizationModel.fromMap(snap.data()!, id: snap.id);
    } catch (_) {
      return null;
    }
  }

  Future<List<OrganizationServiceLocationModel>> listServiceLocations(
    String organizationId,
  ) async {
    final id = organizationId.trim();
    if (id.isEmpty) return const [];
    try {
      final snap = await _db
          .collection(serviceLocationsCollection)
          .where('organizationId', isEqualTo: id)
          .where('status', isEqualTo: 'active')
          .limit(100)
          .get();
      return snap.docs
          .map(
            (d) => OrganizationServiceLocationModel.fromMap(d.data(), id: d.id),
          )
          .toList();
    } catch (_) {
      return const [];
    }
  }

  /// Deny cross-organization access when membership does not match.
  static bool canAccessOrganization({
    required List<OrganizationMemberModel> memberships,
    required String organizationId,
  }) {
    final orgId = organizationId.trim();
    if (orgId.isEmpty) return false;
    return memberships.any((m) => m.isActive && m.organizationId == orgId);
  }

  static OrganizationMemberModel? membershipFor({
    required List<OrganizationMemberModel> memberships,
    required String organizationId,
  }) {
    final orgId = organizationId.trim();
    for (final m in memberships) {
      if (m.isActive && m.organizationId == orgId) return m;
    }
    return null;
  }

  static bool canCreateRequest({
    required OrganizationMemberModel membership,
    String? serviceLocationId,
  }) {
    return membership.permissions.canCreateRequestAt(serviceLocationId);
  }

  static bool canApproveOrBudget({
    required OrganizationMemberModel membership,
    required double amount,
    OrganizationBudgetLimit? budget,
    List<OrganizationApprovalRule> rules = const [],
  }) {
    final perms = membership.permissions;
    if (!perms.canApproveOrBudget) return false;
    if (budget != null &&
        budget.exceedsPerRequest(amount) &&
        !perms.canManageBudget) {
      return false;
    }
    for (final rule in rules) {
      if (rule.appliesToAmount(amount) &&
          !rule.roleCanApprove(membership.role)) {
        return false;
      }
    }
    return true;
  }
}
