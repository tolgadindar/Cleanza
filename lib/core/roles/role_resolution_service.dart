import 'package:flutter/foundation.dart';

import '../../models/user_model.dart';
import 'cleanza_roles.dart';

class ResolvedRoleProfile {
  const ResolvedRoleProfile({
    required this.roles,
    required this.primaryRole,
    this.providerRole,
    this.staffRole,
    this.isActive = true,
  });

  final List<String> roles;
  final String primaryRole;
  final String? providerRole;
  final String? staffRole;
  final bool isActive;
}

/// Resolves Cleanza roles from merged user / provider / staff documents.
///
/// Uygulama kuralları: [CLEANZA_CORE_SPEC.md](../../../CLEANZA_CORE_SPEC.md)
/// — Bölüm 1 (Roller), Bölüm 2 (İzinler), Bölüm 8–9 (Admin / call-center-agent).
class RoleResolutionService {
  RoleResolutionService._();

  static final Map<String, ResolvedRoleProfile> _sessionCache = {};

  static const providerMergeKeys = [
    'providerRole',
    'providerStatus',
    'status',
    'serviceIds',
    'serviceNames',
    'categoryIds',
    'categoryNames',
    'serviceCategories',
    'services',
    'categories',
    'serviceAreas',
    'serviceCity',
    'serviceDistricts',
    'serviceNeighborhoods',
    'city',
    'district',
    'neighborhood',
    'districts',
    'documentsApproved',
    'documentsUploaded',
    'interviewApproved',
    'interviewCompleted',
    'isProviderApproved',
    'isActive',
    'canBid',
    'canReceiveJobs',
    'canSubmitOffers',
    'canReceiveScheduledJobs',
    'canDoDiscovery',
    'canProposeDiscovery',
    'canHandleDiscovery',
    'canReceiveEmergencyJobs',
    'isDiscoveryProvider',
    'isEmergencyProvider',
    'providerTier',
    'providerDocuments',
    'activeJobId',
    'isLockedByActiveJob',
    'completedJobCount',
    'ratingAverage',
    'reviewCount',
    'loyaltyScore',
    'commissionTier',
    'rating',
    'totalJobs',
  ];

  static ResolvedRoleProfile resolve(UserModel user) {
    final cacheKey = _cacheKey(user);
    final cached = _sessionCache[cacheKey];
    if (cached != null) {
      return cached;
    }

    if (kDebugMode) {
      debugPrint('ROLE_RESOLUTION_STARTED uid=${user.uid}');
    }
    final roles = <String>{...?user.roles};

    if (user.isCustomer == true || user.userType == 'customer') {
      roles.add(CleanzaRoles.customer);
    }
    if (user.isProvider == true ||
        user.userType == 'provider' ||
        user.isProviderRole) {
      roles.add(_resolveProviderRoleKey(user));
    }

    final primary = user.primaryRole?.trim().isNotEmpty == true
        ? user.primaryRole!.trim()
        : _derivePrimaryRole(user, roles);

    final staffRole = user.staffRole;
    if (staffRole != null && staffRole.isNotEmpty) {
      roles.add(staffRole);
    }

    final result = ResolvedRoleProfile(
      roles: roles.toList(growable: false),
      primaryRole: primary,
      providerRole: user.resolvedProviderRoleKey,
      staffRole: staffRole,
      isActive: user.resolvedIsActive,
    );

    if (kDebugMode) {
      debugPrint(
        'ROLE_RESOLUTION_RESULT uid=${user.uid} primary=${result.primaryRole} '
        'providerRole=${result.providerRole} roles=${result.roles}',
      );
    }
    _sessionCache[cacheKey] = result;
    return result;
  }

  static String _cacheKey(UserModel user) {
    return [
      user.uid,
      user.primaryRole ?? '',
      user.userType,
      user.isCustomer,
      user.isProvider,
      user.isProviderRole,
      user.staffRole ?? '',
      user.resolvedProviderRoleKey ?? '',
      (user.roles ?? const []).join(','),
    ].join('|');
  }

  static void clearSessionCache() => _sessionCache.clear();

  static Map<String, dynamic> mergeProfileMaps({
    required String uid,
    required Map<String, dynamic> userData,
    Map<String, dynamic>? providerData,
    Map<String, dynamic>? staffData,
  }) {
    final merged = Map<String, dynamic>.from(userData);
    merged['uid'] = uid;

    if (providerData != null && providerData.isNotEmpty) {
      for (final key in providerMergeKeys) {
        final value = providerData[key];
        if (value == null) continue;
        if (_isEmptyCollection(value)) continue;
        merged[key] = value;
      }
      if (providerData['status'] != null && merged['providerStatus'] == null) {
        merged['providerStatus'] = providerData['status'];
      }
      merged['isProvider'] ??= true;
      merged['userType'] ??= 'provider';
    }

    if (staffData != null && staffData.isNotEmpty) {
      if (staffData['staffRole'] != null) {
        merged['staffRole'] = staffData['staffRole'];
      }
      if (staffData['permissions'] != null) {
        merged['staffPermissions'] = staffData['permissions'];
      }
      if (staffData['isActive'] != null) {
        merged['staffIsActive'] = staffData['isActive'];
      }
    }

    return merged;
  }

  static String _resolveProviderRoleKey(UserModel user) {
    return user.resolvedProviderRoleKey ?? CleanzaRoles.providerNormal;
  }

  static String _derivePrimaryRole(UserModel user, Set<String> roles) {
    if (user.isProviderRole || roles.contains(CleanzaRoles.providerNormal)) {
      return user.resolvedProviderRoleKey ?? CleanzaRoles.providerNormal;
    }
    if (roles.contains(CleanzaRoles.admin)) return CleanzaRoles.admin;
    if (roles.contains(CleanzaRoles.callCenterAgent)) {
      return CleanzaRoles.callCenterAgent;
    }
    return CleanzaRoles.customer;
  }

  static bool _isEmptyCollection(dynamic value) {
    if (value is List && value.isEmpty) return true;
    if (value is Map && value.isEmpty) return true;
    return false;
  }
}
