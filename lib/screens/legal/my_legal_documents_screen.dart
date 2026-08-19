import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';

import '../../core/legal/legal_document_types.dart';
import '../../core/theme/app_theme.dart';

/// Profil → Sözleşmelerim ve Belgelerim
class MyLegalDocumentsScreen extends StatelessWidget {
  const MyLegalDocumentsScreen({super.key, this.sectionFilter});

  final String? sectionFilter;

  @override
  Widget build(BuildContext context) {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: const CleanzaWorkspaceAppBar(
          title: 'Sözleşmelerim ve Belgelerim',
        ),
        body: const Center(
          child: Text(
            'Oturum gerekli.',
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        title: 'Sözleşmelerim ve Belgelerim',
      ),
      body: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: FirebaseFirestore.instance
            .collection('legalDocumentInstances')
            .where('requiredPartyUserIds', arrayContains: uid)
            .limit(50)
            .snapshots(),
        builder: (context, snap) {
          if (snap.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  'Belgeler yüklenemedi: ${snap.error}',
                  style: const TextStyle(color: AppTheme.textCream),
                ),
              ),
            );
          }
          if (!snap.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          final docs = snap.data!.docs;
          if (docs.isEmpty) {
            return const Center(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                  'Henüz kabul edilmiş veya bekleyen belgeniz yok.\n'
                  'İşlem sırasında oluşturulan sözleşmeler burada görünür.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppTheme.textCream, height: 1.4),
                ),
              ),
            );
          }
          return ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: docs.length,
            itemBuilder: (context, i) {
              final d = docs[i].data();
              final title = d['title']?.toString() ?? 'Belge';
              final status = LegalDocumentStatus.labelTr(
                d['documentStatus']?.toString(),
              );
              final version = d['templateVersion']?.toString() ?? '-';
              final hash = d['documentHash']?.toString() ?? '';
              final short = hash.length >= 12
                  ? hash.substring(0, 12).toUpperCase()
                  : hash;
              final project = d['projectId']?.toString() ?? '';
              return Card(
                color: const Color(0xFF3D4F3C),
                margin: const EdgeInsets.only(bottom: 10),
                child: ListTile(
                  title: Text(
                    title,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  subtitle: Text(
                    [
                      status,
                      'v$version',
                      if (short.isNotEmpty) 'Hash: $short',
                      if (project.isNotEmpty) 'Proje: $project',
                    ].join(' · '),
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                      fontSize: 12,
                    ),
                  ),
                  trailing: const Icon(
                    Icons.visibility_outlined,
                    color: AppTheme.accentMustard,
                  ),
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => LegalInstanceDetailScreen(
                          documentInstanceId: docs[i].id,
                          data: d,
                        ),
                      ),
                    );
                  },
                ),
              );
            },
          );
        },
      ),
    );
  }
}

class LegalInstanceDetailScreen extends StatelessWidget {
  const LegalInstanceDetailScreen({
    super.key,
    required this.documentInstanceId,
    required this.data,
  });

  final String documentInstanceId;
  final Map<String, dynamic> data;

  @override
  Widget build(BuildContext context) {
    final content = data['renderedContentSnapshot']?.toString() ?? '';
    final summary = data['renderedSummarySnapshot']?.toString() ?? '';
    final hash = data['documentHash']?.toString() ?? '';
    final pdfStatus =
        data['pdfGenerationStatus']?.toString() ?? 'not_implemented';
    final copyStatus = data['copyDeliveryStatus']?.toString() ?? 'in_app_only';

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        title: data['title']?.toString() ?? 'Belge',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            LegalDocumentStatus.labelTr(data['documentStatus']?.toString()),
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'SHA-256: $hash',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 11,
            ),
          ),
          Text(
            'PDF: ${pdfStatus == 'not_implemented' ? 'Henüz üretilmedi (HTML arşiv aktif)' : pdfStatus}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 12,
            ),
          ),
          Text(
            'Kopya: ${copyStatus == 'pending_email_integration' || copyStatus == 'in_app_only' ? 'Uygulama içi erişim · e-posta entegrasyonu bekleniyor' : copyStatus}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 16),
          const Text(
            'Özet',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          Text(summary, style: const TextStyle(color: AppTheme.textCream)),
          const SizedBox(height: 16),
          const Text(
            'Tam metin',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          SelectableText(
            content,
            style: const TextStyle(color: AppTheme.textCream, height: 1.4),
          ),
        ],
      ),
    );
  }
}
