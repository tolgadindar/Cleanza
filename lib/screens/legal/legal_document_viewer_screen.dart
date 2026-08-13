import 'package:flutter/material.dart';

import '../../core/legal/legal_template_catalog.dart';
import '../../core/theme/app_theme.dart';

/// Read-only full-document viewer opened from the checklist "İncele" action.
class LegalDocumentViewerScreen extends StatelessWidget {
  const LegalDocumentViewerScreen({
    super.key,
    required this.title,
    required this.fullText,
    this.isTestData = false,
    this.isDocumentApproved = false,
  });

  final String title;
  final String fullText;
  final bool isTestData;
  // Whether this document's LegalReviewStatus is approvedForProduction —
  // independent of whether the current actor is a sandbox test account.
  final bool isDocumentApproved;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: Text(title),
        backgroundColor: AppTheme.backgroundOlive,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (!isDocumentApproved) ...[
            if (isTestData) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.orange.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  'TEST TASLAĞI\n'
                  'HUKUKÇU ONAYI BEKLENİYOR\n'
                  'GERÇEK İŞLEMLERDE KULLANILAMAZ',
                  style: TextStyle(
                    color: Colors.orange.shade100,
                    fontWeight: FontWeight.w800,
                    fontSize: 12,
                    height: 1.35,
                  ),
                ),
              ),
              const SizedBox(height: 12),
            ],
            Text(
              LegalTemplateCatalog.attorneyReviewBanner,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
                fontSize: 12,
              ),
            ),
          ],
          const SizedBox(height: 16),
          SelectableText(
            fullText,
            style: const TextStyle(color: AppTheme.textCream, height: 1.45),
          ),
        ],
      ),
    );
  }
}
