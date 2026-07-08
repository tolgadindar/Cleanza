import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../auth/dashboard_access.dart';
import '../payment/mock_payment_policy.dart';
import '../theme/app_theme.dart';
import 'job_status_mapper.dart';
import '../payment/mock_payment_policy.dart';

enum ProviderHomeRouteDecision {
  loading,
  activeJob,
  missingActiveJob,
  normalDashboard,
}

class ProviderHomeRouteState {
  const ProviderHomeRouteState({
    required this.decision,
    this.activeJobId,
    this.job,
    this.profile,
    this.debugMessage,
  });

  final ProviderHomeRouteDecision decision;
  final String? activeJobId;
  final JobCard? job;
  final UserModel? profile;
  final String? debugMessage;
}

final providerHomeRouteProvider = Provider<ProviderHomeRouteState>((ref) {
  final access = ref.watch(providerDashboardAccessProvider);
  final profile = access.profile;
  final uid = access.userId;

  if (access.isLoading || profile == null || uid == null) {
    return const ProviderHomeRouteState(decision: ProviderHomeRouteDecision.loading);
  }

  ProviderHomeRouting.logHomeState(profile: profile, uid: uid);

  final locked = profile.isProviderLockedByActiveJob;
  final activeJobId = profile.activeJobId?.trim();

  if (!locked || activeJobId == null || activeJobId.isEmpty) {
    ProviderHomeRouting.logRouteDecision(
      decision: 'normal_dashboard',
      uid: uid,
      activeJobId: activeJobId,
      locked: locked,
    );
    return ProviderHomeRouteState(
      decision: ProviderHomeRouteDecision.normalDashboard,
      profile: profile,
    );
  }

  ProviderHomeRouting.logActiveJobLoadStarted(activeJobId);
  final jobAsync = ref.watch(jobByIdProvider(activeJobId));

  return jobAsync.when(
    data: (job) {
      ProviderHomeRouting.logActiveJobLoadResult(
        jobId: activeJobId,
        exists: job != null,
        status: job?.firestoreStatus,
        paymentStatus: job?.paymentStatus.name,
        acceptedProviderId: job?.acceptedProviderId ?? job?.providerId,
      );

      if (job == null) {
        ProviderHomeRouting.logRouteDecision(
          decision: 'missing_active_job',
          uid: uid,
          activeJobId: activeJobId,
          locked: true,
        );
        return ProviderHomeRouteState(
          decision: ProviderHomeRouteDecision.missingActiveJob,
          activeJobId: activeJobId,
          profile: profile,
          debugMessage: 'jobs/$activeJobId bulunamadı',
        );
      }

      final acceptedId = job.acceptedProviderId?.trim() ?? job.providerId?.trim();
      if (acceptedId != uid) {
        ProviderHomeRouting.logRouteDecision(
          decision: 'normal_dashboard_accepted_mismatch',
          uid: uid,
          activeJobId: activeJobId,
          locked: true,
        );
        return ProviderHomeRouteState(
          decision: ProviderHomeRouteDecision.normalDashboard,
          profile: profile,
          debugMessage: 'acceptedProviderId=$acceptedId current=$uid',
        );
      }

      ProviderHomeRouting.logRouteDecision(
        decision: 'active_job',
        uid: uid,
        activeJobId: activeJobId,
        locked: true,
        jobStatus: job.firestoreStatus,
        paymentStatus: job.paymentStatus.name,
      );

      return ProviderHomeRouteState(
        decision: ProviderHomeRouteDecision.activeJob,
        activeJobId: activeJobId,
        job: job,
        profile: profile,
      );
    },
    loading: () => ProviderHomeRouteState(
      decision: ProviderHomeRouteDecision.loading,
      activeJobId: activeJobId,
      profile: profile,
    ),
    error: (error, _) {
      ProviderHomeRouting.logActiveJobLoadResult(
        jobId: activeJobId,
        exists: false,
        error: error.toString(),
      );
      return ProviderHomeRouteState(
        decision: ProviderHomeRouteDecision.missingActiveJob,
        activeJobId: activeJobId,
        profile: profile,
        debugMessage: error.toString(),
      );
    },
  );
});

class ProviderHomeRouting {
  ProviderHomeRouting._();

  static void logHomeState({required UserModel profile, required String uid}) {
    debugPrint('PROVIDER_HOME_AUTH_UID uid=$uid');
    debugPrint(
      'PROVIDER_HOME_PROVIDER_DOC email=${profile.email} '
      'isLocked=${profile.isLockedByActiveJob} activeJobId=${profile.activeJobId}',
    );
    debugPrint('PROVIDER_HOME_IS_LOCKED locked=${profile.isProviderLockedByActiveJob}');
    debugPrint('PROVIDER_HOME_ACTIVE_JOB_ID activeJobId=${profile.activeJobId}');
  }

  static void logActiveJobLoadStarted(String jobId) {
    debugPrint('PROVIDER_HOME_ACTIVE_JOB_LOAD_STARTED jobId=$jobId');
  }

  static void logActiveJobLoadResult({
    required String jobId,
    required bool exists,
    String? status,
    String? paymentStatus,
    String? acceptedProviderId,
    String? error,
  }) {
    debugPrint(
      'PROVIDER_HOME_ACTIVE_JOB_LOAD_RESULT jobId=$jobId exists=$exists '
      'status=$status paymentStatus=$paymentStatus acceptedProviderId=$acceptedProviderId '
      'error=${error ?? 'null'}',
    );
  }

  static void logRouteDecision({
    required String decision,
    required String uid,
    String? activeJobId,
    bool? locked,
    String? jobStatus,
    String? paymentStatus,
  }) {
    debugPrint(
      'PROVIDER_HOME_ROUTE_DECISION decision=$decision uid=$uid '
      'locked=$locked activeJobId=$activeJobId status=$jobStatus paymentStatus=$paymentStatus',
    );
  }

  static bool shouldBlockOpenJobs(UserModel? profile) {
    return profile?.isProviderLockedByActiveJob == true &&
        (profile?.activeJobId?.trim().isNotEmpty ?? false);
  }

  static String activeJobBannerMessage(JobCard job) {
    if (MockPaymentPolicy.isAwaitingPayment(job)) {
      return 'Ödeme bekleniyor. Ödeme tamamlanınca iş akışı başlayacak.';
    }
    if (MockPaymentPolicy.isPaymentReceived(job)) {
      return 'Ödeme alındı. İş akışı adımlarını tamamlayabilirsiniz.';
    }
    return JobStatusMapper.turkishLabelForJob(job);
  }
}

class ProviderHomeRoutingDebugPanel extends StatelessWidget {
  const ProviderHomeRoutingDebugPanel({
    super.key,
    required this.routeState,
  });

  final ProviderHomeRouteState routeState;

  @override
  Widget build(BuildContext context) {
    if (!kDebugMode && !MockPaymentPolicy.isLocalhostOrDebug()) {
      return const SizedBox.shrink();
    }

    final profile = routeState.profile;
    final job = routeState.job;

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.all(12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.35),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.5)),
      ),
      child: DefaultTextStyle(
        style: const TextStyle(color: AppTheme.textCream, fontSize: 11, height: 1.35),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Provider routing debug', style: TextStyle(fontWeight: FontWeight.bold)),
            Text('uid: ${profile?.uid ?? '—'}'),
            Text('email: ${profile?.email ?? '—'}'),
            Text('isLockedByActiveJob: ${profile?.isLockedByActiveJob}'),
            Text('activeJobId: ${profile?.activeJobId ?? '—'}'),
            Text('route: ${routeState.decision.name}'),
            Text('active job exists: ${job != null}'),
            if (job != null) ...[
              Text('job.status: ${job.firestoreStatus}'),
              Text('job.paymentStatus: ${job.paymentStatus.name}'),
              Text('job.acceptedProviderId: ${job.acceptedProviderId ?? job.providerId ?? '—'}'),
            ],
            if (routeState.debugMessage != null)
              Text('note: ${routeState.debugMessage}'),
          ],
        ),
      ),
    );
  }
}
