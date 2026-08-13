import 'package:flutter/material.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../services/discovery_flow_service.dart';
import '../../utils/feedback_utils.dart';

/// Keşif sonrası: Adım Adım / Ekibe Devret seçimi.
class CustomerExecutionModelSection extends StatefulWidget {
  const CustomerExecutionModelSection({
    super.key,
    required this.parentJob,
    this.childJobs = const [],
    this.onSelected,
  });

  final JobCard parentJob;
  final List<JobCard> childJobs;
  final VoidCallback? onSelected;

  static bool shouldShow(JobCard job) {
    // Locked team / step-by-step — never re-offer dual choice.
    if (job.customerExecutionModel == 'team' ||
        job.executionOwnerType == 'team' ||
        job.executionModelStatus == 'selected' ||
        (job.teamProjectPackageId?.trim().isNotEmpty == true) ||
        (job.activeTeamPackageId?.trim().isNotEmpty == true)) {
      return false;
    }
    if (job.customerExecutionModel == 'step_by_step') return false;
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    if (st == JobStatusValue.executionModelSelectionPending) return true;
    if (job.customerActionType == 'select_execution_model') return true;
    if (job.executionModelStatus == 'waiting_customer_selection') return true;
    if (job.discoveryReport != null &&
        (job.customerExecutionModel == null ||
            job.customerExecutionModel!.isEmpty) &&
        (job.executionModelStatus == null ||
            job.executionModelStatus == 'not_selected' ||
            job.executionModelStatus == 'waiting_customer_selection') &&
        !JobStatusValue.terminal.contains(st)) {
      return true;
    }
    return false;
  }

  @override
  State<CustomerExecutionModelSection> createState() =>
      _CustomerExecutionModelSectionState();
}

class _CustomerExecutionModelSectionState
    extends State<CustomerExecutionModelSection> {
  final _service = DiscoveryFlowService();
  bool _busy = false;

  Future<void> _select(String model, {bool waitlistOnly = false}) async {
    setState(() => _busy = true);
    try {
      await _service.selectCustomerExecutionModel(
        parentJobId: widget.parentJob.id,
        model: model,
        waitlistOnly: waitlistOnly,
      );
      if (mounted) {
        showThemedSnackBar(
          context,
          model == 'step_by_step'
              ? 'Adım adım ilerleme seçildi.'
              : waitlistOnly
              ? 'Ekip bekleme listesine alındınız.'
              : 'Ekibe devretme seçildi.',
          type: FeedbackType.success,
        );
        widget.onSelected?.call();
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final children = widget.childJobs;
    final trades = children
        .map((c) => c.requiredTrade ?? c.serviceName ?? c.category)
        .whereType<String>()
        .where((s) => s.trim().isNotEmpty)
        .toSet()
        .toList();
    final phases = children.map((c) => c.phaseIndex ?? 0).toSet().length;
    final parallel = children.where((c) => c.canStartInParallel == true).length;
    final risk =
        widget.parentJob.discoveryReport?['riskNotes']?.toString() ?? '';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.45),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'İş Planınız Hazır',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 18,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          const Text(
            'Keşif raporuna göre yapılacak işler sıralandı. Nasıl ilerlemek istediğinizi seçin.',
            style: TextStyle(color: AppTheme.textCream, height: 1.4),
          ),
          const SizedBox(height: 12),
          _line(
            'Toplam iş adımı',
            '${children.isEmpty ? '—' : children.length}',
          ),
          _line('Gerekli ustalar', trades.isEmpty ? '—' : trades.join(', ')),
          _line('Sıralı aşama', '$phases'),
          _line('Paralel uygun', '$parallel'),
          if (risk.trim().isNotEmpty) _line('Risk özeti', risk),
          const SizedBox(height: 16),
          _optionCard(
            title: 'Adım Adım İlerle',
            description:
                'Her iş adımı için ayrı ustaların tekliflerini değerlendirirsiniz. '
                'Her aşama sizin onayınızla açılır, ödenir ve tamamlanır.',
            bullets: const [
              'daha fazla kontrol',
              'her aşamada farklı usta seçebilme',
              'ayrı teklif ve ödeme',
              'daha fazla müşteri kararı',
            ],
            buttonLabel: 'Adım Adım İlerle',
            onPressed: _busy ? null : () => _select('step_by_step'),
          ),
          const SizedBox(height: 12),
          _optionCard(
            title: 'Ekibe Devret',
            description:
                'İş planının tamamı uygun ekiplere sunulur. Tek ekip lideriyle ilerler, '
                'tüm aşamaları proje ekranından takip edersiniz.',
            bullets: const [
              'tek ekip lideri',
              'proje teklifi',
              'aşamalı çalışma',
              'daha az operasyonel takip',
            ],
            buttonLabel: 'Ekibe Devret',
            onPressed: _busy ? null : () => _select('team'),
            footer: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const SizedBox(height: 8),
                Text(
                  'Şu anda bu proje kapsamına uygun onaylı ekip bulunmuyor.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.75),
                    fontSize: 12,
                    height: 1.35,
                  ),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () => _select('team', waitlistOnly: true),
                  child: const Text('Ekip Bekleme Listesine Al'),
                ),
              ],
            ),
          ),
          if (_busy) ...[
            const SizedBox(height: 12),
            const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
          ],
        ],
      ),
    );
  }

  Widget _line(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Text(
        '$label: $value',
        style: const TextStyle(
          color: AppTheme.textCream,
          fontSize: 13,
          height: 1.35,
        ),
      ),
    );
  }

  Widget _optionCard({
    required String title,
    required String description,
    required List<String> bullets,
    required String buttonLabel,
    required VoidCallback? onPressed,
    Widget? footer,
  }) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            description,
            style: const TextStyle(
              color: AppTheme.textCream,
              height: 1.4,
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 8),
          ...bullets.map(
            (b) => Text(
              '• $b',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.85),
                fontSize: 12,
              ),
            ),
          ),
          const SizedBox(height: 10),
          FilledButton(onPressed: onPressed, child: Text(buttonLabel)),
          if (footer != null) footer,
        ],
      ),
    );
  }
}
