import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

import '../core/discovery/discovery_inspection_state.dart';
import '../core/marketplace/discovery_flow_constants.dart';
import '../core/services/service_catalog.dart';
import '../core/services/workplan_generator.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';

/// Saha Keşif Operatörü iş akışı — kabul isteği, seçim, ödeme, rapor, iş planı.
class DiscoveryFlowService {
  DiscoveryFlowService({
    FirebaseFirestore? firestore,
    FirebaseFunctions? functions,
  }) : _firestore = firestore ?? FirebaseFirestore.instance,
       _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFirestore _firestore;
  final FirebaseFunctions _functions;

  static bool isDiscoveryJob(JobCard job) =>
      job.requiresDiscovery || job.discoveryRequired;

  static bool isDiscoveryOffer(Map<String, dynamic> offer) =>
      offer['offerType'] == DiscoveryFlowConstants.offerTypeDiscovery ||
      offer['providerRole'] == DiscoveryFlowConstants.providerRoleDiscovery ||
      offer['providerRole'] == DiscoveryFlowConstants.roleDiscoveryOperator;

  /// Keşif talebi açık mı (operatör kabul isteği gönderebilir).
  static bool isDiscoveryRequestOpen(JobCard job) =>
      job.firestoreStatus == DiscoveryFlowConstants.statusDiscoveryRequestOpen;

  /// Ödeme yalnızca operatör seçildikten sonra.
  static bool canPayDiscovery(JobCard job) {
    final selected = job.selectedDiscoveryOperatorId?.trim();
    return selected != null &&
        selected.isNotEmpty &&
        job.firestoreStatus ==
            DiscoveryFlowConstants.statusDiscoveryPaymentPending;
  }

  Stream<List<Map<String, dynamic>>> watchOperatorRequests(String jobId) {
    return _firestore
        .collection('jobs')
        .doc(jobId)
        .collection('discoveryOperatorRequests')
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map(
          (snap) => snap.docs.map((d) => {'id': d.id, ...d.data()}).toList(),
        );
  }

  Future<bool> hasOperatorRequest(String jobId, String operatorId) async {
    final doc = await _firestore
        .collection('jobs')
        .doc(jobId)
        .collection('discoveryOperatorRequests')
        .doc(operatorId)
        .get();
    if (!doc.exists) return false;
    final status = doc.data()?['status']?.toString() ?? '';
    return status == 'pending_customer_selection' ||
        status == 'selected_pending_payment' ||
        status == 'accepted_paid_assigned';
  }

  /// Operatör kabul isteği gönderir (fiyat/teklif değildir).
  Future<void> submitOperatorRequest({
    required String jobId,
    required UserModel operator,
  }) async {
    if (!operator.isDiscoveryOperatorRole) {
      throw Exception('Bu işlem yalnızca Saha Keşif Operatörü içindir');
    }
    debugPrint(
      'DISCOVERY_OPERATOR_REQUEST_STARTED jobId=$jobId operatorId=${operator.uid}',
    );
    await _call('submitDiscoveryOperatorRequest', {'jobId': jobId});
  }

  /// Geriye dönük uyum: eski Müsaitim butonu aynı callable'ı çağırır.
  Future<void> signalAvailability({
    required String jobId,
    required UserModel operator,
    FirebaseFunctions? functions,
  }) async {
    await submitOperatorRequest(jobId: jobId, operator: operator);
  }

  /// Müşteri keşif operatörünü seçer.
  Future<void> selectOperator({
    required String jobId,
    required String operatorId,
  }) async {
    debugPrint(
      'DISCOVERY_OPERATOR_SELECT_STARTED jobId=$jobId operatorId=$operatorId',
    );
    await _call('selectDiscoveryOperator', {
      'jobId': jobId,
      'operatorId': operatorId,
    });
  }

  /// Keşif iş akışı adımını ilerletir.
  Future<void> advanceWorkflow({
    required String jobId,
    required String step,
    Map<String, dynamic>? formData,
    Map<String, dynamic>? measurements,
  }) async {
    await _call('advanceDiscoveryWorkflow', {
      'jobId': jobId,
      'step': step,
      if (formData != null) 'formData': formData,
      if (measurements != null) 'measurements': measurements,
    });
  }

  Future<void> submitDiscoveryOffer({
    required String jobId,
    required UserModel provider,
    required double providerAmount,
    String? note,
  }) async {
    debugPrint(
      'DISCOVERY_OFFER_BLOCKED jobId=$jobId operatorId=${provider.uid}',
    );
    throw Exception(DiscoveryFlowConstants.offerNotAllowedMessage);
  }

  Future<void> startDiscoveryInspection({
    required String jobId,
    required String operatorId,
  }) async {
    await advanceWorkflow(jobId: jobId, step: 'started');
  }

  /// Phase 04 — operator departs toward discovery address.
  Future<void> departToDiscovery({required String jobId}) async {
    await advanceWorkflow(jobId: jobId, step: 'on_the_way');
  }

  /// Phase 04 — operator arrives at site.
  Future<void> arriveAtDiscovery({required String jobId}) async {
    await advanceWorkflow(jobId: jobId, step: 'arrived');
  }

  /// Execute resolver primary key for discovery operator lifecycle.
  Future<void> executeOperatorDirective({
    required String jobId,
    required String actionKey,
  }) async {
    switch (actionKey) {
      case 'discovery_depart':
        await departToDiscovery(jobId: jobId);
        return;
      case 'discovery_arrive':
        await arriveAtDiscovery(jobId: jobId);
        return;
      case 'discovery_start_inspection':
        await startDiscoveryInspection(jobId: jobId, operatorId: '');
        return;
      default:
        throw Exception('Desteklenmeyen keşif adımı: $actionKey');
    }
  }

  Future<DiscoveryInspectionState?> loadInspectionDraft(String jobId) async {
    final snap = await _firestore.collection('jobs').doc(jobId).get();
    final data = snap.data();
    if (data == null) return null;
    final draft = data['discoveryDraft'] ?? data['discoveryReportDraft'];
    if (draft is Map) {
      return DiscoveryInspectionState.fromDraft(
        Map<String, dynamic>.from(draft),
      );
    }
    return null;
  }

  Future<void> saveDiscoveryReportDraft({
    required String jobId,
    required String operatorId,
    required Map<String, dynamic> draft,
  }) async {
    debugPrint('DISCOVERY_REPORT_SAVED jobId=$jobId operatorId=$operatorId');
    await advanceWorkflow(jobId: jobId, step: 'forms_saved', formData: draft);
  }

  /// Rapor gönder + otomatik iş planı ve alt işler (sunucu tarafı).
  Future<List<String>> submitDiscoveryReport({
    required String jobId,
    required UserModel provider,
    required Map<String, dynamic> report,
  }) async {
    debugPrint(
      'DISCOVERY_REPORT_SUBMITTED jobId=$jobId operatorId=${provider.uid}',
    );
    final result = await _call('submitDiscoveryReportWithWorkplan', {
      'jobId': jobId,
      'report': report,
    });
    final data = result.data;
    if (data is Map) {
      final ids = data['childJobIds'];
      if (ids is List) return ids.map((e) => e.toString()).toList();
    }
    return const [];
  }

  /// Müşteri çalışma modeli seçimi (adım adım / ekip).
  Future<void> selectCustomerExecutionModel({
    required String parentJobId,
    required String model,
    bool waitlistOnly = false,
  }) async {
    await _call('selectCustomerExecutionModel', {
      'parentJobId': parentJobId,
      'model': model,
      'waitlistOnly': waitlistOnly,
    });
  }

  /// Test-only: ilk iş kartını hazırla.
  Future<Map<String, dynamic>> prepareFirstWorkPlanJobs({
    required String parentJobId,
  }) async {
    final result = await _call('prepareFirstWorkPlanJobs', {
      'parentJobId': parentJobId,
    });
    if (result.data is Map) {
      return Map<String, dynamic>.from(result.data as Map);
    }
    return {'ok': true, 'parentJobId': parentJobId};
  }

  /// Test-only: proje iş kalemlerini kanonik kataloğa eşleştir.
  Future<Map<String, dynamic>> mapProjectTradesToCatalog({
    required String parentJobId,
  }) async {
    final result = await _call('mapProjectTradesToCatalog', {
      'parentJobId': parentJobId,
    });
    if (result.data is Map) {
      return Map<String, dynamic>.from(result.data as Map);
    }
    return {'ok': true, 'parentJobId': parentJobId};
  }

  /// Kategori/servis/trade için eşleşen sağlayıcı sayısı (yaklaşık).
  Future<int> countMatchingProvidersForChild(JobCard child) async {
    final tradeId = child.requiredTradeId?.trim();
    final serviceId = child.serviceId?.trim();
    final categoryId = child.categoryId?.trim();
    if ((tradeId == null || tradeId.isEmpty) &&
        (serviceId == null || serviceId.isEmpty) &&
        (categoryId == null || categoryId.isEmpty)) {
      return 0;
    }
    try {
      final snap = await _firestore
          .collection('users')
          .where('isProvider', isEqualTo: true)
          .limit(100)
          .get();
      var count = 0;
      for (final doc in snap.docs) {
        final d = doc.data();
        final trades = (d['tradeIds'] as List?)?.map((e) => e.toString()) ?? [];
        final services =
            (d['serviceIds'] as List?)?.map((e) => e.toString()) ?? [];
        final cats =
            (d['categoryIds'] as List?)?.map((e) => e.toString()) ?? [];
        if (tradeId != null && tradeId.isNotEmpty && trades.contains(tradeId)) {
          count++;
          continue;
        }
        if (serviceId != null &&
            serviceId.isNotEmpty &&
            services.contains(serviceId)) {
          count++;
          continue;
        }
        if (categoryId != null &&
            categoryId.isNotEmpty &&
            cats.contains(categoryId)) {
          count++;
        }
      }
      return count;
    } catch (e) {
      debugPrint('DISCOVERY_FLOW_SERVICE_COUNT_FAILED error=$e');
      return 0;
    }
  }

  /// Müşteri onaylı alt işleri teklif almaya açar.
  Future<List<String>> approveWorkPlanJobsForPublishing({
    required String parentJobId,
    required List<String> childJobIds,
  }) async {
    final result = await _call('approveWorkPlanJobsForPublishing', {
      'parentJobId': parentJobId,
      'childJobIds': childJobIds,
    });
    final data = result.data;
    if (data is Map && data['published'] is List) {
      return (data['published'] as List).map((e) => e.toString()).toList();
    }
    return childJobIds;
  }

  Future<void> approveChildJobScope({required String childJobId}) async {
    await _call('approveChildJobScope', {'childJobId': childJobId});
  }

  Future<Map<String, dynamic>> repairCustomerProjectFlow({
    required String parentJobId,
  }) async {
    final result = await _call('repairCustomerProjectFlow', {
      'parentJobId': parentJobId,
    });
    final data = result.data;
    if (data is Map) return Map<String, dynamic>.from(data);
    return {'ok': true};
  }

  /// Müşteri iş planı düzeltme talebi.
  Future<void> requestWorkPlanRevision({
    required String parentJobId,
    required String reason,
    String note = '',
  }) async {
    await _call('requestWorkPlanRevision', {
      'parentJobId': parentJobId,
      'reason': reason,
      'note': note,
    });
  }

  /// Rapor var ama alt iş yoksa taslakları yeniden oluştur.
  Future<List<String>> regenerateWorkPlanDrafts({
    required String parentJobId,
  }) async {
    final result = await _call('regenerateWorkPlanDrafts', {
      'parentJobId': parentJobId,
    });
    final data = result.data;
    if (data is Map && data['childJobIds'] is List) {
      return (data['childJobIds'] as List).map((e) => e.toString()).toList();
    }
    return const [];
  }

  Stream<List<JobCard>> watchChildJobs(String parentJobId) {
    return _firestore
        .collection('jobs')
        .where('parentDiscoveryJobId', isEqualTo: parentJobId)
        .snapshots()
        .map((snap) {
          final jobs = snap.docs
              .map((d) => JobCard.fromMap({'id': d.id, ...d.data()}))
              .toList();
          jobs.sort((a, b) {
            final pa = a.phaseIndex ?? 99;
            final pb = b.phaseIndex ?? 99;
            if (pa != pb) return pa.compareTo(pb);
            return (a.sequenceIndex ?? 99).compareTo(b.sequenceIndex ?? 99);
          });
          return jobs;
        });
  }

  /// Admin manuel dönüştürme (yedek yol).
  Future<List<String>> convertReportToNormalJobs({
    required JobCard discoveryJob,
    required List<Map<String, dynamic>> trades,
    required String adminId,
  }) async {
    debugPrint(
      'DISCOVERY_CONVERSION_STARTED jobId=${discoveryJob.id} trades=${trades.length}',
    );
    final createdIds = <String>[];
    final batch = _firestore.batch();

    final excludedOperatorId =
        discoveryJob.discoveryOperatorId ??
        (discoveryJob.discoveryReport?['operatorId']?.toString());

    final parentService = ServiceCatalog.resolve(
      serviceId: discoveryJob.serviceId,
      serviceName: discoveryJob.serviceName,
      categoryId: discoveryJob.categoryId,
      categoryName: discoveryJob.category,
    );
    final family = parentService?.family ?? ServiceFamily.renovationProject;
    final tradeKeys = <String>[];
    for (final trade in trades) {
      final key = trade['tradeKey']?.toString();
      if (key != null && key.isNotEmpty) tradeKeys.add(key);
    }
    final workPlan = tradeKeys.isNotEmpty
        ? WorkPlanGenerator.generate(
            family: family,
            selectedTrades: tradeKeys,
            report: discoveryJob.discoveryReport,
          )
        : null;
    final draftByTrade = <String, ChildJobDraft>{
      for (final d in workPlan?.childJobDrafts ?? const <ChildJobDraft>[])
        d.tradeKey: d,
    };

    if (discoveryJob.isTestData == true &&
        (discoveryJob.testRunId?.trim().isEmpty ?? true)) {
      throw Exception(
        'Test ana işinde testRunId yok — bozuk alt iş oluşturulamaz.',
      );
    }
    final inheritedTestRunId = discoveryJob.testRunId?.trim();
    final inheritedCustomerKey =
        (discoveryJob.customerActorKey?.trim().isNotEmpty == true)
        ? discoveryJob.customerActorKey!.trim()
        : 'supertest:customer';

    for (final trade in trades) {
      final category = trade['categoryName']?.toString() ?? 'Genel';
      final serviceName = trade['serviceName']?.toString() ?? category;
      final tradeKey = trade['tradeKey']?.toString();
      final draft = tradeKey != null ? draftByTrade[tradeKey] : null;
      final ref = _firestore.collection('jobs').doc();
      final opensImmediately = draft?.opensImmediately ?? true;
      batch.set(ref, {
        'customerId': discoveryJob.customerId,
        'customerName': discoveryJob.customerName,
        'title': '$category — Keşif sonrası iş',
        'description':
            trade['description']?.toString() ??
            draft?.description ??
            discoveryJob.description,
        'category': category,
        'categoryName': category,
        'serviceName': serviceName,
        'serviceType': serviceName,
        'city': discoveryJob.city,
        'district': discoveryJob.district,
        'neighborhood': discoveryJob.neighborhood,
        'status': 'draft_waiting_customer_approval',
        'offerStatus': 'not_published',
        'paymentStatus': 'not_started',
        'requiresDiscovery': false,
        'discoveryRequired': false,
        'visibleToNormalProviders': false,
        'visibleToDiscoveryProviders': false,
        'visibleToDiscoveryOperators': false,
        'parentDiscoveryJobId': discoveryJob.id,
        'projectId': discoveryJob.id,
        'createdFromDiscoveryReport': true,
        'isDraftFromDiscovery': true,
        'isProjectChild': true,
        'customerApprovedForPublishing': false,
        'readyForCustomerApproval': opensImmediately,
        if (discoveryJob.isTestData == true) ...{
          'isTestData': true,
          'testRunId': inheritedTestRunId,
          'customerActorKey': inheritedCustomerKey,
        },
        if (draft != null) ...{
          'phaseIndex': draft.phaseIndex,
          'sequenceIndex': draft.sequenceIndex,
          'canStartInParallel': draft.canStartInParallel,
          'dependsOnPhaseIndex': draft.dependsOnPhaseIndex,
          'requiredTrade': draft.requiredTrade,
        },
        if (excludedOperatorId != null && excludedOperatorId.isNotEmpty)
          'excludedProviderIds': [excludedOperatorId],
        if (excludedOperatorId != null && excludedOperatorId.isNotEmpty)
          'discoveryOperatorId': excludedOperatorId,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });
      createdIds.add(ref.id);
    }

    batch.update(_firestore.collection('jobs').doc(discoveryJob.id), {
      'status': 'workplan_waiting_customer_approval',
      'discoveryStatus': 'report_submitted_workplan_ready',
      'workPlanStatus': 'waiting_customer_approval',
      'customerActionRequired': true,
      'customerActionType': 'approve_first_workplan_jobs',
      'childJobIds': createdIds,
      'updatedAt': FieldValue.serverTimestamp(),
    });

    await batch.commit();
    return createdIds;
  }

  Future<HttpsCallableResult<dynamic>> _call(
    String name,
    Map<String, dynamic> data,
  ) async {
    try {
      return await _functions.httpsCallable(name).call(data);
    } on FirebaseFunctionsException catch (e) {
      debugPrint(
        'DISCOVERY_CALLABLE_FAILED $name code=${e.code} message=${e.message}',
      );
      final detailCode = e.details is Map
          ? (e.details as Map)['code']?.toString()
          : null;
      if (detailCode == 'DISCOVERY_STEP_OUT_OF_ORDER' ||
          (e.message ?? '').contains('henüz kullanılamıyor')) {
        throw Exception(
          'Bu adım henüz kullanılamıyor. Önce mevcut adımı tamamlayın.',
        );
      }
      throw Exception(e.message ?? 'Keşif işlemi tamamlanamadı');
    }
  }
}

extension DiscoveryProviderRole on UserModel {
  bool get isDiscoveryProviderRole => isDiscoveryOperatorRole;
}
