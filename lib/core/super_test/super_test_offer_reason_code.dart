/// Structured Super Test / offer diagnostic codes (developer + Test Center).
///
/// Production users see only the Turkish [userMessage]; codes are for logs,
/// Super Test debug overlays, and diagnose reports.
class SuperTestOfferReasonCode {
  SuperTestOfferReasonCode._();

  static const selfOfferProductionBlocked = 'SELF_OFFER_PRODUCTION_BLOCKED';
  static const superTestUserNotAuthorized = 'SUPER_TEST_USER_NOT_AUTHORIZED';
  static const activeTestRunMissing = 'ACTIVE_TEST_RUN_MISSING';
  static const testRunMismatch = 'TEST_RUN_MISMATCH';
  static const requesterProviderActorSame = 'REQUESTER_PROVIDER_ACTOR_SAME';
  static const providerPersonaInvalid = 'PROVIDER_PERSONA_INVALID';
  static const categoryNotAuthorized = 'CATEGORY_NOT_AUTHORIZED';
  static const regulatedTestCredentialMissing =
      'REGULATED_TEST_CREDENTIAL_MISSING';
  static const regulatedTestCredentialExpired =
      'REGULATED_TEST_CREDENTIAL_EXPIRED';
  static const childParentTestMetadataMismatch =
      'CHILD_PARENT_TEST_METADATA_MISMATCH';
  static const duplicateOfferReused = 'DUPLICATE_OFFER_REUSED';
  static const discoveryOperatorBlocked =
      'DISCOVERY_OPERATOR_NORMAL_OFFER_BLOCKED';
  static const documentsNotApproved = 'PROVIDER_DOCUMENTS_NOT_APPROVED';
  static const genericBlocked = 'PROVIDER_OFFER_BLOCKED_GENERIC';
}
