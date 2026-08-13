import 'package:flutter/material.dart';

import '../../core/routing/app_routes.dart';
import '../../core/theme/app_theme.dart';
import '../../core/legal/release/legal_release_document.dart';
import '../../core/legal/release/legal_release_registry.dart';
import '../../widgets/legal/legal_company_identity_panel.dart';
import 'legal_release_document_screen.dart';

/// Hukuki Metinler merkezi — aktif belgeler, sürüm ve tercihler.
class LegalCenterScreen extends StatelessWidget {
  const LegalCenterScreen({super.key, this.showAdminBanner = false});

  final bool showAdminBanner;

  @override
  Widget build(BuildContext context) {
    final docs = LegalReleaseRegistry.activeDocuments();
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Hukuki Metinler'),
        backgroundColor: AppTheme.backgroundOlive,
        iconTheme: const IconThemeData(color: AppTheme.textCream),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (showAdminBanner) _adminBanner(),
          Text(
            'Güncel metinler, sürüm ve yürürlük tarihleri aşağıdadır.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 16),
          const LegalCompanyIdentityPanel(),
          const SizedBox(height: 16),
          for (final doc in docs) _docTile(context, doc),
          const SizedBox(height: 8),
          ListTile(
            tileColor: const Color(0xFF3D4F3C),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
            leading: const Icon(
              Icons.cookie_outlined,
              color: AppTheme.accentMustard,
            ),
            title: const Text(
              'Çerez Ayarları',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w600,
              ),
            ),
            subtitle: Text(
              'Zorunlu ve isteğe bağlı çerez tercihleri',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
              ),
            ),
            trailing: const Icon(
              Icons.chevron_right,
              color: AppTheme.accentMustard,
            ),
            onTap: () => Navigator.of(context).pushNamed(
              AppRoutes.legalPrivacyCookiesRoute,
              arguments: const {'openCookieSettings': true},
            ),
          ),
        ],
      ),
    );
  }

  Widget _adminBanner() {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.red.withValues(alpha: 0.15),
        border: Border.all(color: Colors.red.withValues(alpha: 0.4)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        LegalReleaseDocumentEntry.adminDraftBanner,
        style: const TextStyle(
          color: Colors.redAccent,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }

  Widget _docTile(BuildContext context, LegalReleaseDocumentEntry doc) {
    return Card(
      color: const Color(0xFF3D4F3C),
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        title: Text(
          doc.title,
          style: const TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w600,
          ),
        ),
        subtitle: Text(
          'Sürüm: ${doc.version}\n'
          'Yürürlük: ${_fmt(doc.effectiveDate)}',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.65),
            height: 1.35,
          ),
        ),
        trailing: const Icon(
          Icons.chevron_right,
          color: AppTheme.accentMustard,
        ),
        onTap: () => Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => LegalReleaseDocumentScreen(entry: doc),
          ),
        ),
      ),
    );
  }

  String _fmt(DateTime d) =>
      '${d.day.toString().padLeft(2, '0')}.${d.month.toString().padLeft(2, '0')}.${d.year}';
}
