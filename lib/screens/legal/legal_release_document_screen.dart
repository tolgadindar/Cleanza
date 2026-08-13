import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme/app_theme.dart';
import '../../widgets/legal/cookie_preferences_panel.dart';
import '../../core/legal/release/legal_release_document.dart';

/// Tekil yayın öncesi hukuki belge görüntüleyici — yazdırılabilir düzen.
class LegalReleaseDocumentScreen extends StatelessWidget {
  const LegalReleaseDocumentScreen({
    super.key,
    required this.entry,
    this.showAdminBanner = false,
    this.openCookieSettings = false,
  });

  final LegalReleaseDocumentEntry entry;
  final bool showAdminBanner;
  final bool openCookieSettings;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: Text(entry.title, style: const TextStyle(fontSize: 16)),
        backgroundColor: AppTheme.backgroundOlive,
        iconTheme: const IconThemeData(color: AppTheme.textCream),
        actions: [
          IconButton(
            tooltip: 'Kopyala',
            onPressed: () {
              Clipboard.setData(ClipboardData(text: entry.content));
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Metin panoya kopyalandı')),
              );
            },
            icon: const Icon(Icons.copy_outlined),
          ),
        ],
      ),
      body: SelectionArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (showAdminBanner) ...[
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.red.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.red.withValues(alpha: 0.35)),
                ),
                child: Text(
                  LegalReleaseDocumentEntry.adminDraftBanner,
                  style: const TextStyle(
                    color: Colors.redAccent,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(height: 12),
            ],
            _metaChip('Sürüm', entry.version),
            _metaChip('Yürürlük', _fmt(entry.effectiveDate)),
            _metaChip('Durum', entry.status),
            const SizedBox(height: 16),
            Text(
              entry.content,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.92),
                height: 1.5,
                fontSize: 14,
              ),
            ),
            if (entry.documentType == 'privacy_cookie_policy' ||
                openCookieSettings) ...[
              const SizedBox(height: 24),
              const CookiePreferencesPanel(),
            ],
          ],
        ),
      ),
    );
  }

  Widget _metaChip(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        '$label: $value',
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.7),
          fontSize: 12,
        ),
      ),
    );
  }

  String _fmt(DateTime d) =>
      '${d.day.toString().padLeft(2, '0')}.${d.month.toString().padLeft(2, '0')}.${d.year}';
}
