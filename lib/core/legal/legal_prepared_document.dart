/// Client-side prepared legal document ready for checklist acceptance.
class LegalPreparedDocument {
  const LegalPreparedDocument({
    required this.documentType,
    required this.documentInstanceId,
    required this.documentHash,
    required this.title,
    required this.summary,
    required this.fullText,
    this.alreadyAccepted = false,
  });

  final String documentType;
  final String documentInstanceId;
  final String documentHash;
  final String title;
  final String summary;
  final String fullText;
  final bool alreadyAccepted;
}
