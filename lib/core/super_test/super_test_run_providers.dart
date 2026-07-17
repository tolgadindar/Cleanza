import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/job_card.dart';
import 'super_test_eligible_child.dart';
import 'super_test_persona_service.dart';
import 'super_test_stage.dart';

/// Kullanıcı doc'taki aktif runId (realtime).
final superTestActiveRunIdProvider = Provider<String?>((ref) {
  final user = ref.watch(currentUserModelProvider).valueOrNull;
  final fromUser = user?.activeSuperTestRunId?.trim();
  if (fromUser != null && fromUser.isNotEmpty) {
    SuperTestSession.activeSuperTestRunId = fromUser;
    final parent = user?.activeSuperTestParentJobId?.trim();
    if (parent != null && parent.isNotEmpty) {
      SuperTestSession.activeSuperTestParentJobId = parent;
    }
    return fromUser;
  }
  final local = SuperTestSession.activeSuperTestRunId?.trim();
  return (local != null && local.isNotEmpty) ? local : null;
});

/// testRuns/{id} canlı doküman.
final superTestRunDocProvider =
    StreamProvider.autoDispose<Map<String, dynamic>?>((ref) {
      final runId = ref.watch(superTestActiveRunIdProvider);
      if (runId == null || runId.isEmpty) {
        return Stream.value(null);
      }
      return FirebaseFirestore.instance
          .collection('testRuns')
          .doc(runId)
          .snapshots()
          .map((snap) {
            if (!snap.exists) return null;
            final data = Map<String, dynamic>.from(snap.data()!);
            data['id'] = snap.id;
            SuperTestSession.activeSuperTestRunId = snap.id;
            SuperTestSession.activeSuperTestScenario =
                data['scenarioName']?.toString() ??
                data['scenarioType']?.toString();
            SuperTestSession.activeSuperTestStep = data['currentStepId']
                ?.toString();
            SuperTestSession.expectedPersona = data['currentExpectedRole']
                ?.toString();
            SuperTestSession.expectedAction = data['currentExpectedAction']
                ?.toString();
            final parentId = data['parentJobId']?.toString();
            if (parentId != null && parentId.isNotEmpty) {
              SuperTestSession.activeSuperTestParentJobId = parentId;
            }
            // childJobIds.first ASLA eligible sayılmaz — ayrı resolver kullan.
            final eligibleFromRun = data['eligibleChildJobId']
                ?.toString()
                .trim();
            if (eligibleFromRun != null && eligibleFromRun.isNotEmpty) {
              SuperTestSession.activeSuperTestChildJobId = eligibleFromRun;
            }
            return data;
          });
    });

final superTestParentJobIdProvider = Provider<String?>((ref) {
  final run = ref.watch(superTestRunDocProvider).valueOrNull;
  final fromRun = run?['parentJobId']?.toString().trim();
  if (fromRun != null && fromRun.isNotEmpty) return fromRun;
  final user = ref.watch(currentUserModelProvider).valueOrNull;
  final fromUser = user?.activeSuperTestParentJobId?.trim();
  if (fromUser != null && fromUser.isNotEmpty) return fromUser;
  final local = SuperTestSession.activeSuperTestParentJobId?.trim();
  return (local != null && local.isNotEmpty) ? local : null;
});

final superTestParentJobProvider = Provider.autoDispose<AsyncValue<JobCard?>>((
  ref,
) {
  final parentId = ref.watch(superTestParentJobIdProvider);
  if (parentId == null || parentId.isEmpty) {
    return const AsyncValue.data(null);
  }
  return ref.watch(jobByIdProvider(parentId));
});

final superTestChildJobsProvider = StreamProvider.autoDispose<List<JobCard>>((
  ref,
) {
  final parentId = ref.watch(superTestParentJobIdProvider);
  if (parentId == null || parentId.isEmpty) {
    return Stream.value(const []);
  }
  return FirebaseFirestore.instance
      .collection('jobs')
      .where('parentDiscoveryJobId', isEqualTo: parentId)
      .snapshots()
      .map((snap) {
        final list = snap.docs.map((d) {
          final m = Map<String, dynamic>.from(d.data());
          m['id'] = d.id;
          return JobCard.fromMap(m);
        }).toList();
        list.sort((a, b) {
          final ap = a.phaseIndex ?? 999;
          final bp = b.phaseIndex ?? 999;
          if (ap != bp) return ap.compareTo(bp);
          return (a.sequenceIndex ?? 999).compareTo(b.sequenceIndex ?? 999);
        });
        JobCard? active = SuperTestEligibleChild.pickFromChildren(
          list,
          runId: SuperTestSession.activeSuperTestRunId,
          parentJobId: parentId,
        );
        // Damgasız ama parent'a bağlı yayınlı child (onarım öncesi).
        if (active == null) {
          for (final c in list) {
            if (SuperTestEligibleChild.isPublishedOfferReady(c) &&
                c.parentDiscoveryJobId?.trim() == parentId) {
              active = c;
              break;
            }
          }
        }
        if (active != null) {
          SuperTestSession.activeSuperTestChildJobId = active.id;
        }
        return list;
      });
});

final superTestOperatorRequestsProvider =
    StreamProvider.autoDispose<List<Map<String, dynamic>>>((ref) {
      final parentId = ref.watch(superTestParentJobIdProvider);
      if (parentId == null || parentId.isEmpty) {
        return Stream.value(const []);
      }
      return FirebaseFirestore.instance
          .collection('jobs')
          .doc(parentId)
          .collection('discoveryOperatorRequests')
          .snapshots()
          .map(
            (snap) => snap.docs
                .map((d) => {'id': d.id, ...d.data()})
                .toList(growable: false),
          );
    });

final superTestEligibleChildJobIdProvider = Provider.autoDispose<String?>((
  ref,
) {
  final children =
      ref.watch(superTestChildJobsProvider).valueOrNull ?? const <JobCard>[];
  final parentId = ref.watch(superTestParentJobIdProvider);
  final runId = ref.watch(superTestActiveRunIdProvider);
  final picked = SuperTestEligibleChild.pickFromChildren(
    children,
    runId: runId,
    parentJobId: parentId,
  );
  if (picked != null) {
    SuperTestSession.activeSuperTestChildJobId = picked.id;
    return picked.id;
  }
  // Yayınlı ama henüz damgasız child (onarım bekleyen).
  for (final c in children) {
    if (SuperTestEligibleChild.isPublishedOfferReady(c) &&
        (parentId == null || c.parentDiscoveryJobId?.trim() == parentId)) {
      SuperTestSession.activeSuperTestChildJobId = c.id;
      return c.id;
    }
  }
  return null;
});

final superTestActiveChildOffersProvider =
    StreamProvider.autoDispose<List<Map<String, dynamic>>>((ref) {
      ref.watch(superTestChildJobsProvider);
      final eligibleId = ref.watch(superTestEligibleChildJobIdProvider);
      final childId =
          eligibleId?.trim() ??
          SuperTestSession.activeSuperTestChildJobId?.trim();
      final parentId = ref.watch(superTestParentJobIdProvider);
      final jobId = (childId != null && childId.isNotEmpty)
          ? childId
          : parentId;
      if (jobId == null || jobId.isEmpty) {
        return Stream.value(const []);
      }
      return ref.watch(firestoreServiceProvider).getJobOffers(jobId);
    });

/// Canlı bağlantı durumu — run stream'e bağlı.
final superTestLiveConnectionProvider =
    Provider.autoDispose<
      ({bool connected, DateTime? lastDataAt, String? error})
    >((ref) {
      final runAsync = ref.watch(superTestRunDocProvider);
      return runAsync.when(
        data: (doc) {
          DateTime? last;
          final u = doc?['updatedAt'];
          if (u is Timestamp) last = u.toDate();
          return (connected: true, lastDataAt: last, error: null);
        },
        loading: () => (connected: true, lastDataAt: null, error: null),
        error: (e, _) =>
            (connected: false, lastDataAt: null, error: e.toString()),
      );
    });

final superTestStageTimelineProvider =
    Provider.autoDispose<List<SuperTestStageSnapshot>>((ref) {
      final parentAsync = ref.watch(superTestParentJobProvider);
      final parent = parentAsync.valueOrNull;
      final children =
          ref.watch(superTestChildJobsProvider).valueOrNull ?? const [];
      final requests =
          ref.watch(superTestOperatorRequestsProvider).valueOrNull ?? const [];
      final run = ref.watch(superTestRunDocProvider).valueOrNull;
      final hasError = run?['hasError'] == true;
      return SuperTestStageResolver.buildTimeline(
        parent: parent,
        children: children,
        operatorRequestCount: requests.length,
        hasError: hasError,
        errorDetail:
            (run?['errors'] is List && (run!['errors'] as List).isNotEmpty)
            ? (run['errors'] as List).first.toString()
            : null,
      );
    });

final superTestActiveStageProvider = Provider.autoDispose<SuperTestFlowStage>((
  ref,
) {
  final timeline = ref.watch(superTestStageTimelineProvider);
  for (final s in timeline) {
    if (s.status == SuperTestStageStatus.active ||
        s.status == SuperTestStageStatus.error) {
      return s.stage;
    }
  }
  return SuperTestFlowStage.discoveryRequest;
});
