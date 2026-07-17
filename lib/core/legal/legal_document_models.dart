import 'dart:convert';

import 'package:crypto/crypto.dart';

import 'legal_document_types.dart';

/// Immutable rendered legal document snapshot (client-side helper).
class LegalDocumentInstance {
  const LegalDocumentInstance({
    required this.documentInstanceId,
    required this.templateId,
    required this.templateVersion,
    required this.documentType,
    required this.title,
    required this.documentStatus,
    required this.legalReviewStatusSnapshot,
    required this.renderedContentSnapshot,
    required this.renderedSummarySnapshot,
    required this.documentHash,
    required this.dataSnapshot,
    required this.requiredPartyUserIds,
    this.projectId,
    this.workPackageId,
    this.offerId,
    this.teamOfferId,
    this.teamProjectId,
    this.customerId,
    this.providerId,
    this.teamId,
    this.isTestData = false,
    this.testRunId,
    this.renderedPdfPath,
    this.pdfGenerationStatus = 'not_implemented',
    this.copyDeliveryStatus = 'in_app_only',
    this.createdAt,
    this.finalizedAt,
  });

  final String documentInstanceId;
  final String templateId;
  final String templateVersion;
  final String documentType;
  final String title;
  final String documentStatus;
  final String legalReviewStatusSnapshot;
  final String renderedContentSnapshot;
  final String renderedSummarySnapshot;
  final String documentHash;
  final Map<String, dynamic> dataSnapshot;
  final List<String> requiredPartyUserIds;
  final String? projectId;
  final String? workPackageId;
  final String? offerId;
  final String? teamOfferId;
  final String? teamProjectId;
  final String? customerId;
  final String? providerId;
  final String? teamId;
  final bool isTestData;
  final String? testRunId;
  final String? renderedPdfPath;
  final String pdfGenerationStatus;
  final String copyDeliveryStatus;
  final DateTime? createdAt;
  final DateTime? finalizedAt;

  static const hashAlgorithm = 'SHA-256';

  String get hashShortCode {
    if (documentHash.length < 12) return documentHash;
    return documentHash.substring(0, 12).toUpperCase();
  }

  Map<String, dynamic> toMap() => {
    'documentInstanceId': documentInstanceId,
    'templateId': templateId,
    'templateVersion': templateVersion,
    'documentType': documentType,
    'title': title,
    'documentStatus': documentStatus,
    'legalReviewStatusSnapshot': legalReviewStatusSnapshot,
    'renderedContentSnapshot': renderedContentSnapshot,
    'renderedSummarySnapshot': renderedSummarySnapshot,
    'documentHashAlgorithm': hashAlgorithm,
    'documentHash': documentHash,
    'dataSnapshot': dataSnapshot,
    'requiredPartyUserIds': requiredPartyUserIds,
    'projectId': projectId,
    'workPackageId': workPackageId,
    'offerId': offerId,
    'teamOfferId': teamOfferId,
    'teamProjectId': teamProjectId,
    'customerId': customerId,
    'providerId': providerId,
    'teamId': teamId,
    'isTestData': isTestData,
    'testRunId': testRunId,
    'renderedPdfPath': renderedPdfPath,
    'pdfGenerationStatus': pdfGenerationStatus,
    'copyDeliveryStatus': copyDeliveryStatus,
    'createdAt': createdAt?.toIso8601String(),
    'finalizedAt': finalizedAt?.toIso8601String(),
  };

  factory LegalDocumentInstance.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    return LegalDocumentInstance(
      documentInstanceId: id ?? map['documentInstanceId']?.toString() ?? '',
      templateId: map['templateId']?.toString() ?? '',
      templateVersion: map['templateVersion']?.toString() ?? '',
      documentType: map['documentType']?.toString() ?? '',
      title: map['title']?.toString() ?? '',
      documentStatus:
          map['documentStatus']?.toString() ?? LegalDocumentStatus.draft,
      legalReviewStatusSnapshot:
          map['legalReviewStatusSnapshot']?.toString() ?? 'draft',
      renderedContentSnapshot: map['renderedContentSnapshot']?.toString() ?? '',
      renderedSummarySnapshot: map['renderedSummarySnapshot']?.toString() ?? '',
      documentHash: map['documentHash']?.toString() ?? '',
      dataSnapshot: map['dataSnapshot'] is Map
          ? Map<String, dynamic>.from(map['dataSnapshot'] as Map)
          : const {},
      requiredPartyUserIds:
          (map['requiredPartyUserIds'] as List?)
              ?.map((e) => e.toString())
              .toList() ??
          const [],
      projectId: map['projectId']?.toString(),
      workPackageId: map['workPackageId']?.toString(),
      offerId: map['offerId']?.toString(),
      teamOfferId: map['teamOfferId']?.toString(),
      teamProjectId: map['teamProjectId']?.toString(),
      customerId: map['customerId']?.toString(),
      providerId: map['providerId']?.toString(),
      teamId: map['teamId']?.toString(),
      isTestData: map['isTestData'] == true,
      testRunId: map['testRunId']?.toString(),
      renderedPdfPath: map['renderedPdfPath']?.toString(),
      pdfGenerationStatus:
          map['pdfGenerationStatus']?.toString() ?? 'not_implemented',
      copyDeliveryStatus:
          map['copyDeliveryStatus']?.toString() ?? 'in_app_only',
      createdAt: DateTime.tryParse(map['createdAt']?.toString() ?? ''),
      finalizedAt: DateTime.tryParse(map['finalizedAt']?.toString() ?? ''),
    );
  }
}

class LegalDocumentHasher {
  LegalDocumentHasher._();

  static String sha256OfContent(String content) {
    final bytes = utf8.encode(content);
    return sha256.convert(bytes).toString();
  }

  static bool verify({required String content, required String expectedHash}) {
    if (expectedHash.trim().isEmpty) return false;
    return sha256OfContent(content) == expectedHash.trim().toLowerCase();
  }
}

class LegalTemplateDefinition {
  const LegalTemplateDefinition({
    required this.templateId,
    required this.documentType,
    required this.title,
    required this.version,
    required this.legalReviewStatus,
    required this.contentTemplate,
    required this.summaryTemplate,
    required this.requiredDataFields,
    required this.requiredAcceptanceParties,
    this.audienceRoles = const [],
    this.mustDisplayBeforePayment = false,
    this.reacceptanceRequiredOnVersionChange = true,
    this.isTestTemplate = true,
    this.isActive = true,
  });

  final String templateId;
  final String documentType;
  final String title;
  final String version;
  final LegalReviewStatus legalReviewStatus;
  final String contentTemplate;
  final String summaryTemplate;
  final List<String> requiredDataFields;
  final List<String> requiredAcceptanceParties;
  final List<String> audienceRoles;
  final bool mustDisplayBeforePayment;
  final bool reacceptanceRequiredOnVersionChange;
  final bool isTestTemplate;
  final bool isActive;

  bool allowsUse({required bool isTestData}) {
    if (!isActive) return false;
    if (isTestData) return legalReviewStatus.allowsTestUse;
    return legalReviewStatus.allowsProductionUse;
  }
}
