import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/conduct/conduct_justice_principles.dart';
import '../../core/conduct/conduct_policy_service.dart';
import '../../core/conduct/contextual_warning_catalog.dart';
import '../../core/conduct/sanction_levels.dart';
import '../../core/conduct/violation_catalog.dart';
import '../../core/super_test/super_test_persona.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../core/legal/legal_document_types.dart';
import 'public_legal_documents_screen.dart';

/// Role-filtered Prohibited Conduct & Sanctions disclosure.
class ProhibitedConductPolicyScreen extends ConsumerWidget {
  const ProhibitedConductPolicyScreen({
    super.key,
    this.initialRoleHint,
    this.showSanctionsTab = true,
  });

  final String? initialRoleHint;
  final bool showSanctionsTab;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final persona =
        ref.watch(activeSuperTestPersonaProvider) ??
        SuperTestPersonaX.tryParse(user?.activeTestPersona);
    final role =
        initialRoleHint ??
        persona?.storageValue ??
        user?.userType ??
        'customer';
    final view = ConductPolicyService.disclosureForRole(role);

    return DefaultTabController(
      length: showSanctionsTab ? 3 : 2,
      child: Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          title: const Text('Yasaklı Davranış ve Yaptırımlar'),
          backgroundColor: AppTheme.backgroundOlive,
          bottom: TabBar(
            isScrollable: true,
            tabs: [
              const Tab(text: 'İlkeler'),
              const Tab(text: 'İhlaller'),
              if (showSanctionsTab) const Tab(text: 'Yaptırımlar'),
            ],
          ),
        ),
        body: TabBarView(
          children: [
            _PrinciplesTab(view: view),
            _ViolationsTab(view: view),
            if (showSanctionsTab) _SanctionsTab(view: view),
          ],
        ),
      ),
    );
  }
}

class _PrinciplesTab extends StatelessWidget {
  const _PrinciplesTab({required this.view});
  final ConductDisclosureView view;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _banner(view.attorneyReviewBanner),
        const SizedBox(height: 12),
        Text(
          view.justiceSummaryTr,
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.92),
            height: 1.4,
          ),
        ),
        const SizedBox(height: 16),
        _meta('Politika sürümü', view.policyVersion),
        _meta('Yürürlük (test)', view.effectiveDateIso),
        _meta('Hukuki inceleme durumu', view.legalReviewStatus),
        const SizedBox(height: 16),
        const Text(
          'Adalet ilkeleri',
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        for (final key in ConductJusticePrinciples.all)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Text(
              '• ${ConductJusticePrinciples.labelsTr[key] ?? key}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
              ),
            ),
          ),
        const SizedBox(height: 16),
        const Text(
          'Kanıt ilkeleri',
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        for (final e in view.evidencePrinciplesTr)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              '• $e',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
              ),
            ),
          ),
        const SizedBox(height: 16),
        const Text(
          'İtiraz',
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        for (final e in view.appealProcessTr)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              '• $e',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
              ),
            ),
          ),
        const SizedBox(height: 12),
        TextButton(
          onPressed: () {
            Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => const PublicLegalDocumentsScreen(
                  initialDocumentType:
                      LegalDocumentType.complaintAndAppealPolicy,
                ),
              ),
            );
          },
          child: const Text('Şikâyet ve İtiraz Politikası'),
        ),
        if (!view.showsHiddenConstitution && !view.showsInternalThresholds)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              'İç Anayasa uygulama haritası ve gizli tespit eşikleri bu ekranda gösterilmez.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 12,
              ),
            ),
          ),
      ],
    );
  }

  Widget _meta(String k, String v) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Text(
      '$k: $v',
      style: TextStyle(
        color: AppTheme.textCream.withValues(alpha: 0.75),
        fontSize: 12,
      ),
    ),
  );

  Widget _banner(String text) => Container(
    padding: const EdgeInsets.all(10),
    decoration: BoxDecoration(
      color: Colors.orange.withValues(alpha: 0.12),
      borderRadius: BorderRadius.circular(8),
    ),
    child: Text(
      text,
      style: TextStyle(
        color: AppTheme.textCream.withValues(alpha: 0.9),
        fontSize: 12,
      ),
    ),
  );
}

class _ViolationsTab extends StatelessWidget {
  const _ViolationsTab({required this.view});
  final ConductDisclosureView view;

  @override
  Widget build(BuildContext context) {
    final byCat = <ViolationCategory, List<ViolationTypeDefinition>>{};
    for (final v in view.applicableViolations) {
      byCat.putIfAbsent(v.category, () => []).add(v);
    }
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'Rolünüze uygulanabilir ihlal türleri (${view.applicableViolations.length})',
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85)),
        ),
        const SizedBox(height: 12),
        for (final entry in byCat.entries) ...[
          Text(
            entry.key.titleTr,
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          for (final v in entry.value)
            Card(
              color: AppTheme.backgroundOlive.withValues(alpha: 0.6),
              child: ListTile(
                title: Text(
                  v.titleTr,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                subtitle: Text(
                  '${v.summaryTr}\n'
                  'Yaptırım aralığı: Seviye ${v.minSanction.levelIndex}–${v.maxSanction.levelIndex}'
                  '${v.appealEligible ? ' · İtiraz uygun' : ''}',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    fontSize: 12,
                    height: 1.35,
                  ),
                ),
                isThreeLine: true,
              ),
            ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}

class _SanctionsTab extends StatelessWidget {
  const _SanctionsTab({required this.view});
  final ConductDisclosureView view;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          ContextualWarningCatalog.attorneyBanner,
          style: TextStyle(color: Colors.orange.shade200, fontSize: 12),
        ),
        const SizedBox(height: 12),
        for (final s in view.sanctionLevels)
          Card(
            color: AppTheme.backgroundOlive.withValues(alpha: 0.55),
            child: ListTile(
              title: Text(
                s.level.titleTr,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                ),
              ),
              subtitle: Text(
                '${s.level.summaryTr}\n'
                'Süre: ${s.durationDescriptionTr}\n'
                'İnceleme: ${s.reviewerLevel}'
                '${s.appealEligible ? ' · İtiraz uygun' : ''}'
                '${s.level.requiresHumanReview ? ' · İnsan incelemesi zorunlu' : ''}'
                '${s.level.isIrreversible ? ' · Üretimde otomatik uygulanmaz' : ''}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.82),
                  fontSize: 12,
                  height: 1.35,
                ),
              ),
              isThreeLine: true,
            ),
          ),
        const SizedBox(height: 12),
        const Text(
          'Geçici koruyucu tedbirler',
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        for (final e in view.temporaryMeasuresTr)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              '• $e',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
              ),
            ),
          ),
        const SizedBox(height: 12),
        const Text(
          'Düzeltme / iyileştirme',
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        for (final e in view.remediationTr)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              '• $e',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
              ),
            ),
          ),
      ],
    );
  }
}
