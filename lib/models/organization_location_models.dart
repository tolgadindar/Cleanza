import 'package:cloud_firestore/cloud_firestore.dart';

class OrganizationBranchModel {
  const OrganizationBranchModel({
    required this.branchId,
    required this.organizationId,
    required this.displayName,
    this.city,
    this.district,
    this.addressLine,
    this.status = 'active',
    this.createdAt,
  });

  final String branchId;
  final String organizationId;
  final String displayName;
  final String? city;
  final String? district;
  final String? addressLine;
  final String status;
  final DateTime? createdAt;

  factory OrganizationBranchModel.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    DateTime? readTs(dynamic v) {
      if (v is Timestamp) return v.toDate();
      if (v is DateTime) return v;
      return null;
    }

    return OrganizationBranchModel(
      branchId: id ?? map['branchId']?.toString() ?? '',
      organizationId: map['organizationId']?.toString() ?? '',
      displayName:
          map['displayName']?.toString() ?? map['name']?.toString() ?? '',
      city: map['city']?.toString(),
      district: map['district']?.toString(),
      addressLine: map['addressLine']?.toString(),
      status: map['status']?.toString() ?? 'active',
      createdAt: readTs(map['createdAt']),
    );
  }

  Map<String, dynamic> toMap() => {
    'branchId': branchId,
    'organizationId': organizationId,
    'displayName': displayName,
    'name': displayName,
    if (city != null) 'city': city,
    if (district != null) 'district': district,
    if (addressLine != null) 'addressLine': addressLine,
    'status': status,
    if (createdAt != null) 'createdAt': Timestamp.fromDate(createdAt!),
  };
}

class OrganizationBuildingModel {
  const OrganizationBuildingModel({
    required this.buildingId,
    required this.organizationId,
    required this.branchId,
    required this.displayName,
    this.blockCode,
    this.status = 'active',
  });

  final String buildingId;
  final String organizationId;
  final String branchId;
  final String displayName;
  final String? blockCode;
  final String status;

  factory OrganizationBuildingModel.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    return OrganizationBuildingModel(
      buildingId: id ?? map['buildingId']?.toString() ?? '',
      organizationId: map['organizationId']?.toString() ?? '',
      branchId: map['branchId']?.toString() ?? '',
      displayName:
          map['displayName']?.toString() ?? map['name']?.toString() ?? '',
      blockCode: map['blockCode']?.toString(),
      status: map['status']?.toString() ?? 'active',
    );
  }

  Map<String, dynamic> toMap() => {
    'buildingId': buildingId,
    'organizationId': organizationId,
    'branchId': branchId,
    'displayName': displayName,
    'name': displayName,
    if (blockCode != null) 'blockCode': blockCode,
    'status': status,
  };
}

class OrganizationServiceLocationModel {
  const OrganizationServiceLocationModel({
    required this.serviceLocationId,
    required this.organizationId,
    required this.branchId,
    required this.displayName,
    this.buildingId,
    this.floor,
    this.unitLabel,
    this.city,
    this.district,
    this.neighborhood,
    this.status = 'active',
  });

  final String serviceLocationId;
  final String organizationId;
  final String branchId;
  final String displayName;
  final String? buildingId;
  final String? floor;
  final String? unitLabel;
  final String? city;
  final String? district;
  final String? neighborhood;
  final String status;

  factory OrganizationServiceLocationModel.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    return OrganizationServiceLocationModel(
      serviceLocationId: id ?? map['serviceLocationId']?.toString() ?? '',
      organizationId: map['organizationId']?.toString() ?? '',
      branchId: map['branchId']?.toString() ?? '',
      displayName:
          map['displayName']?.toString() ?? map['name']?.toString() ?? '',
      buildingId: map['buildingId']?.toString(),
      floor: map['floor']?.toString(),
      unitLabel: map['unitLabel']?.toString(),
      city: map['city']?.toString(),
      district: map['district']?.toString(),
      neighborhood: map['neighborhood']?.toString(),
      status: map['status']?.toString() ?? 'active',
    );
  }

  Map<String, dynamic> toMap() => {
    'serviceLocationId': serviceLocationId,
    'organizationId': organizationId,
    'branchId': branchId,
    'displayName': displayName,
    'name': displayName,
    if (buildingId != null) 'buildingId': buildingId,
    if (floor != null) 'floor': floor,
    if (unitLabel != null) 'unitLabel': unitLabel,
    if (city != null) 'city': city,
    if (district != null) 'district': district,
    if (neighborhood != null) 'neighborhood': neighborhood,
    'status': status,
  };
}
