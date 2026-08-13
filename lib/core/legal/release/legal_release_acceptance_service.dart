import 'dart:io' show Platform;

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

import 'legal_release_document.dart';
import 'legal_release_registry.dart';

/// Kanonik yayın öncesi kabul / rıza kayıtları — append-only.
class LegalReleaseAcceptanceService {
  LegalReleaseAcceptanceService({
    FirebaseFirestore? firestore,
    FirebaseFunctions? functions,
  }) : _firestore = firestore ?? FirebaseFirestore.instance,
       _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFirestore _firestore;
  final FirebaseFunctions _functions;

  static const collection = 'legalReleaseAcceptances';

  Future<LegalReleaseAcceptanceRecord?> latestAcceptance({
    required String userId,
    required String documentType,
    bool acceptedOnly = true,
  }) async {
    final q = await _firestore
        .collection(collection)
        .where('userId', isEqualTo: userId)
        .where('documentType', isEqualTo: documentType)
        .limit(20)
        .get();

    final docs = q.docs.toList()
      ..sort((a, b) {
        final aTs = a.data()['acceptedAt'];
        final bTs = b.data()['acceptedAt'];
        final aDate = aTs is Timestamp
            ? aTs.toDate()
            : DateTime.fromMillisecondsSinceEpoch(0);
        final bDate = bTs is Timestamp
            ? bTs.toDate()
            : DateTime.fromMillisecondsSinceEpoch(0);
        return bDate.compareTo(aDate);
      });

    for (final doc in docs) {
      final data = doc.data();
      if (acceptedOnly && data['accepted'] != true) continue;
      return LegalReleaseAcceptanceRecord.fromMap(doc.id, data);
    }
    return null;
  }

  Future<bool> hasValidAcceptance({
    required String userId,
    required String documentType,
  }) async {
    final entry = LegalReleaseRegistry.byDocumentType(documentType);
    if (entry == null || !entry.requiresAcceptance) return true;

    final latest = await latestAcceptance(
      userId: userId,
      documentType: documentType,
    );
    if (latest == null || latest.withdrawnAt != null) return false;
    return latest.documentVersion == entry.version &&
        latest.documentHash == entry.checksum &&
        latest.accepted;
  }

  Future<String> recordAcceptance({
    required String userId,
    required String role,
    required LegalReleaseDocumentEntry document,
    required bool accepted,
    String? jobId,
    String? transactionId,
    String? testRunId,
    bool isTestData = false,
  }) async {
    final meta = await _clientMeta();
    final callable = _functions.httpsCallable('recordLegalReleaseAcceptance');
    final result = await callable.call<Map<String, dynamic>>({
      'userId': userId,
      'role': role,
      'documentType': document.documentType,
      'documentVersion': document.version,
      'documentHash': document.checksum,
      'accepted': accepted,
      'jobId': jobId,
      'transactionId': transactionId,
      'testRunId': testRunId,
      'isTestData': isTestData,
      'appPlatform': meta.platform,
      'appVersion': meta.appVersion,
      'locale': meta.locale,
      'environment': meta.environment,
    });
    return (result.data['acceptanceId'] as String?) ?? '';
  }

  Future<String> withdrawMarketingConsent({
    required String userId,
    required String role,
    String? testRunId,
    bool isTestData = false,
  }) async {
    final doc = LegalReleaseRegistry.byDocumentType(
      LegalReleaseDocumentType.commercialCommunicationConsent,
    );
    if (doc == null) {
      throw StateError('Pazarlama onay belgesi bulunamadı.');
    }
    final callable = _functions.httpsCallable('withdrawLegalReleaseConsent');
    final meta = await _clientMeta();
    final result = await callable.call<Map<String, dynamic>>({
      'userId': userId,
      'role': role,
      'documentType': doc.documentType,
      'documentVersion': doc.version,
      'documentHash': doc.checksum,
      'testRunId': testRunId,
      'isTestData': isTestData,
      'appPlatform': meta.platform,
      'appVersion': meta.appVersion,
      'locale': meta.locale,
      'environment': meta.environment,
    });
    return (result.data['withdrawalId'] as String?) ?? '';
  }

  Future<_ClientMeta> _clientMeta() async {
    return _ClientMeta(
      platform: kIsWeb
          ? 'web'
          : Platform.isAndroid
          ? 'android'
          : Platform.isIOS
          ? 'ios'
          : 'other',
      appVersion: '1.0.1',
      locale: 'tr',
      environment: kDebugMode ? 'debug' : 'release',
    );
  }
}

class LegalReleaseAcceptanceRecord {
  const LegalReleaseAcceptanceRecord({
    required this.id,
    required this.userId,
    required this.role,
    required this.documentType,
    required this.documentVersion,
    required this.documentHash,
    required this.accepted,
    this.acceptedAt,
    this.withdrawnAt,
    this.jobId,
    this.transactionId,
  });

  final String id;
  final String userId;
  final String role;
  final String documentType;
  final String documentVersion;
  final String documentHash;
  final bool accepted;
  final DateTime? acceptedAt;
  final DateTime? withdrawnAt;
  final String? jobId;
  final String? transactionId;

  factory LegalReleaseAcceptanceRecord.fromMap(
    String id,
    Map<String, dynamic> m,
  ) {
    return LegalReleaseAcceptanceRecord(
      id: id,
      userId: m['userId']?.toString() ?? '',
      role: m['role']?.toString() ?? '',
      documentType: m['documentType']?.toString() ?? '',
      documentVersion: m['documentVersion']?.toString() ?? '',
      documentHash: m['documentHash']?.toString() ?? '',
      accepted: m['accepted'] == true,
      acceptedAt: _ts(m['acceptedAt']),
      withdrawnAt: _ts(m['withdrawnAt']),
      jobId: m['jobId']?.toString(),
      transactionId: m['transactionId']?.toString(),
    );
  }

  static DateTime? _ts(dynamic v) {
    if (v is Timestamp) return v.toDate();
    return DateTime.tryParse(v?.toString() ?? '');
  }
}

class _ClientMeta {
  const _ClientMeta({
    required this.platform,
    required this.appVersion,
    required this.locale,
    required this.environment,
  });

  final String platform;
  final String appVersion;
  final String locale;
  final String environment;
}
