import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../marketplace/discovery_open_request_helper.dart';
import '../marketplace/job_status_mapper.dart';
import '../payment/mock_payment_policy.dart';
import 'super_test_gate.dart';
import 'super_test_persona_service.dart';
import 'super_test_stage.dart';

/// Test-only aşama onarımı / kısmi temizlik.
class SuperTestStageService {
  SuperTestStageService({
    FirebaseFirestore? firestore,
    FirebaseFunctions? functions,
  }) : _db = firestore ?? FirebaseFirestore.instance,
       _functions =
           functions ?? FirebaseFunctions.instanceFor(region: 'us-central1');

  final FirebaseFirestore _db;
  final FirebaseFunctions _functions;

  bool _allowed(UserModel? user, JobCard? parent) {
    if (!MockPaymentPolicy.isLocalhostOrDebug()) return false;
    if (!SuperTestGate.isEligibleUser(user)) return false;
    if (user?.isSuperTestAccount != true &&
        !SuperTestGate.isEligibleUser(user)) {
      return false;
    }
    if (parent == null) return true;
    if (parent.isTestData != true) return false;
    final run = SuperTestSession.activeSuperTestRunId?.trim();
    if (run == null || run.isEmpty) return false;
    return parent.testRunId == run;
  }

  Future<Map<String, dynamic>> repairCurrentStage({
    required UserModel user,
    required SuperTestFlowStage stage,
    required JobCard? parent,
    required List<JobCard> children,
  }) async {
    if (!_allowed(user, parent)) {
      throw Exception(
        'Bu onarım yalnızca süper test + localhost için geçerlidir',
      );
    }
    final parentId = parent?.id ?? SuperTestSession.activeSuperTestParentJobId;
    if (parentId == null || parentId.isEmpty) {
      throw Exception('Aktif parent job yok');
    }

    debugPrint(
      'SUPER_TEST_STAGE_REPAIR stage=${stage.name} parent=$parentId '
      'runId=${SuperTestSession.activeSuperTestRunId}',
    );

    switch (stage) {
      case SuperTestFlowStage.discoveryRequest:
      case SuperTestFlowStage.operatorRequest:
        final res = await _functions
            .httpsCallable('repairStuckDiscoveryJobs')
            .call({'jobId': parentId});
        return _asMap(
          res.data,
          fallback: {'ok': true, 'action': 'repairStuckDiscoveryJobs'},
        );

      case SuperTestFlowStage.operatorSelection:
      case SuperTestFlowStage.discoveryPayment:
      case SuperTestFlowStage.activeDiscovery:
        // Sayaç / görünürlük — production repair; istek uydurma yok.
        final res = await _functions
            .httpsCallable('repairStuckDiscoveryJobs')
            .call({'jobId': parentId});
        return _asMap(
          res.data,
          fallback: {'ok': true, 'action': 'repairStuckDiscoveryJobs'},
        );

      case SuperTestFlowStage.discoveryReport:
      case SuperTestFlowStage.executionModel:
        if (parent?.discoveryReport == null) {
          return {
            'ok': false,
            'action': 'none',
            'message': 'Rapor yok; operatör rapor göndermeden oluşturulamaz',
          };
        }
        final res = await _functions
            .httpsCallable('regenerateWorkPlanDrafts')
            .call({'parentJobId': parentId});
        return _asMap(
          res.data,
          fallback: {'ok': true, 'action': 'regenerateWorkPlanDrafts'},
        );

      case SuperTestFlowStage.firstJobApproval:
      case SuperTestFlowStage.providerOffer:
        final res = await _functions
            .httpsCallable('repairStuckImplementationWorkplan')
            .call({'parentJobId': parentId});
        return _asMap(
          res.data,
          fallback: {'ok': true, 'action': 'repairStuckImplementationWorkplan'},
        );

      case SuperTestFlowStage.nextJob:
        final completed = children.where(
          (c) =>
              JobStatusMapper.normalize(c.firestoreStatus) ==
              JobStatusValue.completed,
        );
        if (completed.isEmpty) {
          return {
            'ok': false,
            'message': 'Tamamlanmış alt iş yok; unlock atlanıyor',
          };
        }
        final res = await _functions
            .httpsCallable('unlockDependentChildJobs')
            .call({'jobId': completed.first.id});
        return _asMap(
          res.data,
          fallback: {'ok': true, 'action': 'unlockDependentChildJobs'},
        );

      case SuperTestFlowStage.jobPayment:
      case SuperTestFlowStage.providerWork:
      case SuperTestFlowStage.otp:
      case SuperTestFlowStage.projectClose:
        return {
          'ok': false,
          'message':
              'Bu aşama otomatik uydurma yapılmadan onarılamaz; mevcut aksiyonu tekrarlayın',
        };
    }
  }

  // ignore: unused_element — reserved for stage repair visibility path
  Future<Map<String, dynamic>> _repairProviderVisibility(
    List<JobCard> children,
  ) async {
    var fixed = 0;
    for (final c in children) {
      if (c.isTestData != true) continue;
      if (c.testRunId != SuperTestSession.activeSuperTestRunId) continue;
      final st = JobStatusMapper.normalize(c.firestoreStatus);
      if (st != JobStatusValue.readyForOffers &&
          st != JobStatusValue.waitingOffers) {
        continue;
      }
      if (c.visibleToNormalProviders && c.customerApprovedForPublishing) {
        continue;
      }
      debugPrint('SUPER_TEST_DIRECT_REPAIR_VISIBILITY child=${c.id}');
      await _db.collection('jobs').doc(c.id).update({
        'visibleToNormalProviders': true,
        'customerApprovedForPublishing': true,
        'status': 'ready_for_offers',
        'offerStatus': 'waiting_offers',
        'updatedAt': FieldValue.serverTimestamp(),
      });
      fixed += 1;
    }
    // Parent discovery visibility (open request)
    final parentId = SuperTestSession.activeSuperTestParentJobId;
    if (parentId != null) {
      final snap = await _db.collection('jobs').doc(parentId).get();
      if (snap.exists) {
        final data = snap.data()!;
        if (data['isTestData'] == true &&
            DiscoveryOpenRequestHelper.isOpenForOperatorRequests(
                  JobCard.fromMap({...data, 'id': snap.id}),
                ) ==
                false &&
            (data['status']?.toString() == 'discovery_request_open')) {
          debugPrint('SUPER_TEST_DIRECT_REPAIR_DISCOVERY_VIS parent=$parentId');
          await snap.reference.update({
            ...DiscoveryOpenRequestHelper.canonicalOpenFields(),
            'updatedAt': FieldValue.serverTimestamp(),
          });
          fixed += 1;
        }
      }
    }
    return {'ok': true, 'action': 'repairVisibility', 'fixedCount': fixed};
  }

  Future<Map<String, dynamic>> clearCurrentStageData({
    required UserModel user,
    required SuperTestFlowStage stage,
    required JobCard? parent,
    required List<JobCard> children,
  }) async {
    if (!_allowed(user, parent)) {
      throw Exception('Kısmi temizlik yalnızca süper test + localhost için');
    }
    final parentId = parent?.id;
    if (parentId == null) throw Exception('Parent job yok');
    final runId = SuperTestSession.activeSuperTestRunId!;
    var deleted = 0;

    debugPrint(
      'SUPER_TEST_STAGE_PARTIAL_CLEAR stage=${stage.name} parent=$parentId',
    );

    switch (stage) {
      case SuperTestFlowStage.operatorRequest:
      case SuperTestFlowStage.operatorSelection:
        final reqs = await _db
            .collection('jobs')
            .doc(parentId)
            .collection('discoveryOperatorRequests')
            .get();
        for (final d in reqs.docs) {
          await d.reference.delete();
          deleted += 1;
        }
        final notes = await _db
            .collection('notifications')
            .where('testRunId', isEqualTo: runId)
            .limit(50)
            .get();
        for (final d in notes.docs) {
          final t = d.data()['type']?.toString() ?? '';
          if (t.contains('discovery') || t.contains('operator')) {
            await d.reference.delete();
            deleted += 1;
          }
        }
        await _db.collection('jobs').doc(parentId).update({
          'selectedDiscoveryOperatorId': FieldValue.delete(),
          'selectedDiscoveryOperatorName': FieldValue.delete(),
          'discoveryOperatorRequestCount': 0,
          'updatedAt': FieldValue.serverTimestamp(),
        });
        break;

      case SuperTestFlowStage.providerOffer:
        for (final c in children) {
          if (c.isTestData != true || c.testRunId != runId) continue;
          final offers = await _db
              .collection('offers')
              .where('jobId', isEqualTo: c.id)
              .get();
          for (final o in offers.docs) {
            final data = o.data();
            if (data['isTestData'] == true || data['testRunId'] == runId) {
              await o.reference.delete();
              deleted += 1;
            }
          }
          await _db.collection('jobs').doc(c.id).update({
            'offerCount': 0,
            'updatedAt': FieldValue.serverTimestamp(),
          });
        }
        break;

      case SuperTestFlowStage.jobPayment:
      case SuperTestFlowStage.discoveryPayment:
        final targetIds = <String>[
          if (stage == SuperTestFlowStage.discoveryPayment) parentId,
          ...children.where((c) => c.testRunId == runId).map((c) => c.id),
        ];
        for (final id in targetIds) {
          await _db.collection('jobs').doc(id).update({
            'paymentStatus': 'not_started',
            'isMockPayment': true,
            'mockPaymentConfirmedAt': FieldValue.delete(),
            'updatedAt': FieldValue.serverTimestamp(),
          });
          deleted += 1;
        }
        break;

      default:
        return {
          'ok': false,
          'message':
              'Bu aşamada kısmi temizlik tanımlı değil. Parent proje korunur.',
        };
    }

    return {'ok': true, 'deletedCount': deleted, 'stage': stage.name};
  }

  Map<String, dynamic> _asMap(
    dynamic data, {
    required Map<String, dynamic> fallback,
  }) {
    if (data is Map) return Map<String, dynamic>.from(data);
    return fallback;
  }
}
