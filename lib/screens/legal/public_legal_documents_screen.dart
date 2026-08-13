import 'package:flutter/material.dart';

import '../../core/legal/legal_document_types.dart';
import '../../core/legal/legal_template_catalog.dart';
import '../../core/legal/release/legal_release_document.dart';
import '../../core/legal/release/legal_release_registry.dart';
import '../../core/theme/app_theme.dart';
import 'legal_release_document_screen.dart';
import 'prohibited_conduct_policy_screen.dart';

/// Kamuya açık hukuki belgeler listesi (Cleanza İlkeleri + politikalar).
class PublicLegalDocumentsScreen extends StatelessWidget {
  const PublicLegalDocumentsScreen({super.key, this.initialDocumentType});

  final String? initialDocumentType;

  static final _entries = [
    (
      LegalDocumentType.cleanzaConstitution,
      'Cleanza İlkeleri',
      'Operasyonel ilkeler',
    ),
    (
      LegalDocumentType.termsOfUse,
      'Kullanım Koşulları',
      'Hesap ve platform kullanımı',
    ),
    (
      LegalDocumentType.prohibitedConductPolicy,
      'Yasaklı Davranış Politikası',
      'Yasaklı davranışlar ve yaptırımlar',
    ),
    (
      LegalDocumentType.sanctionsPolicy,
      'Yaptırım Politikası',
      'Yaptırım seviyeleri ve itiraz',
    ),
    (
      LegalDocumentType.trustAndSafetyPolicy,
      'Güven ve Güvenlik İlkeleri',
      'Güvenlik ve yaptırımlar',
    ),
    (
      LegalDocumentType.projectWorkingPrinciples,
      'Hizmet ve Proje Çalışma İlkeleri',
      'Proje ve kapsam kuralları',
    ),
    (
      LegalDocumentType.providerAuthorizationPrinciples,
      'Usta Yetkilendirme İlkeleri',
      'Yetki ve rozetler',
    ),
    (
      LegalDocumentType.teamWorkingPrinciples,
      'Ekip Çalışma İlkeleri',
      'Ekip ve kadro kuralları',
    ),
    (
      LegalDocumentType.complaintAndAppealPolicy,
      'Şikâyet ve İtiraz Politikası',
      'İtiraz yolları',
    ),
    (
      LegalDocumentType.privacyPolicy,
      'Gizlilik / KVKK Belgeleri',
      'Gizlilik politikası',
    ),
    (LegalDocumentType.cookiePolicy, 'Çerez Politikası', 'Çerez tercihleri'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Kamuya Açık Hukuki Belgeler'),
        backgroundColor: AppTheme.backgroundOlive,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          for (final e in _entries)
            Card(
              color: const Color(0xFF3D4F3C),
              child: ListTile(
                title: Text(
                  e.$2,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                subtitle: Text(
                  e.$3,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.65),
                  ),
                ),
                trailing: const Icon(
                  Icons.chevron_right,
                  color: AppTheme.accentMustard,
                ),
                onTap: () => _open(context, e.$1),
              ),
            ),
        ],
      ),
    );
  }

  /// Some catalog document types are stand-ins whose real, lawyer-approved
  /// text lives in the release-track system (registration flow) or a
  /// dedicated screen (conduct/sanctions) rather than in
  /// LegalTemplateCatalog itself. Route to the real source instead of the
  /// catalog's generic placeholder viewer.
  void _open(BuildContext context, String documentType) {
    final releaseType = switch (documentType) {
      LegalDocumentType.termsOfUse =>
        LegalReleaseDocumentType.platformUserAgreement,
      LegalDocumentType.privacyPolicy ||
      LegalDocumentType.cookiePolicy =>
        LegalReleaseDocumentType.privacyCookiePolicy,
      _ => null,
    };
    if (releaseType != null) {
      final entry = LegalReleaseRegistry.byDocumentType(releaseType);
      if (entry != null) {
        Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => LegalReleaseDocumentScreen(entry: entry),
          ),
        );
        return;
      }
    }
    if (documentType == LegalDocumentType.prohibitedConductPolicy ||
        documentType == LegalDocumentType.sanctionsPolicy) {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => const ProhibitedConductPolicyScreen(),
        ),
      );
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => LegalDocumentViewerScreen(documentType: documentType),
      ),
    );
  }
}

/// Cleanza İlkeleri kısayolu.
class CleanzaConstitutionScreen extends StatelessWidget {
  const CleanzaConstitutionScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const LegalDocumentViewerScreen(
      documentType: LegalDocumentType.cleanzaConstitution,
    );
  }
}

class LegalDocumentViewerScreen extends StatelessWidget {
  const LegalDocumentViewerScreen({super.key, required this.documentType});

  final String documentType;

  @override
  Widget build(BuildContext context) {
    final template = LegalTemplateCatalog.byDocumentType(documentType);
    final title = template?.title ?? 'Belge';
    final content = template?.contentTemplate ?? 'Belge bulunamadı.';
    final version = template?.version ?? '-';
    final status = template?.legalReviewStatus.labelTr ?? 'Taslak';
    final isApproved =
        template?.legalReviewStatus == LegalReviewStatus.approvedForProduction;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: Text(title),
        backgroundColor: AppTheme.backgroundOlive,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Sürüm $version · $status',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 8),
          if (!isApproved) ...[
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.orange.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                LegalTemplateCatalog.attorneyReviewBanner,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.9),
                  fontSize: 12,
                ),
              ),
            ),
            const SizedBox(height: 16),
          ],
          SelectableText(
            content,
            style: const TextStyle(
              color: AppTheme.textCream,
              height: 1.45,
              fontSize: 14,
            ),
          ),
        ],
      ),
    );
  }
}
