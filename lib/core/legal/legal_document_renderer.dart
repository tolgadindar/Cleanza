import 'legal_document_models.dart';
import 'legal_template_catalog.dart';

class LegalRenderResult {
  const LegalRenderResult({
    required this.ok,
    required this.renderedContent,
    required this.renderedSummary,
    required this.documentHash,
    required this.missingPlaceholders,
  });

  final bool ok;
  final String renderedContent;
  final String renderedSummary;
  final String documentHash;
  final List<String> missingPlaceholders;
}

/// Renders approved templates with placeholder substitution + SHA-256.
class LegalDocumentRenderer {
  LegalDocumentRenderer._();

  static final _placeholderPattern = RegExp(r'\{\{([a-zA-Z0-9_.]+)\}\}');

  static LegalRenderResult render({
    required LegalTemplateDefinition template,
    required Map<String, String> data,
    required bool isTestData,
  }) {
    if (!template.allowsUse(isTestData: isTestData)) {
      return const LegalRenderResult(
        ok: false,
        renderedContent: '',
        renderedSummary: '',
        documentHash: '',
        missingPlaceholders: ['LEGAL_TEMPLATE_NOT_APPROVED_FOR_USE'],
      );
    }

    final missing = <String>[];
    for (final field in template.requiredDataFields) {
      final value = data[field]?.trim() ?? '';
      if (value.isEmpty) missing.add(field);
    }
    if (missing.isNotEmpty) {
      return LegalRenderResult(
        ok: false,
        renderedContent: '',
        renderedSummary: '',
        documentHash: '',
        missingPlaceholders: missing,
      );
    }

    String substitute(String input) {
      return input.replaceAllMapped(_placeholderPattern, (m) {
        final key = m.group(1)!;
        return data[key] ?? m.group(0)!;
      });
    }

    final content = substitute(template.contentTemplate);
    final summary = substitute(template.summaryTemplate);
    // Ensure unresolved required placeholders did not remain.
    final unresolved = _placeholderPattern
        .allMatches(content)
        .map((m) => m.group(1)!)
        .where(template.requiredDataFields.contains)
        .toSet()
        .toList();
    if (unresolved.isNotEmpty) {
      return LegalRenderResult(
        ok: false,
        renderedContent: '',
        renderedSummary: '',
        documentHash: '',
        missingPlaceholders: unresolved,
      );
    }

    final hash = LegalDocumentHasher.sha256OfContent(content);
    return LegalRenderResult(
      ok: true,
      renderedContent: content,
      renderedSummary: summary,
      documentHash: hash,
      missingPlaceholders: const [],
    );
  }

  /// Convenience: render from catalog by document type.
  static LegalRenderResult renderFromCatalog({
    required String documentType,
    required Map<String, String> data,
    required bool isTestData,
  }) {
    final template = LegalTemplateCatalog.byDocumentType(documentType);
    if (template == null) {
      return const LegalRenderResult(
        ok: false,
        renderedContent: '',
        renderedSummary: '',
        documentHash: '',
        missingPlaceholders: ['TEMPLATE_NOT_FOUND'],
      );
    }
    return render(template: template, data: data, isTestData: isTestData);
  }
}
