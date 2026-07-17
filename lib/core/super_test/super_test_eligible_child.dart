import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../marketplace/job_status_mapper.dart';
import 'super_test_persona_service.dart';

/// Aktif süper-test koşusundaki teklife açık uygulama child'ını çözer.
///
/// ASLA `childJobIds.first` veya rastgele ready_for_offers işi seçmez.
class SuperTestEligibleChild {
  SuperTestEligibleChild._();

  static bool isPublishedOfferReady(JobCard job) {
    final st = JobStatusMapper.normalize(job.firestoreStatus);
    final offer = job.offerStatus.trim().toLowerCase();
    final isChild =
        job.isProjectChild == true ||
        (job.parentDiscoveryJobId != null &&
            job.parentDiscoveryJobId!.trim().isNotEmpty);
    if (!isChild) return false;
    if (job.visibleToNormalProviders != true) return false;
    if (job.customerApprovedForPublishing != true) return false;
    if (offer != JobOfferStatus.waitingOffers) return false;
    return st == JobStatusValue.readyForOffers ||
        st == 'open' ||
        st == JobStatusValue.waitingOffers;
  }

  static bool belongsToActiveRun(JobCard job, {String? runId}) {
    final active = (runId ?? SuperTestSession.activeSuperTestRunId)?.trim();
    if (active == null || active.isEmpty) return false;
    if (job.isTestData != true) return false;
    final jobRun = job.testRunId?.trim();
    return jobRun != null && jobRun.isNotEmpty && jobRun == active;
  }

  /// Öncelik: yayınlanmış + run eşleşmeli child.
  static JobCard? pickFromChildren(
    Iterable<JobCard> children, {
    String? runId,
    String? parentJobId,
  }) {
    final active = (runId ?? SuperTestSession.activeSuperTestRunId)?.trim();
    final parent = (parentJobId ?? SuperTestSession.activeSuperTestParentJobId)
        ?.trim();
    JobCard? best;
    for (final c in children) {
      if (parent != null &&
          parent.isNotEmpty &&
          c.parentDiscoveryJobId != null &&
          c.parentDiscoveryJobId!.trim().isNotEmpty &&
          c.parentDiscoveryJobId!.trim() != parent) {
        continue;
      }
      if (!isPublishedOfferReady(c)) continue;
      if (active != null && active.isNotEmpty) {
        if (!belongsToActiveRun(c, runId: active)) continue;
      }
      best = c;
      break;
    }
    return best;
  }

  /// Firestore'dan aktif koşunun eligible child ID'sini çözer.
  static Future<String?> resolveId({
    FirebaseFirestore? db,
    String? runId,
    String? parentJobId,
  }) async {
    final firestore = db ?? FirebaseFirestore.instance;
    final activeRun = (runId ?? SuperTestSession.activeSuperTestRunId)?.trim();
    var parent = (parentJobId ?? SuperTestSession.activeSuperTestParentJobId)
        ?.trim();

    if ((parent == null || parent.isEmpty) &&
        activeRun != null &&
        activeRun.isNotEmpty) {
      final runSnap = await firestore
          .collection('testRuns')
          .doc(activeRun)
          .get();
      parent = runSnap.data()?['parentJobId']?.toString().trim();
      if (parent != null && parent.isNotEmpty) {
        SuperTestSession.activeSuperTestParentJobId = parent;
      }
    }
    if (parent == null || parent.isEmpty) return null;

    final snap = await firestore
        .collection('jobs')
        .where('parentDiscoveryJobId', isEqualTo: parent)
        .get();

    final children = snap.docs.map((d) {
      final m = Map<String, dynamic>.from(d.data());
      m['id'] = d.id;
      return JobCard.fromMap(m);
    }).toList();

    // 1) Run + yayın eşleşmesi
    var picked = pickFromChildren(
      children,
      runId: activeRun,
      parentJobId: parent,
    );

    // 2) Parent testRunId ile damgalı ama child henüz eksik — yine parent'a bağlı yayınlı child
    if (picked == null && activeRun != null && activeRun.isNotEmpty) {
      for (final c in children) {
        if (!isPublishedOfferReady(c)) continue;
        if (c.parentDiscoveryJobId?.trim() != parent) continue;
        picked = c;
        break;
      }
    }

    if (picked == null) {
      debugPrint(
        'SUPER_TEST_ELIGIBLE_CHILD_NOT_FOUND parent=$parent run=$activeRun '
        'childCount=${children.length}',
      );
      return null;
    }

    SuperTestSession.activeSuperTestChildJobId = picked.id;
    debugPrint(
      'SUPER_TEST_ELIGIBLE_CHILD_RESOLVED child=${picked.id} '
      'testRunId=${picked.testRunId} parent=${picked.parentDiscoveryJobId}',
    );
    return picked.id;
  }

  /// Session'daki child ID yalnızca doğrulanmış eligible ise kullanılır.
  static Future<bool> sessionChildIsValidEligible({
    FirebaseFirestore? db,
  }) async {
    final id = SuperTestSession.activeSuperTestChildJobId?.trim();
    if (id == null || id.isEmpty) return false;
    final firestore = db ?? FirebaseFirestore.instance;
    final snap = await firestore.collection('jobs').doc(id).get();
    if (!snap.exists) return false;
    final job = JobCard.fromMap({'id': snap.id, ...snap.data()!});
    if (!isPublishedOfferReady(job)) return false;
    final run = SuperTestSession.activeSuperTestRunId?.trim();
    if (run != null && run.isNotEmpty) {
      // Damgalı child tercih; damgasız ama doğru parent'a bağlı yayınlı child
      // onarım öncesi geçici olarak kabul (routing doğru ID'ye gitsin).
      if (belongsToActiveRun(job, runId: run)) return true;
      final parent = SuperTestSession.activeSuperTestParentJobId?.trim();
      return parent != null &&
          parent.isNotEmpty &&
          job.parentDiscoveryJobId?.trim() == parent;
    }
    return job.parentDiscoveryJobId != null &&
        job.parentDiscoveryJobId!.trim().isNotEmpty;
  }
}
