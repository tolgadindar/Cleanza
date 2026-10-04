import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

/// Organization membership for the corporate workspace.
///
/// Returns real Firestore data only — never invents fake organizations.
class CorporateOrganizationSummary {
  const CorporateOrganizationSummary({
    required this.organizationId,
    required this.displayName,
    this.membershipRole,
  });

  final String organizationId;
  final String displayName;
  final String? membershipRole;
}

class CorporateMembershipService {
  CorporateMembershipService({FirebaseFirestore? firestore})
    : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  static const membershipCollection = 'organizationMembers';
  static const organizationsCollection = 'organizations';

  /// Active organization memberships for [uid]. Empty when none exist.
  Future<List<CorporateOrganizationSummary>> listMemberships(String uid) async {
    final id = uid.trim();
    if (id.isEmpty) return const [];

    try {
      final snap = await _db
          .collection(membershipCollection)
          .where('userId', isEqualTo: id)
          .where('status', isEqualTo: 'active')
          .limit(50)
          .get();

      if (snap.docs.isEmpty) return const [];

      final out = <CorporateOrganizationSummary>[];
      for (final doc in snap.docs) {
        final data = doc.data();
        final orgId = (data['organizationId'] ?? data['orgId'] ?? '')
            .toString()
            .trim();
        if (orgId.isEmpty) continue;
        final role = data['role']?.toString();
        String name = (data['organizationName'] ?? data['orgName'] ?? '')
            .toString()
            .trim();
        if (name.isEmpty) {
          final orgSnap = await _db
              .collection(organizationsCollection)
              .doc(orgId)
              .get();
          name =
              (orgSnap.data()?['displayName'] ??
                      orgSnap.data()?['name'] ??
                      orgId)
                  .toString()
                  .trim();
        }
        out.add(
          CorporateOrganizationSummary(
            organizationId: orgId,
            displayName: name.isEmpty ? orgId : name,
            membershipRole: role,
          ),
        );
      }
      return out;
    } on FirebaseException {
      // Collection may not exist yet — treat as no memberships.
      return const [];
    } catch (e) {
      debugPrint('CORPORATE_MEMBERSHIP_LOOKUP_FAILED uid=$uid error=$e');
      return const [];
    }
  }

  Future<bool> hasAnyMembership(String uid) async {
    final list = await listMemberships(uid);
    return list.isNotEmpty;
  }
}
