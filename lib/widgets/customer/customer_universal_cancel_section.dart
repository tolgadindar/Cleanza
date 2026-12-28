import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/customer_cancellation_policy.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/job_card.dart';
import '../../screens/customer/customer_support_request_screen.dart';
import 'customer_job_actions_bar.dart';

/// Universal customer cancellation placement for Aktif İşim and İş Detayı.
class CustomerUniversalCancelSection extends ConsumerWidget {
  const CustomerUniversalCancelSection({
    super.key,
    required this.job,
    this.onCancelled,
    this.onClose,
    this.compact = false,
    this.showPolicyBanner = true,
    this.showComplaintAndClose = true,
  });

  final JobCard job;
  final VoidCallback? onCancelled;
  final VoidCallback? onClose;
  final bool compact;
  final bool showPolicyBanner;
  final bool showComplaintAndClose;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final actorUid = ref.watch(currentUserModelProvider).value?.uid;
    final decision = CustomerCancellationPolicy.evaluate(
      job: job,
      actorUid: actorUid,
    );

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (decision.visible &&
            decision.mode == CustomerCancellationMode.contactSupport) ...[
          _SupportEscalationCard(
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => CustomerSupportRequestScreen(
                  relatedJobId: job.id,
                  testRunId: job.testRunId,
                  initialCategory: 'cancellation',
                  initialSubject: 'İptal talebi',
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
        ],
        CustomerJobActionsBar(
          job: job,
          compact: compact,
          showPolicyBanner: showPolicyBanner,
          showComplaintAndClose: showComplaintAndClose,
          onCancelled: onCancelled,
          onClose: onClose,
        ),
      ],
    );
  }
}

class _SupportEscalationCard extends StatelessWidget {
  const _SupportEscalationCard({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: onTap,
      icon: const Icon(Icons.support_agent_outlined),
      label: const Text(CustomerCancellationPolicy.contactSupportLabel),
      style: OutlinedButton.styleFrom(
        foregroundColor: AppTheme.textCream,
        side: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.55)),
        padding: const EdgeInsets.symmetric(vertical: 14),
      ),
    );
  }
}
