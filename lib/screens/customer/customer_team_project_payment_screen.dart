import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/legal/legal_acceptance_matrix.dart';
import '../../core/legal/legal_action_context.dart';
import '../../core/legal/legal_prerequisite_gate.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/teams/team_constants.dart';
import '../../core/teams/team_project_status_labels.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/team_project_model.dart';
import '../../services/team_service.dart';
import '../../utils/feedback_utils.dart';

/// Customer mock payment for an accepted team offer (Super Test / test data).
class CustomerTeamProjectPaymentScreen extends ConsumerStatefulWidget {
  const CustomerTeamProjectPaymentScreen({
    super.key,
    required this.parentJobId,
    this.offerId,
    this.teamProjectId,
    this.embedded = false,
  });

  final String parentJobId;
  final String? offerId;
  final String? teamProjectId;
  final bool embedded;

  @override
  ConsumerState<CustomerTeamProjectPaymentScreen> createState() =>
      _CustomerTeamProjectPaymentScreenState();
}

class _CustomerTeamProjectPaymentScreenState
    extends ConsumerState<CustomerTeamProjectPaymentScreen> {
  bool _busy = false;

  Future<void> _pay(TeamProjectModel project) async {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    if (user == null ||
        user.isTestAccount != true ||
        user.isSuperTestAccount != true) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Mock ödeme yalnızca Süper Test hesabı ile yapılabilir.',
          ),
        ),
      );
      return;
    }
    if (project.isTestData != true) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Bu proje test verisi değil.')),
      );
      return;
    }
    final runId = (user.activeSuperTestRunId ?? '').trim();
    final projectRun = (project.testRunId ?? '').trim();
    if (runId.isEmpty || projectRun.isEmpty || runId != projectRun) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Aktif Super Test koşusu ile proje eşleşmiyor.'),
        ),
      );
      return;
    }

    setState(() => _busy = true);
    try {
      final legalOutcome = await LegalPrerequisiteGate.satisfy(
        context,
        ref,
        actionKey: LegalProtectedAction.customerTeamPaymentInitiate,
        personaRole: 'customer',
        workspace: 'customer',
        scope: {
          'jobId': widget.parentJobId,
          'teamProjectId': project.teamProjectId,
          'paymentId': project.teamProjectId,
          'teamOfferId': project.selectedTeamOfferId ?? widget.offerId,
          'teamId': project.teamId,
        },
        actionContext: LegalActionContext(
          protectedActionKey: LegalProtectedAction.customerTeamPaymentInitiate,
          workspace: 'customer',
          actorKey: 'customer',
          originalRoute: '/customer_team_project_payment',
          returnRoute: '/customer_team_project_payment',
          parentJobId: widget.parentJobId,
          projectId: widget.parentJobId,
          paymentId: project.teamProjectId,
          offerId: project.selectedTeamOfferId ?? widget.offerId,
          teamId: project.teamId,
          isTestData: true,
          testRunId: project.testRunId ?? SuperTestSession.activeSuperTestRunId,
        ),
        placeholderData: {
          'customer.fullName': user.legalFullName,
          'provider.fullName': project.teamNameSnapshot ?? 'Ekip',
          'project.projectId': widget.parentJobId,
          'workPackage.title': project.projectTitle ?? 'Proje',
          'offer.customerTotal': project.customerTotal.toStringAsFixed(2),
          'contractDate': DateTime.now().toUtc().toIso8601String(),
        },
      );
      if (!mounted) return;
      if (legalOutcome == LegalGateOutcome.justAccepted) {
        LegalPrerequisiteGate.showAcceptedSnackBar(context);
        return;
      }
      if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
        showThemedSnackBar(
          context,
          'Devam etmek için gerekli sözleşmeleri inceleyip kabul etmelisiniz.',
          type: FeedbackType.warning,
        );
        return;
      }

      await ref
          .read(teamServiceProvider)
          .markTeamProjectMockPayment(teamProjectId: project.teamProjectId);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Test proje ödemesi başarılı sayıldı.')),
      );
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      final msg = e.toString();
      final friendly =
          RegExp(r'message:\s*([^,\]]+)').firstMatch(msg)?.group(1)?.trim() ??
          msg.replaceFirst('Exception: ', '');
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(friendly)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final customerId = user?.uid.trim() ?? '';

    final body = StreamBuilder<TeamProjectModel?>(
      stream: ref
          .read(teamServiceProvider)
          .watchTeamProjectByParent(
            widget.parentJobId,
            customerId: customerId.isEmpty ? null : customerId,
            teamProjectId: widget.teamProjectId,
          ),
      builder: (context, snap) {
        if (snap.hasError) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Text(
                'Ekip projesi okunamadı. Lütfen Aktif İşim ekranını yenileyin.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.9),
                ),
              ),
            ),
          );
        }
        if (snap.connectionState == ConnectionState.waiting && !snap.hasData) {
          return const Center(
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          );
        }
        final project = snap.data;
        if (project == null) {
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text(
                'Ekip proje kaydı bulunamadı. Lütfen Aktif İşim ekranını yenileyin.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppTheme.textCream),
              ),
            ),
          );
        }

        final paid =
            project.status != TeamProjectStatus.paymentPending &&
            (project.paymentStatus == 'mock_paid' ||
                project.isMockPayment == true);

        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(
              project.projectTitle ?? 'Proje',
              style: const TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 22,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Seçilen ekip: ${project.teamNameSnapshot ?? 'Ekip'}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              TeamProjectStatusLabels.customerFacing(project.status),
              style: const TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 16),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Ödenecek tutar',
                    style: TextStyle(color: Colors.white54),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '${project.customerTotal.toStringAsFixed(0)} TL',
                    style: const TextStyle(
                      color: AppTheme.accentMustard,
                      fontWeight: FontWeight.w800,
                      fontSize: 28,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Bu işlem Super Test mock ödemesidir. Gerçek iyzico / PayTR '
                    'çağrısı yapılmaz; komisyon detayı müşteriye gösterilmez.',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.75),
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            if (paid)
              const Text(
                'Ödeme alındı. Ekip proje planlamasına geçti.',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                ),
              )
            else
              FilledButton(
                onPressed: _busy ? null : () => _pay(project),
                style: FilledButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: Colors.black,
                  minimumSize: const Size.fromHeight(48),
                ),
                child: _busy
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Test Ödemesini Başarılı Say'),
              ),
          ],
        );
      },
    );

    if (widget.embedded) {
      return ColoredBox(color: AppTheme.backgroundOlive, child: body);
    }
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text(
          'Proje Ödemesi',
          style: TextStyle(color: AppTheme.textCream),
        ),
        backgroundColor: AppTheme.backgroundOlive,
        foregroundColor: AppTheme.textCream,
      ),
      body: body,
    );
  }
}
