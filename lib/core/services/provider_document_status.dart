import '../../models/user_model.dart';
import 'service_catalog.dart';

/// General (non-category-specific) verification document types every
/// provider uploads from the profile in order to submit offers.
/// Canonical owner of this list — do not duplicate elsewhere.
class ProviderDocumentType {
  ProviderDocumentType._();

  static const String identity = 'identity_document';
  static const String residenceAddress = 'residence_address_document';
  static const String criminalRecord = 'criminal_record_document';
  static const String companyInfo = 'company_info_document';

  /// Always required to be able to submit offers.
  static const List<String> alwaysRequired = [
    identity,
    residenceAddress,
    criminalRecord,
  ];

  /// Every document type an usta can upload from "Belgelerim": the general
  /// ones plus the regulated-category ones from the service catalog.
  static final List<String> all = {
    ...alwaysRequired,
    companyInfo,
    for (final service in ServiceCatalog.all) ...[
      ...service.requiredProviderDocuments,
      for (final sub in service.regulatedSubcategories)
        ...sub.requiredProviderDocuments,
    ],
  }.toList();

  static const Map<String, String> _labels = {
    identity: 'Kimlik Belgesi',
    residenceAddress: 'İkamet Adresi Belgesi',
    criminalRecord: 'Adli Sicil Kaydı',
    companyInfo: 'Şirket Bilgileri',
  };

  static String label(String docType) =>
      _labels[docType] ?? docType.replaceAll('_', ' ');
}

/// Result of comparing a provider's uploaded [UserModel.verificationDocuments]
/// against what's required (general docs always, category docs per
/// [ServiceTypeConfig.requiredProviderDocuments] for their selected
/// categories that aren't already badge-approved).
class ProviderDocumentStatus {
  const ProviderDocumentStatus({
    required this.missingGeneralDocuments,
    required this.missingCategoryDocuments,
  });

  final List<String> missingGeneralDocuments;

  /// serviceId -> list of missing document type ids for that category.
  final Map<String, List<String>> missingCategoryDocuments;

  bool get hasMissingGeneralDocuments => missingGeneralDocuments.isNotEmpty;

  bool get hasMissingCategoryDocuments => missingCategoryDocuments.isNotEmpty;

  bool get hasAnyMissingDocuments =>
      hasMissingGeneralDocuments || hasMissingCategoryDocuments;

  int get totalMissingCount =>
      missingGeneralDocuments.length +
      missingCategoryDocuments.values.fold(0, (sum, l) => sum + l.length);
}

bool _isDocumentUploaded(Map<String, dynamic>? uploaded, String docType) {
  if (uploaded == null) return false;
  final entry = uploaded[docType];
  if (entry is Map) {
    final status = entry['status'];
    return status != 'rejected';
  }
  return false;
}

/// Computes which required documents a provider still needs to upload.
/// Pure function — no I/O, no Firestore reads.
ProviderDocumentStatus computeProviderDocumentStatus(UserModel user) {
  final uploaded = user.verificationDocuments;
  final isCorporate =
      (user.companyName != null && user.companyName!.trim().isNotEmpty) ||
      (user.taxNumber != null && user.taxNumber!.trim().isNotEmpty);

  final requiredGeneral = [
    ...ProviderDocumentType.alwaysRequired,
    if (isCorporate) ProviderDocumentType.companyInfo,
  ];
  final missingGeneral = requiredGeneral
      .where((docType) => !_isDocumentUploaded(uploaded, docType))
      .toList();

  final approvedCategories = user.approvedCapabilityCategories ?? [];
  final serviceCategories = user.serviceCategories ?? [];
  final missingCategoryDocs = <String, List<String>>{};
  for (final serviceId in serviceCategories) {
    if (approvedCategories.contains(serviceId)) continue;
    final config = ServiceCatalog.byServiceId(serviceId);
    if (config == null || config.requiredProviderDocuments.isEmpty) continue;
    final missing = config.requiredProviderDocuments
        .where((docType) => !_isDocumentUploaded(uploaded, docType))
        .toList();
    if (missing.isNotEmpty) {
      missingCategoryDocs[serviceId] = missing;
    }
  }

  return ProviderDocumentStatus(
    missingGeneralDocuments: missingGeneral,
    missingCategoryDocuments: missingCategoryDocs,
  );
}
