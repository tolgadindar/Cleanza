import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/corporate/organization_permissions.dart';
import '../core/corporate/organization_roles.dart';

class OrganizationModel {
  const OrganizationModel({
    required this.organizationId,
    required this.displayName,
    required this.organizationType,
    required this.ownerUserId,
    required this.status,
    this.legalName,
    this.taxNumber,
    this.taxOffice,
    this.invoiceEmail,
    this.invoiceAddress,
    this.memberIds = const [],
    this.primaryBranchId,
    this.primaryServiceLocationId,
    this.budgetLimit,
    this.approvalRules = const [],
    this.isTestData = false,
    this.testRunId,
    this.createdAt,
    this.updatedAt,
  });

  final String organizationId;
  final String displayName;
  final String organizationType;
  final String ownerUserId;
  final String status;
  final String? legalName;
  final String? taxNumber;
  final String? taxOffice;
  final String? invoiceEmail;
  final String? invoiceAddress;
  final List<String> memberIds;
  final String? primaryBranchId;
  final String? primaryServiceLocationId;
  final OrganizationBudgetLimit? budgetLimit;
  final List<OrganizationApprovalRule> approvalRules;
  final bool isTestData;
  final String? testRunId;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  bool get isActive => status == 'active';

  factory OrganizationModel.fromMap(Map<String, dynamic> map, {String? id}) {
    DateTime? readTs(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    List<String> readList(dynamic v) {
      if (v is! List) return const [];
      return v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    }

    final rulesRaw = map['approvalRules'];
    final rules = <OrganizationApprovalRule>[];
    if (rulesRaw is List) {
      for (final item in rulesRaw) {
        if (item is Map) {
          rules.add(
            OrganizationApprovalRule.fromMap(Map<String, dynamic>.from(item)),
          );
        }
      }
    }

    return OrganizationModel(
      organizationId: id ?? map['organizationId']?.toString() ?? '',
      displayName:
          map['displayName']?.toString() ?? map['name']?.toString() ?? '',
      organizationType:
          map['organizationType']?.toString() ?? OrganizationTypes.company,
      ownerUserId:
          map['ownerUserId']?.toString() ?? map['ownerId']?.toString() ?? '',
      status: map['status']?.toString() ?? 'active',
      legalName: map['legalName']?.toString(),
      taxNumber: map['taxNumber']?.toString(),
      taxOffice: map['taxOffice']?.toString(),
      invoiceEmail: map['invoiceEmail']?.toString(),
      invoiceAddress: map['invoiceAddress']?.toString(),
      memberIds: readList(map['memberIds']),
      primaryBranchId: map['primaryBranchId']?.toString(),
      primaryServiceLocationId: map['primaryServiceLocationId']?.toString(),
      budgetLimit: OrganizationBudgetLimit.fromMap(
        map['budgetLimit'] is Map
            ? Map<String, dynamic>.from(map['budgetLimit'] as Map)
            : null,
      ),
      approvalRules: rules,
      isTestData: map['isTestData'] == true,
      testRunId: map['testRunId']?.toString(),
      createdAt: readTs(map['createdAt']),
      updatedAt: readTs(map['updatedAt']),
    );
  }

  Map<String, dynamic> toMap() => {
    'organizationId': organizationId,
    'displayName': displayName,
    'name': displayName,
    'organizationType': organizationType,
    'ownerUserId': ownerUserId,
    'ownerId': ownerUserId,
    'status': status,
    if (legalName != null) 'legalName': legalName,
    if (taxNumber != null) 'taxNumber': taxNumber,
    if (taxOffice != null) 'taxOffice': taxOffice,
    if (invoiceEmail != null) 'invoiceEmail': invoiceEmail,
    if (invoiceAddress != null) 'invoiceAddress': invoiceAddress,
    'memberIds': memberIds,
    if (primaryBranchId != null) 'primaryBranchId': primaryBranchId,
    if (primaryServiceLocationId != null)
      'primaryServiceLocationId': primaryServiceLocationId,
    if (budgetLimit != null) 'budgetLimit': budgetLimit!.toMap(),
    'approvalRules': approvalRules.map((e) => e.toMap()).toList(),
    'isTestData': isTestData,
    if (testRunId != null) 'testRunId': testRunId,
    if (createdAt != null) 'createdAt': Timestamp.fromDate(createdAt!),
    if (updatedAt != null) 'updatedAt': Timestamp.fromDate(updatedAt!),
  };
}

class OrganizationMemberModel {
  const OrganizationMemberModel({
    required this.membershipId,
    required this.organizationId,
    required this.userId,
    required this.role,
    required this.status,
    required this.permissions,
    this.organizationName,
    this.displayName,
    this.createdAt,
    this.updatedAt,
  });

  final String membershipId;
  final String organizationId;
  final String userId;
  final String role;
  final String status;
  final OrganizationPermissions permissions;
  final String? organizationName;
  final String? displayName;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  bool get isActive => status == 'active';

  factory OrganizationMemberModel.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    DateTime? readTs(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    final orgId =
        map['organizationId']?.toString() ?? map['orgId']?.toString() ?? '';
    final role = map['role']?.toString() ?? OrganizationRoles.viewer;
    final permsMap = map['permissions'] is Map
        ? Map<String, dynamic>.from(map['permissions'] as Map)
        : <String, dynamic>{'role': role};

    return OrganizationMemberModel(
      membershipId: id ?? map['membershipId']?.toString() ?? '',
      organizationId: orgId,
      userId: map['userId']?.toString() ?? '',
      role: role,
      status: map['status']?.toString() ?? 'active',
      permissions: OrganizationPermissions.fromMap(permsMap),
      organizationName:
          map['organizationName']?.toString() ?? map['orgName']?.toString(),
      displayName: map['displayName']?.toString(),
      createdAt: readTs(map['createdAt']),
      updatedAt: readTs(map['updatedAt']),
    );
  }

  Map<String, dynamic> toMap() => {
    'membershipId': membershipId,
    'organizationId': organizationId,
    'orgId': organizationId,
    'userId': userId,
    'role': role,
    'status': status,
    'permissions': permissions.toMap(),
    if (organizationName != null) 'organizationName': organizationName,
    if (displayName != null) 'displayName': displayName,
    if (createdAt != null) 'createdAt': Timestamp.fromDate(createdAt!),
    if (updatedAt != null) 'updatedAt': Timestamp.fromDate(updatedAt!),
  };
}
