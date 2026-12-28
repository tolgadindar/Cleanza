import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/auth_session_service.dart';
import '../../core/errors/safe_user_error.dart';
import '../../core/routing/app_routes.dart';
import '../../core/routing/customer_job_link.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../login_screen.dart';

/// Whether the signed-in account is a different one from the customer who owns
/// the linked job. Unknown (no answer, missing job, company job) is false: the
/// normal screens then say what they can.
final jobLinkBelongsToOtherAccountProvider = FutureProvider.autoDispose
    .family<bool, ({String jobId, String uid})>((ref, link) async {
      try {
        final job = await ref
            .read(firestoreServiceProvider)
            .watchJobById(link.jobId, viewerUid: link.uid)
            .first
            .timeout(const Duration(seconds: 15));
        return isOtherCustomersJob(job, link.uid);
      } catch (error) {
        debugPrint('[CustomerJobLinkGate] owner check failed: $error');
        return false;
      }
    });

@visibleForTesting
bool isOtherCustomersJob(JobCard? job, String uid) {
  if (job == null || job.customerId.isEmpty) return false;
  // Company jobs are opened by any member of the organization.
  if ((job.organizationId ?? '').isNotEmpty) return false;
  return job.customerId != uid;
}

/// Wraps every signed-in screen. With an offer link waiting, an account that
/// does not own the job (an usta or staff member who asked for a service with
/// the same phone has a separate customer account) is told so, instead of
/// landing on its own home with no word about the offer.
class CustomerJobLinkGate extends ConsumerStatefulWidget {
  const CustomerJobLinkGate({
    super.key,
    required this.uid,
    required this.child,
    this.accountLabel,
    this.signOut,
  });

  final String uid;
  final String? accountLabel;
  final Widget child;

  /// Tests replace it.
  final Future<void> Function()? signOut;

  @override
  ConsumerState<CustomerJobLinkGate> createState() =>
      _CustomerJobLinkGateState();
}

class _CustomerJobLinkGateState extends ConsumerState<CustomerJobLinkGate> {
  /// Read once: the home screen takes the link while this widget stays.
  late String? _jobId = CustomerJobLink.pending;
  bool _busy = false;

  Future<void> _useOtherAccount() async {
    if (_busy) return;
    setState(() => _busy = true);
    final navigator = Navigator.of(context, rootNavigator: true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await (widget.signOut ?? () => AuthSessionService.signOut(ref: ref))();
    } catch (error) {
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            SafeUserError.messageFor(
              error,
              fallback: SafeUserError.generalActionFailure,
            ),
          ),
        ),
      );
      if (mounted) setState(() => _busy = false);
      return;
    }
    unawaited(
      navigator.pushNamedAndRemoveUntil(
        AppRoutes.customerHomeRoute,
        (_) => false,
      ),
    );
    unawaited(navigator.push(_customerLoginRoute(phoneCode: true)));
  }

  void _stay() {
    CustomerJobLink.take();
    setState(() => _jobId = null);
  }

  @override
  Widget build(BuildContext context) {
    final jobId = _jobId;
    if (jobId == null) return widget.child;
    final other = ref.watch(
      jobLinkBelongsToOtherAccountProvider((jobId: jobId, uid: widget.uid)),
    );
    if (other.isLoading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (other.valueOrNull != true) {
      // Decided for good: a later check must not remount the open screens.
      _jobId = null;
      return widget.child;
    }
    final label = widget.accountLabel?.trim() ?? '';
    return _JobLinkMessage(
      title: 'Bu iş başka bir hesabınızda',
      body:
          '${label.isEmpty ? '' : 'Şu an açık olan hesap: $label\n\n'}'
          'Talebi açarken kullandığınız telefon numarasıyla girin. Bu '
          'hesaptan çıkış yapılır, hesabınız silinmez.',
      primaryLabel: 'Telefon numaramla gir',
      onPrimary: _busy ? null : _useOtherAccount,
      secondaryLabel: 'Bu hesapta kal',
      onSecondary: _busy ? null : _stay,
    );
  }
}

/// The offer link opened with nobody signed in: straight to the SMS code
/// instead of the choice between customer, usta and company.
class CustomerJobLinkLoginScreen extends StatelessWidget {
  const CustomerJobLinkLoginScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return _JobLinkMessage(
      title: 'İşinizi görmek için giriş yapın',
      body:
          'Talebi açarken kullandığınız telefon numarasıyla girin. '
          'Numaranıza SMS ile bir kod göndereceğiz.',
      primaryLabel: 'SMS koduyla giriş yap',
      onPrimary: () =>
          Navigator.of(context).push(_customerLoginRoute(phoneCode: true)),
      secondaryLabel: 'Google veya e-posta ile giriş yap',
      onSecondary: () =>
          Navigator.of(context).push(_customerLoginRoute(phoneCode: false)),
    );
  }
}

Route<void> _customerLoginRoute({required bool phoneCode}) {
  return MaterialPageRoute<void>(
    builder: (_) =>
        LoginScreen(userType: 'customer', startWithPhoneCode: phoneCode),
  );
}

class _JobLinkMessage extends StatelessWidget {
  const _JobLinkMessage({
    required this.title,
    required this.body,
    required this.primaryLabel,
    required this.onPrimary,
    required this.secondaryLabel,
    required this.onSecondary,
  });

  final String title;
  final String body;
  final String primaryLabel;
  final VoidCallback? onPrimary;
  final String secondaryLabel;
  final VoidCallback? onSecondary;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: CleanzaColors.background,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: CleanzaColors.textPrimary,
                      fontSize: 24,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    body,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: CleanzaColors.textPrimary,
                      fontSize: 16,
                      height: 1.4,
                    ),
                  ),
                  const SizedBox(height: 24),
                  FilledButton(
                    key: const Key('job_link_primary'),
                    onPressed: onPrimary,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                      minimumSize: const Size.fromHeight(52),
                    ),
                    child: Text(
                      primaryLabel,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    key: const Key('job_link_secondary'),
                    onPressed: onSecondary,
                    style: TextButton.styleFrom(
                      foregroundColor: CleanzaColors.textPrimary,
                      minimumSize: const Size.fromHeight(48),
                    ),
                    child: Text(secondaryLabel, textAlign: TextAlign.center),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
