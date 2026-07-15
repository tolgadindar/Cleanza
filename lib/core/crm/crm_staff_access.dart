import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

import '../firebase/firestore_bootstrap.dart';
import '../../models/staff_model.dart';

/// TEMP DEV DEBUG - REMOVE BEFORE PRODUCTION.
/// End-to-end CRM staff access: server diagnostics, migration, and decision.
class CrmStaffAccessService {
  CrmStaffAccessService._();

  static const _serverGet = GetOptions(source: Source.server);

  static FirebaseFirestore get _firestore =>
      FirestoreBootstrap.productionFirestore;

  static Future<CrmStaffAccessResult> resolveAccess(User authUser) async {
    try {
      await authUser.getIdToken(true);
    } catch (e) {
      debugPrint('[CrmStaffAccess] getIdToken failed (continuing): $e');
    }
    final diagnostics = await runDiagnostics(authUser);
    diagnostics.logToConsole();

    final uidRead = diagnostics.uidRead;
    if (uidRead.isValidStaff) {
      final staff = StaffModel.fromMap(authUser.uid, uidRead.data!);
      return CrmStaffAccessResult.granted(
        authUser: authUser,
        staff: staff,
        diagnostics: diagnostics,
        reason: 'staff/{uid} server doc is active with allowed role',
      );
    }

    final emailMatch = diagnostics.bestEmailMatch;
    if (emailMatch != null && emailMatch.isValidStaff) {
      if (emailMatch.docId != authUser.uid) {
        final migratedStaff = await _migrateStaffToAuthUid(
          authUser: authUser,
          sourceDocId: emailMatch.docId,
          sourceData: emailMatch.data!,
        );
        if (migratedStaff != null) {
          return CrmStaffAccessResult.granted(
            authUser: authUser,
            staff: migratedStaff,
            diagnostics: await runDiagnostics(authUser),
            reason:
                'migrated staff data from staff/${emailMatch.docId} to staff/${authUser.uid}',
          );
        }
      }

      final staff = StaffModel.fromMap(authUser.uid, emailMatch.data!);
      if (staff.canAccessCrm) {
        return CrmStaffAccessResult.granted(
          authUser: authUser,
          staff: staff,
          diagnostics: diagnostics,
          reason: emailMatch.docId == authUser.uid
              ? 'staff/{uid} resolved via email query'
              : 'staff email match at staff/${emailMatch.docId} accepted (doc id != uid)',
        );
      }
    }

    return CrmStaffAccessResult.denied(
      authUser: authUser,
      diagnostics: diagnostics,
      reason: _denyReason(diagnostics),
    );
  }

  static String _denyReason(CrmStaffDiagnostics diagnostics) {
    if (diagnostics.uidRead.errorCode == 'permission-denied') {
      return 'Firestore denied read on staff/{uid} — check rules deploy';
    }
    if (diagnostics.emailQuery.errorCode == 'permission-denied') {
      return 'staff/{uid} missing; email query blocked by rules (allow list for own email)';
    }
    if (diagnostics.emailQuery.matches.isNotEmpty) {
      return 'email query found staff doc(s) but none are active admin/agent/owner';
    }
    return 'no valid staff doc at staff/{uid} and no matching email staff doc on server';
  }

  static Future<CrmStaffDiagnostics> runDiagnostics(User authUser) async {
    final uid = authUser.uid;
    final email = authUser.email ?? '';

    final uidRead = await _readUidDoc(uid);
    final instanceUidRead = await _readUidDoc(uid, useDefaultInstance: true);
    final emailQuery = await _queryByEmail(email);
    final collectionProbe = await _probeStaffCollection();

    return CrmStaffDiagnostics(
      authUser: authUser,
      uidRead: uidRead,
      defaultInstanceUidRead: instanceUidRead,
      emailQuery: emailQuery,
      collectionProbe: collectionProbe,
      firebaseProjectId: Firebase.app().options.projectId ?? 'null',
      firestoreProjectId: _firestore.app.options.projectId ?? 'null',
      firestoreDatabaseId: FirestoreBootstrap.defaultDatabaseId,
    );
  }

  static Future<CrmUidStaffReadResult> _readUidDoc(
    String uid, {
    bool useDefaultInstance = false,
  }) async {
    final firestore = useDefaultInstance
        ? FirebaseFirestore.instance
        : _firestore;
    final staffPath = 'staff/$uid';

    try {
      final doc = await firestore.collection('staff').doc(uid).get(_serverGet);
      final data = doc.data();
      return CrmUidStaffReadResult(
        label: useDefaultInstance
            ? 'FirebaseFirestore.instance'
            : 'productionFirestore',
        uid: uid,
        staffPath: staffPath,
        exists: doc.exists,
        data: data,
        isFromCache: doc.metadata.isFromCache,
      );
    } on FirebaseException catch (e) {
      return CrmUidStaffReadResult(
        label: useDefaultInstance
            ? 'FirebaseFirestore.instance'
            : 'productionFirestore',
        uid: uid,
        staffPath: staffPath,
        exists: false,
        isFromCache: null,
        errorCode: e.code,
        errorMessage: e.message,
      );
    }
  }

  static Future<CrmEmailStaffQueryResult> _queryByEmail(String email) async {
    final normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.isEmpty) {
      return const CrmEmailStaffQueryResult(success: true, matches: []);
    }

    try {
      final snapshot = await _firestore
          .collection('staff')
          .where('email', isEqualTo: normalizedEmail)
          .get(_serverGet);

      var matches = snapshot.docs
          .map(
            (doc) => CrmStaffDocMatch(
              docId: doc.id,
              data: doc.data(),
              authUid: FirebaseAuth.instance.currentUser?.uid ?? '',
            ),
          )
          .toList();

      if (matches.isEmpty) {
        final fallbackSnapshot = await _firestore
            .collection('staff')
            .where('email', isEqualTo: email.trim())
            .get(_serverGet);
        matches = fallbackSnapshot.docs
            .map(
              (doc) => CrmStaffDocMatch(
                docId: doc.id,
                data: doc.data(),
                authUid: FirebaseAuth.instance.currentUser?.uid ?? '',
              ),
            )
            .toList();
      }

      return CrmEmailStaffQueryResult(success: true, matches: matches);
    } on FirebaseException catch (e) {
      return CrmEmailStaffQueryResult(
        success: false,
        errorCode: e.code,
        errorMessage: e.message,
        matches: const [],
      );
    }
  }

  static Future<CrmStaffCollectionProbeResult> _probeStaffCollection() async {
    try {
      final snapshot = await _firestore
          .collection('staff')
          .limit(10)
          .get(_serverGet);

      final docs = snapshot.docs
          .map(
            (doc) => CrmStaffDocMatch(
              docId: doc.id,
              data: doc.data(),
              authUid: FirebaseAuth.instance.currentUser?.uid ?? '',
            ),
          )
          .toList();

      return CrmStaffCollectionProbeResult(success: true, docs: docs);
    } on FirebaseException catch (e) {
      return CrmStaffCollectionProbeResult(
        success: false,
        errorCode: e.code,
        errorMessage: e.message,
        docs: const [],
      );
    }
  }

  static Future<StaffModel?> _migrateStaffToAuthUid({
    required User authUser,
    required String sourceDocId,
    required Map<String, dynamic> sourceData,
  }) async {
    final status = sourceData['status']?.toString() ?? 'active';
    final payload = <String, dynamic>{
      'email': (authUser.email ?? sourceData['email']?.toString() ?? '')
          .trim()
          .toLowerCase(),
      'displayName': sourceData['displayName'] ?? 'Tolga Dindar',
      'role': sourceData['role'] ?? 'super_admin',
      'status': status,
      'isActive':
          sourceData['isActive'] ??
          sourceData['active'] ??
          (status.toLowerCase() == 'active'),
      'canAccessCrm': sourceData['canAccessCrm'] ?? true,
      'canApproveProviders': sourceData['canApproveProviders'] ?? true,
      'migratedFromStaffId': sourceDocId,
      'migratedAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    };

    try {
      await _firestore
          .collection('staff')
          .doc(authUser.uid)
          .set(payload, SetOptions(merge: true));
    } on FirebaseException catch (e) {
      print('[CrmStaffAccess] migration write failed: ${e.code} ${e.message}');
      return null;
    }

    final reread = await _readUidDoc(authUser.uid);
    if (!reread.isValidStaff || reread.data == null) return null;
    return StaffModel.fromMap(authUser.uid, reread.data!);
  }

  /// TEMP DEV DEBUG - REMOVE BEFORE PRODUCTION.
  static Future<CrmStaffAccessResult> devCreateStaffDocForCurrentUid(
    User authUser,
  ) async {
    if (kReleaseMode) {
      throw StateError('Dev staff create is disabled in release builds.');
    }

    try {
      await _firestore.collection('staff').doc(authUser.uid).set({
        'email': authUser.email,
        'displayName': 'Tolga Dindar',
        'role': 'admin',
        'isActive': true,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));
    } on FirebaseException catch (e) {
      final diagnostics = await runDiagnostics(authUser);
      return CrmStaffAccessResult.denied(
        authUser: authUser,
        diagnostics: diagnostics,
        reason: 'DEV create failed: ${e.code} ${e.message}',
        writeErrorCode: e.code,
        writeErrorMessage: e.message,
      );
    }

    return resolveAccess(authUser);
  }
}

class CrmUidStaffReadResult {
  const CrmUidStaffReadResult({
    required this.label,
    required this.uid,
    required this.staffPath,
    required this.exists,
    this.data,
    this.isFromCache,
    this.errorCode,
    this.errorMessage,
  });

  final String label;
  final String uid;
  final String staffPath;
  final bool exists;
  final Map<String, dynamic>? data;
  final bool? isFromCache;
  final String? errorCode;
  final String? errorMessage;

  int get uidLength => uid.length;
  List<int> get uidCodeUnits => uid.codeUnits;

  bool get isValidStaff {
    if (!exists || data == null) return false;
    return StaffModel.fromMap(uid, data!).canAccessCrm;
  }
}

class CrmStaffDocMatch {
  const CrmStaffDocMatch({
    required this.docId,
    required this.data,
    required this.authUid,
  });

  final String docId;
  final Map<String, dynamic> data;
  final String authUid;

  int get docIdLength => docId.length;
  List<int> get docIdCodeUnits => docId.codeUnits;
  bool get docIdEqualsAuthUid => docId == authUid;

  bool get isValidStaff => StaffModel.fromMap(docId, data).canAccessCrm;
}

class CrmEmailStaffQueryResult {
  const CrmEmailStaffQueryResult({
    required this.success,
    this.errorCode,
    this.errorMessage,
    required this.matches,
  });

  final bool success;
  final String? errorCode;
  final String? errorMessage;
  final List<CrmStaffDocMatch> matches;

  CrmStaffDocMatch? get bestEmailMatch {
    for (final match in matches) {
      if (match.isValidStaff) return match;
    }
    return matches.isEmpty ? null : matches.first;
  }
}

class CrmStaffCollectionProbeResult {
  const CrmStaffCollectionProbeResult({
    required this.success,
    this.errorCode,
    this.errorMessage,
    required this.docs,
  });

  final bool success;
  final String? errorCode;
  final String? errorMessage;
  final List<CrmStaffDocMatch> docs;
}

class CrmStaffDiagnostics {
  const CrmStaffDiagnostics({
    required this.authUser,
    required this.uidRead,
    required this.defaultInstanceUidRead,
    required this.emailQuery,
    required this.collectionProbe,
    required this.firebaseProjectId,
    required this.firestoreProjectId,
    required this.firestoreDatabaseId,
  });

  final User authUser;
  final CrmUidStaffReadResult uidRead;
  final CrmUidStaffReadResult defaultInstanceUidRead;
  final CrmEmailStaffQueryResult emailQuery;
  final CrmStaffCollectionProbeResult collectionProbe;
  final String firebaseProjectId;
  final String firestoreProjectId;
  final String firestoreDatabaseId;

  CrmStaffDocMatch? get bestEmailMatch => emailQuery.bestEmailMatch;

  void logToConsole() {
    print('[CrmStaffDiagnostics] TEMP DEV DEBUG - REMOVE BEFORE PRODUCTION');
    _logUidRead('1. productionFirestore UID read', uidRead);
    _logUidRead(
      '1b. FirebaseFirestore.instance UID read',
      defaultInstanceUidRead,
    );
    _logEmailQuery();
    _logCollectionProbe();
  }

  void _logUidRead(String title, CrmUidStaffReadResult read) {
    print('[CrmStaffDiagnostics] $title');
    print('[CrmStaffDiagnostics] exact uid string: ${read.uid}');
    print('[CrmStaffDiagnostics] exact uid length: ${read.uidLength}');
    print('[CrmStaffDiagnostics] exact uid codeUnits: ${read.uidCodeUnits}');
    print('[CrmStaffDiagnostics] exact staff path: ${read.staffPath}');
    print('[CrmStaffDiagnostics] exists: ${read.exists}');
    print('[CrmStaffDiagnostics] data: ${read.data}');
    print('[CrmStaffDiagnostics] metadata.isFromCache: ${read.isFromCache}');
    print(
      '[CrmStaffDiagnostics] FirebaseException: ${read.errorCode ?? 'none'} ${read.errorMessage ?? ''}',
    );
  }

  void _logEmailQuery() {
    print('[CrmStaffDiagnostics] 2. email lookup query');
    print('[CrmStaffDiagnostics] query success: ${emailQuery.success}');
    print(
      '[CrmStaffDiagnostics] FirebaseException: ${emailQuery.errorCode ?? 'none'} ${emailQuery.errorMessage ?? ''}',
    );
    for (final match in emailQuery.matches) {
      print('[CrmStaffDiagnostics] match doc.id: ${match.docId}');
      print('[CrmStaffDiagnostics] match doc.id length: ${match.docIdLength}');
      print(
        '[CrmStaffDiagnostics] match doc.id codeUnits: ${match.docIdCodeUnits}',
      );
      print('[CrmStaffDiagnostics] match doc.data: ${match.data}');
      print(
        '[CrmStaffDiagnostics] doc.id == currentUser.uid: ${match.docIdEqualsAuthUid}',
      );
    }
  }

  void _logCollectionProbe() {
    print('[CrmStaffDiagnostics] 3. staff collection probe limit(10)');
    print('[CrmStaffDiagnostics] query success: ${collectionProbe.success}');
    print(
      '[CrmStaffDiagnostics] FirebaseException: ${collectionProbe.errorCode ?? 'none'} ${collectionProbe.errorMessage ?? ''}',
    );
    print(
      '[CrmStaffDiagnostics] document ids: ${collectionProbe.docs.map((d) => d.docId).toList()}',
    );
    for (final doc in collectionProbe.docs) {
      print(
        '[CrmStaffDiagnostics] id=${doc.docId} len=${doc.docIdLength} codeUnits=${doc.docIdCodeUnits} data=${doc.data}',
      );
    }
  }
}

class CrmStaffAccessResult {
  const CrmStaffAccessResult({
    required this.canAccessCrm,
    this.authUser,
    this.staff,
    this.diagnostics,
    required this.reason,
    this.writeErrorCode,
    this.writeErrorMessage,
  });

  final bool canAccessCrm;
  final User? authUser;
  final StaffModel? staff;
  final CrmStaffDiagnostics? diagnostics;
  final String reason;
  final String? writeErrorCode;
  final String? writeErrorMessage;

  factory CrmStaffAccessResult.granted({
    required User authUser,
    required StaffModel staff,
    required CrmStaffDiagnostics diagnostics,
    required String reason,
  }) {
    return CrmStaffAccessResult(
      canAccessCrm: true,
      authUser: authUser,
      staff: staff,
      diagnostics: diagnostics,
      reason: reason,
    );
  }

  factory CrmStaffAccessResult.denied({
    required User authUser,
    required CrmStaffDiagnostics diagnostics,
    required String reason,
    String? writeErrorCode,
    String? writeErrorMessage,
  }) {
    return CrmStaffAccessResult(
      canAccessCrm: false,
      authUser: authUser,
      diagnostics: diagnostics,
      reason: reason,
      writeErrorCode: writeErrorCode,
      writeErrorMessage: writeErrorMessage,
    );
  }

  factory CrmStaffAccessResult.notAuthenticated() {
    return const CrmStaffAccessResult(
      canAccessCrm: false,
      reason: 'not authenticated',
    );
  }
}
