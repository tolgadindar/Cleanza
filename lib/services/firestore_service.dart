import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';
import 'dart:async';
import 'dart:io';
import '../features/job_create/job_intake_state.dart';
import '../features/job_create/models/job_media_models.dart';
import '../features/job_create/services/job_media_limits.dart';
import '../features/job_create/services/job_media_upload_service.dart';
import '../core/locality/district_from_location.dart';
import '../core/crm/staff_authority_service.dart';
import '../core/crm/crm_staff_access.dart';
import '../core/firebase/firestore_bootstrap.dart';
import '../core/pricing/provider_settlement_schedule.dart';
import '../core/marketplace/job_marketplace_diagnostics.dart';
import '../core/marketplace/emergency_provider_matcher.dart';
import '../core/marketplace/emergency_provider_target.dart';
import '../core/marketplace/job_address_privacy.dart';
import '../core/marketplace/job_create_diagnostics.dart';
import '../core/marketplace/job_private_data.dart';
import '../core/marketplace/address_visibility_policy.dart';
import '../core/marketplace/safe_job_mapper.dart';
import '../core/marketplace/job_lifecycle.dart';
import '../core/payment/mock_payment_completion_policy.dart';
import '../core/payment/mock_payment_completion_service.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/provider_job_match_diagnostic.dart';
import '../core/marketplace/provider_job_matcher.dart';
import '../core/marketplace/category_id_registry.dart';
import '../core/marketplace/category_marketplace_rules.dart';
import '../core/marketplace/customer_job_flow_context.dart';
import '../core/marketplace/customer_job_create_failure.dart';
import '../core/marketplace/request_type.dart';
import '../core/marketplace/service_availability_response.dart';
import '../core/marketplace/service_coverage_service.dart';
import '../core/super_test/super_test_job_create_session.dart';
import '../core/super_test/super_test_persona.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../core/test_accounts/test_account_constants.dart';
import '../core/payment/accept_offer_service.dart';
import '../core/payment/mock_payment_service.dart';
import '../core/auth/provider_phone_verification_resolver.dart';
import 'notification_dispatch_service.dart';
import 'analytics_service.dart';
import 'notification_reminder_service.dart';
import '../core/services/provider_document_status.dart';
import '../core/users/public_display_name.dart';
import '../core/users/real_name_validation.dart';
import '../core/trust/trust_validation.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../models/message_model.dart';
import '../models/review_model.dart';
import '../models/staff_model.dart';

class JobCreateResult {
  const JobCreateResult({
    required this.jobId,
    required this.needsPhoneVerification,
    this.requiresDiscovery = false,
  });

  final String jobId;
  final bool needsPhoneVerification;
  final bool requiresDiscovery;
}

class AdminAccessCheckResult {
  const AdminAccessCheckResult({
    this.uid,
    this.email,
    required this.adminDocPath,
    required this.docExists,
    this.docData,
    this.rawIsActive,
    required this.isAdmin,
    this.canApproveProviders = false,
    this.firebaseProjectId,
    this.firebaseAppId,
    this.firebaseAuthDomain,
    this.firestoreErrorCode,
    this.firestoreErrorMessage,
    this.firestoreError,
  });

  final String? uid;
  final String? email;
  final String adminDocPath;
  final bool docExists;
  final Map<String, dynamic>? docData;
  final dynamic rawIsActive;
  final bool isAdmin;
  final bool canApproveProviders;
  final String? firebaseProjectId;
  final String? firebaseAppId;
  final String? firebaseAuthDomain;
  final String? firestoreErrorCode;
  final String? firestoreErrorMessage;
  final String? firestoreError;

  bool get isPermissionDenied => firestoreErrorCode == 'permission-denied';
}

class FirestoreService {
  final FirebaseFirestore _firestore;
  final FirebaseStorage _storage;

  FirestoreService({FirebaseFirestore? firestore, FirebaseStorage? storage})
    : _firestore = firestore ?? FirestoreBootstrap.productionFirestore,
      _storage = storage ?? FirebaseStorage.instance;
  static const int _listingLifetimeDays = 15;

  Timestamp _listingCutoffTimestamp() {
    final cutoff = DateTime.now().subtract(
      const Duration(days: _listingLifetimeDays),
    );
    return Timestamp.fromDate(cutoff);
  }

  /// Statuses of a job that is still looking for an usta (max 30 for whereIn).
  /// The narrowed jobs rule (see ARCHITECTURE_INDEX, prices row) will let an
  /// usta list these only, so a status missing here is a job nobody sees; the
  /// other candidate queries below will then be refused and are only logged.
  @visibleForTesting
  static const List<String> providerOpenFirestoreStatuses = [
    'open',
    'pending',
    'waiting_offers',
    'offer_received',
    'offer_pending',
    'offer_submitted',
    'pending_offers',
    'published',
    'ready_for_offers',
    'offer_waiting',
    'kesif_bekliyor',
    'discovery_required',
    'discovery_offer_pending',
    'discovery_request_open',
  ];

  /// The job went to another usta: from then on it carries their price, and
  /// only the people of that job may read it.
  static bool isJobClosedToViewer(Object error) =>
      error is FirebaseException && error.code == 'permission-denied';

  static const int _providerOpenJobsQueryLimit = 200;

  // createCustomerJobRequest (the only canonical, non-bypassable job-creation
  // path) always writes isTestData on every real job. A job doc missing it
  // entirely only ever comes from a seeding/manual script that skipped the
  // canonical path — unlike old user profiles (where a missing field means a
  // genuinely live legacy account), here "missing" reliably means "not a
  // real customer job". Without this filter every real usta's job feed
  // showed sandbox/test jobs mixed in as if they were real work.
  // Deliberately NOT filtered by isTestData in the Firestore query itself —
  // `isEqualTo: false` demands an exact match, so a doc where the field is
  // missing, null, or any other non-`false` value is silently excluded from
  // every candidate query at once (status, recent, visible-to-normal), with
  // no error and no other symptom. That exact failure mode hid a real
  // customer's first live job from every usta and from admin simultaneously.
  // isTestData is applied client-side instead (see _mergeProviderOpenJobDocs)
  // so only a doc explicitly stamped isTestData:true is ever excluded.
  Query<Map<String, dynamic>> _providerOpenJobsByStatusQuery() {
    return _firestore
        .collection('jobs')
        .where('status', whereIn: providerOpenFirestoreStatuses)
        .orderBy('createdAt', descending: true)
        .limit(_providerOpenJobsQueryLimit);
  }

  Query<Map<String, dynamic>> _providerOpenJobsByStatusFallbackQuery() {
    return _firestore
        .collection('jobs')
        .where('status', whereIn: providerOpenFirestoreStatuses)
        .limit(_providerOpenJobsQueryLimit);
  }

  Query<Map<String, dynamic>> _providerOpenJobsByRecentQuery() {
    final cutoff = Timestamp.fromDate(
      DateTime.now().subtract(
        const Duration(days: ProviderJobMatcher.listingWindowDays),
      ),
    );
    return _firestore
        .collection('jobs')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .limit(_providerOpenJobsQueryLimit);
  }

  Query<Map<String, dynamic>> _providerOpenJobsVisibleToNormalQuery() {
    return _firestore
        .collection('jobs')
        .where('visibleToNormalProviders', isEqualTo: true)
        .orderBy('createdAt', descending: true)
        .limit(_providerOpenJobsQueryLimit);
  }

  Query<Map<String, dynamic>> _providerOpenJobsVisibleToNormalFallbackQuery() {
    return _firestore
        .collection('jobs')
        .where('visibleToNormalProviders', isEqualTo: true)
        .limit(_providerOpenJobsQueryLimit);
  }

  List<QueryDocumentSnapshot<Map<String, dynamic>>> _mergeProviderOpenJobDocs(
    Iterable<QueryDocumentSnapshot<Map<String, dynamic>>> docs, {
    bool includeCleanzaManaged = false,
    String? viewerUid,
  }) => mergeOpenJobDocs(
    docs,
    includeCleanzaManaged: includeCleanzaManaged,
    viewerUid: viewerUid,
  );

  /// Dedupes + sorts (newest first) the docs of the open-job queries.
  /// Explicit `isTestData: true` docs are always dropped. "Cleanza Halletsin"
  /// (`cleanzaManaged: true`) jobs are dropped by default — they are never
  /// listed to providers — except for the one usta staff invited
  /// (`invitedProviderId == viewerUid`), and kept for the staff CRM stream
  /// (`_watchAdminLiveJobQueries`), where staff dispatch them.
  @visibleForTesting
  static List<QueryDocumentSnapshot<Map<String, dynamic>>> mergeOpenJobDocs(
    Iterable<QueryDocumentSnapshot<Map<String, dynamic>>> docs, {
    required bool includeCleanzaManaged,
    String? viewerUid,
  }) {
    final byId = <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    for (final doc in docs) {
      // Only an explicit isTestData:true excludes — missing/null/anything
      // else counts as a real job. See the query builders above for why.
      if (doc.data()['isTestData'] == true) continue;
      if (!includeCleanzaManaged && doc.data()['cleanzaManaged'] == true) {
        final invited = doc.data()['invitedProviderId'];
        if (viewerUid == null || invited != viewerUid) continue;
      }
      byId.putIfAbsent(doc.id, () => doc);
    }
    Timestamp? sortKey(QueryDocumentSnapshot<Map<String, dynamic>> doc) {
      final data = doc.data();
      final value =
          data['createdAt'] ?? data['publishedAt'] ?? data['updatedAt'];
      return value is Timestamp ? value : null;
    }

    final merged = byId.values.toList();
    merged.sort((a, b) {
      final aDate = sortKey(a);
      final bDate = sortKey(b);
      if (aDate != null && bDate != null) {
        return bDate.compareTo(aDate);
      }
      return 0;
    });
    return merged;
  }

  Future<List<QueryDocumentSnapshot<Map<String, dynamic>>>>
  _fetchProviderOpenJobDocs({String? viewerUid}) async {
    final collected = <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};

    Future<void> runQuery(
      Query<Map<String, dynamic>> query,
      String label,
    ) async {
      try {
        final snap = await query.get();
        debugPrint('PROVIDER_OPEN_JOBS_QUERY_$label count=${snap.docs.length}');
        for (final doc in snap.docs) {
          collected.putIfAbsent(doc.id, () => doc);
        }
      } catch (e) {
        debugPrint('PROVIDER_OPEN_JOBS_QUERY_${label}_FAILED error=$e');
      }
    }

    await runQuery(_providerOpenJobsByStatusQuery(), 'BY_STATUS');
    if (collected.isEmpty) {
      await runQuery(
        _providerOpenJobsByStatusFallbackQuery(),
        'BY_STATUS_FALLBACK',
      );
    }
    await runQuery(_providerOpenJobsByRecentQuery(), 'BY_RECENT');
    await runQuery(
      _providerOpenJobsVisibleToNormalQuery(),
      'BY_VISIBLE_NORMAL',
    );
    if (!collected.values.any(
      (doc) => doc.data()['visibleToNormalProviders'] == true,
    )) {
      await runQuery(
        _providerOpenJobsVisibleToNormalFallbackQuery(),
        'BY_VISIBLE_NORMAL_FALLBACK',
      );
    }

    return _mergeProviderOpenJobDocs(collected.values, viewerUid: viewerUid);
  }

  Future<Set<String>> _fetchProviderOpenJobDocIds({String? viewerUid}) async {
    final docs = await _fetchProviderOpenJobDocs(viewerUid: viewerUid);
    return docs.map((doc) => doc.id).toSet();
  }

  List<JobCard> _mapProviderOpenJobDocs(
    List<QueryDocumentSnapshot<Map<String, dynamic>>> docs, {
    required String? viewerUid,
  }) {
    final jobs = <JobCard>[];
    for (final doc in docs) {
      final raw = {'id': doc.id, ...doc.data()};
      final rawJob = JobCard.fromMap(raw);
      debugPrint(
        'PROVIDER_OPEN_JOBS_RAW_JOB jobId=${rawJob.id} status=${rawJob.firestoreStatus} '
        'offerStatus=${rawJob.offerStatus} category=${rawJob.categoryName ?? rawJob.category} '
        'district=${rawJob.district}',
      );
      if (JobStatusMapper.isTerminal(rawJob.firestoreStatus, job: rawJob)) {
        debugPrint(
          'PROVIDER_OPEN_JOBS_REJECTED_REASON jobId=${rawJob.id} reason=terminal_status',
        );
        continue;
      }
      final mapped = _mapJobForViewer(raw, viewerUid: viewerUid);
      debugPrint(
        'PROVIDER_OPEN_JOBS_MAPPED_JOB jobId=${mapped.id} categoryId=${mapped.categoryId} '
        'serviceId=${mapped.serviceId} visibleToNormal=${mapped.visibleToNormalProviders}',
      );
      jobs.add(mapped);
    }
    debugPrint('PROVIDER_OPEN_JOBS_VISIBLE_COUNT preMatchCount=${jobs.length}');
    return jobs;
  }

  Stream<List<JobCard>> _watchProviderOpenJobQueries({
    required String? viewerUid,
  }) {
    final controller = StreamController<List<JobCard>>();
    final byStatus = <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byRecent = <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byStatusFallback =
        <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byVisibleNormal =
        <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byVisibleNormalFallback =
        <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    var statusFallbackActive = false;
    var visibleNormalFallbackActive = false;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? statusSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? recentSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? fallbackSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? visibleSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? visibleFallbackSub;

    void emitMerged() {
      final docs = _mergeProviderOpenJobDocs([
        ...byStatus.values,
        ...byRecent.values,
        ...byStatusFallback.values,
        ...byVisibleNormal.values,
        ...byVisibleNormalFallback.values,
      ], viewerUid: viewerUid);
      controller.add(_mapProviderOpenJobDocs(docs, viewerUid: viewerUid));
    }

    void ingest(
      QuerySnapshot<Map<String, dynamic>> snapshot,
      String prefix,
      Map<String, QueryDocumentSnapshot<Map<String, dynamic>>> target,
    ) {
      target
        ..clear()
        ..addEntries(snapshot.docs.map((doc) => MapEntry(doc.id, doc)));
      debugPrint(
        'PROVIDER_OPEN_JOBS_QUERY_${prefix}_COUNT count=${snapshot.docs.length}',
      );
      emitMerged();
    }

    void startStatusFallback() {
      if (statusFallbackActive) return;
      statusFallbackActive = true;
      fallbackSub = _providerOpenJobsByStatusFallbackQuery().snapshots().listen(
        (snapshot) => ingest(snapshot, 'BY_STATUS_FALLBACK', byStatusFallback),
        onError: (Object error) {
          debugPrint(
            'PROVIDER_OPEN_JOBS_QUERY_BY_STATUS_FALLBACK_FAILED error=$error',
          );
        },
      );
    }

    statusSub = _providerOpenJobsByStatusQuery().snapshots().listen(
      (snapshot) => ingest(snapshot, 'BY_STATUS', byStatus),
      onError: (Object error) {
        debugPrint('PROVIDER_OPEN_JOBS_QUERY_BY_STATUS_FAILED error=$error');
        startStatusFallback();
      },
    );

    recentSub = _providerOpenJobsByRecentQuery().snapshots().listen(
      (snapshot) => ingest(snapshot, 'BY_RECENT', byRecent),
      onError: (Object error) {
        debugPrint('PROVIDER_OPEN_JOBS_QUERY_BY_RECENT_FAILED error=$error');
      },
    );

    void startVisibleNormalFallback() {
      if (visibleNormalFallbackActive) return;
      visibleNormalFallbackActive = true;
      visibleFallbackSub = _providerOpenJobsVisibleToNormalFallbackQuery()
          .snapshots()
          .listen(
            (snapshot) => ingest(
              snapshot,
              'BY_VISIBLE_NORMAL_FALLBACK',
              byVisibleNormalFallback,
            ),
            onError: (Object error) {
              debugPrint(
                'PROVIDER_OPEN_JOBS_QUERY_BY_VISIBLE_NORMAL_FALLBACK_FAILED error=$error',
              );
            },
          );
    }

    visibleSub = _providerOpenJobsVisibleToNormalQuery().snapshots().listen(
      (snapshot) => ingest(snapshot, 'BY_VISIBLE_NORMAL', byVisibleNormal),
      onError: (Object error) {
        debugPrint(
          'PROVIDER_OPEN_JOBS_QUERY_BY_VISIBLE_NORMAL_FAILED error=$error',
        );
        startVisibleNormalFallback();
      },
    );

    controller.onCancel = () async {
      await statusSub?.cancel();
      await recentSub?.cancel();
      await fallbackSub?.cancel();
      await visibleSub?.cancel();
      await visibleFallbackSub?.cancel();
    };

    return controller.stream;
  }

  Map<String, dynamic> _jobWritePayload(JobCard job) {
    final map = job.toMap();
    map['createdAt'] = Timestamp.fromDate(job.createdAt);
    map['updatedAt'] = Timestamp.fromDate(job.updatedAt ?? job.createdAt);
    if (job.scheduledDate != null) {
      map['scheduledDate'] = Timestamp.fromDate(job.scheduledDate!);
    }
    if (job.completedDate != null) {
      map['completedDate'] = Timestamp.fromDate(job.completedDate!);
    }
    return map;
  }

  static const _customerCreateForbiddenKeys = {
    'cleanzaNetAfterIyzico',
    'cleanzaGrossRevenue',
    'cleanzaEstimatedNetRevenue',
    'adminFinancialBreakdown',
    'financialBreakdown',
    'createdByAdminId',
    'impersonatedProviderId',
    'acceptedProviderId',
    'acceptedOfferId',
    'providerId',
  };

  static bool _isCustomerTestAccount(UserModel customer) {
    final email = customer.email.trim().toLowerCase();
    return customer.isTestAccount == true ||
        email == TestAccountConstants.customerEmail;
  }

  static String _redactRunId(String? value) {
    final v = (value ?? '').trim();
    if (v.isEmpty) return 'empty';
    if (v.length <= 8) return '***';
    return '${v.substring(0, 4)}…${v.substring(v.length - 4)}';
  }

  static void _logCustomerTestProfileCheck(UserModel customer) {
    final roles = customer.roles?.join(',') ?? '';
    debugPrint(
      'CUSTOMER_TEST_PROFILE_CHECK '
      'email=${customer.email} userType=${customer.userType} roles=$roles '
      'isTestAccount=${customer.isTestAccount} phoneNumber=${customer.phoneNumber} '
      'phoneVerified=${customer.phoneVerified} profileCompleted=${customer.profileCompleted} '
      'isProfileComplete=${customer.isProfileComplete}',
    );
  }

  void _sanitizeCustomerCreatePayload(Map<String, dynamic> map) {
    for (final key in _customerCreateForbiddenKeys) {
      map.remove(key);
    }
    for (final key in List<String>.from(map.keys)) {
      if (map[key] == null) {
        map.remove(key);
      }
    }
  }

  Map<String, dynamic> _jobCreatePayload(
    JobCard job, {
    required String customerName,
    required String customerPublicName,
    String? customerEmail,
    required bool phoneVerifiedOnJob,
    required String initialStatus,
    required String offerStatus,
    bool requiresDiscovery = false,
    String? categoryId,
    String? serviceId,
    String? serviceName,
  }) {
    final map = _jobWritePayload(job);
    _sanitizeCustomerCreatePayload(map);
    final city = job.city!.trim();
    final district = job.district!.trim();
    final fullAddress = (job.fullAddress ?? job.location).trim();
    final neighborhood = job.neighborhood?.trim();
    final publicLocation = _buildPublicLocationText(
      city: city,
      district: district,
      neighborhood: neighborhood,
    );

    map['customerName'] = customerPublicName;
    map['customerPublicName'] = customerPublicName;
    map['customerId'] = job.customerId;
    map['userId'] = job.customerId;
    map['source'] = 'customer_app';
    map['phoneVerified'] = phoneVerifiedOnJob;
    if (customerEmail != null && customerEmail.trim().isNotEmpty) {
      map['customerEmail'] = customerEmail.trim();
    }
    map['city'] = city;
    map['district'] = district;
    if (neighborhood != null && neighborhood.isNotEmpty) {
      map['neighborhood'] = neighborhood;
    } else {
      map['neighborhood'] = district;
    }
    map['fullAddress'] = fullAddress;
    map['privateLocation'] = fullAddress;
    map['addressLine'] = fullAddress;
    map['publicLocationText'] = publicLocation;
    map['approximateLocationText'] = publicLocation;
    map['locationText'] = publicLocation;
    map['location'] = publicLocation;
    map['addressLocked'] = true;
    map['fullAddressHidden'] = true;
    map['fullAddressLocked'] = true;
    if (job.serviceType != null) map['serviceType'] = job.serviceType;
    if (job.preferredDateType != null)
      map['preferredDateType'] = job.preferredDateType;
    if (job.preferredTimeRange != null)
      map['preferredTimeRange'] = job.preferredTimeRange;
    if (job.propertyType != null) map['propertyType'] = job.propertyType;
    if (job.floor != null) map['floor'] = job.floor;
    if (job.elevatorAvailable != null)
      map['elevatorAvailable'] = job.elevatorAvailable;
    if (job.parkingAvailable != null)
      map['parkingAvailable'] = job.parkingAvailable;
    if (job.buildingAge != null) map['buildingAge'] = job.buildingAge;
    if (job.materialProvidedBy != null)
      map['materialProvidedBy'] = job.materialProvidedBy;
    if (job.invoiceNeeded != null) map['invoiceNeeded'] = job.invoiceNeeded;
    if (job.addressNote != null) map['addressNote'] = job.addressNote;
    if (job.siteAccessType != null) map['siteAccessType'] = job.siteAccessType;
    if (job.photosRequiredStatus != null)
      map['photosRequiredStatus'] = job.photosRequiredStatus;
    if (job.answers != null) map['answers'] = job.answers;
    if (job.siteConditions != null) map['siteConditions'] = job.siteConditions;
    if (job.media != null && job.media!.isNotEmpty) {
      map['media'] = job.media;
      map['mediaCount'] = job.mediaCount ?? job.media!.length;
      map['hasMedia'] = job.hasMedia;
    }
    map['offerStatus'] = offerStatus;
    map['addressHiddenUntilPayment'] = job.addressHiddenUntilPayment;
    map['status'] = initialStatus;
    map['paymentStatus'] = 'not_paid';
    map['categoryId'] = categoryId ?? job.categoryId;
    map['categoryName'] = job.categoryName ?? job.category;
    map['serviceId'] = serviceId ?? job.serviceId;
    map['serviceName'] = serviceName ?? job.serviceName ?? job.serviceType;
    map['requiresDiscovery'] = requiresDiscovery;
    map['discoveryRequired'] = requiresDiscovery;
    map['discoveryReportCompleted'] = false;
    if (requiresDiscovery) {
      map['discoveryStatus'] = 'pending';
      map['visibleToDiscoveryProviders'] = true;
      map['visibleToNormalProviders'] = false;
    } else {
      map['visibleToDiscoveryProviders'] = false;
      map['visibleToNormalProviders'] = true;
    }
    map['createdAt'] = FieldValue.serverTimestamp();
    map['updatedAt'] = FieldValue.serverTimestamp();
    if (job.customerPhone != null) {
      map['customerPhone'] = job.customerPhone;
    }
    return map;
  }

  static String _buildPublicLocationText({
    required String city,
    required String district,
    String? neighborhood,
  }) {
    final parts = [neighborhood, district, city]
        .whereType<String>()
        .map((part) => part.trim())
        .where((part) => part.isNotEmpty && part != 'Belirtilmedi')
        .toList();
    return parts.isNotEmpty ? parts.join(', ') : '$district, $city';
  }

  Future<void> _persistJobDocument({
    required DocumentReference<Map<String, dynamic>> docRef,
    required Map<String, dynamic> payload,
    required String customerId,
    String flow = 'JobCreate',
  }) async {
    final originalPayload = Map<String, dynamic>.from(payload);

    JobCreateDiagnostics.logSubmit(
      flow: flow,
      customerId: customerId,
      category: originalPayload['category'] as String?,
      city: originalPayload['city'] as String?,
      district: originalPayload['district'] as String?,
      neighborhood: originalPayload['neighborhood'] as String?,
      hasFullAddress:
          ((originalPayload['fullAddress'] as String?)?.trim().isNotEmpty ??
              false) ||
          ((originalPayload['privateLocation'] as String?)?.trim().isNotEmpty ??
              false),
      mediaCount:
          (originalPayload['mediaCount'] as num?)?.toInt() ??
          (originalPayload['media'] is List
              ? (originalPayload['media'] as List).length
              : 0),
    );

    final publicPayload = Map<String, dynamic>.from(originalPayload);
    final privatePayload = JobPrivateData.extractFromPayload(
      publicPayload,
      customerId: customerId,
    );
    JobPrivateData.stripPublicSensitiveFields(publicPayload);

    JobCreateDiagnostics.logPayloadKeys(
      flow: flow,
      jobId: docRef.id,
      keys: publicPayload.keys,
      splitPrivacy: true,
    );

    debugPrint(
      '[JOB_CREATE] Firestore create started '
      'collection=jobs/${docRef.id} customerId=$customerId flow=$flow',
    );
    debugPrint(
      '[JOB_CREATE] public payload keys=${publicPayload.keys.toList()}',
    );
    debugPrint('[JOB_CREATE] public payload=$publicPayload');

    try {
      await docRef.set(publicPayload);
      try {
        await docRef
            .collection(JobPrivateData.collection)
            .doc(JobPrivateData.customerDocId)
            .set({
              ...privatePayload,
              'userId': customerId,
              'updatedAt': FieldValue.serverTimestamp(),
            });
      } catch (e, st) {
        JobCreateDiagnostics.logFailure(
          flow: '$flow/private',
          error: e,
          stack: st,
        );
        debugPrint(
          '[JOB_CREATE] private write failed jobId=${docRef.id} '
          '(public job document was created): $e\n$st',
        );
      }
      debugPrint('[JOB_CREATE] Firestore create success jobId=${docRef.id}');
      return;
    } catch (e, st) {
      JobCreateDiagnostics.logFailure(flow: '$flow/split', error: e, stack: st);
      debugPrint(
        '[JOB_CREATE] split public write failed jobId=${docRef.id}: $e\n$st',
      );
    }

    JobCreateDiagnostics.logPayloadKeys(
      flow: '$flow/fallback',
      jobId: docRef.id,
      keys: originalPayload.keys,
      splitPrivacy: false,
    );

    final existing = await docRef.get();
    if (existing.exists) {
      throw FirebaseException(
        plugin: 'cloud_firestore',
        code: 'permission-denied',
        message:
            'İş kaydı kısmen oluşturuldu ancak tamamlanamadı. Lütfen tekrar deneyin.',
      );
    }

    debugPrint(
      '[JOB_CREATE] Firestore fallback create started collection=jobs/${docRef.id}',
    );
    debugPrint(
      '[JOB_CREATE] fallback payload keys=${originalPayload.keys.toList()}',
    );

    try {
      await docRef.set(originalPayload);
      debugPrint(
        '[JOB_CREATE] Firestore create success (fallback) jobId=${docRef.id}',
      );
    } catch (e, st) {
      JobCreateDiagnostics.logFailure(
        flow: '$flow/fallback',
        error: e,
        stack: st,
      );
      debugPrint(
        '[JOB_CREATE] Firestore create failed jobId=${docRef.id}: $e\n$st',
      );
      rethrow;
    }
  }

  Future<Map<String, dynamic>> _mergePrivateCustomerMap(
    String jobId,
    Map<String, dynamic> publicMap, {
    String? viewerUid,
    bool isStaffViewer = false,
  }) async {
    final preview = JobCard.fromMap(publicMap);
    final canLoadPrivate =
        isStaffViewer ||
        AddressVisibilityPolicy.isJobCustomer(preview, viewerUid) ||
        AddressVisibilityPolicy.canViewFullAddress(
          preview,
          viewerUid: viewerUid,
        );

    if (!canLoadPrivate) {
      return SafeJobMapper.redactRawMap(publicMap);
    }

    try {
      final privateDoc = await _firestore
          .collection('jobs')
          .doc(jobId)
          .collection(JobPrivateData.collection)
          .doc(JobPrivateData.customerDocId)
          .get();
      if (privateDoc.exists && privateDoc.data() != null) {
        return JobPrivateData.mergePrivateIntoMap(
          publicMap,
          privateDoc.data()!,
        );
      }
    } on FirebaseException {
      // Fall back to legacy public fields when private doc is unavailable.
    }
    return publicMap;
  }

  JobCard _mapJobForViewer(
    Map<String, dynamic> raw, {
    String? viewerUid,
    bool isStaffViewer = false,
  }) {
    final job = JobCard.fromMap(raw);
    return SafeJobMapper.forViewer(
      job,
      viewerUid: viewerUid,
      isAdminViewer: isStaffViewer,
    );
  }

  /// Moves legacy sensitive fields from public job docs into private/customer.
  Future<void> migrateJobPrivateCustomerData(String jobId) async {
    final docRef = _firestore.collection('jobs').doc(jobId);
    final snapshot = await docRef.get();
    if (!snapshot.exists || snapshot.data() == null) return;

    final data = Map<String, dynamic>.from(snapshot.data()!);
    final customerId = data['customerId'] as String?;
    if (customerId == null || customerId.isEmpty) return;

    final hasLegacySensitive = JobPrivateData.publicSensitiveFieldKeys.any(
      (key) => data[key] != null,
    );
    if (!hasLegacySensitive) return;

    final privatePayload = JobPrivateData.extractFromPayload(
      data,
      customerId: customerId,
    );
    JobPrivateData.stripPublicSensitiveFields(data);
    data['updatedAt'] = FieldValue.serverTimestamp();

    final batch = _firestore.batch();
    batch.update(docRef, data);
    batch.set(
      docRef
          .collection(JobPrivateData.collection)
          .doc(JobPrivateData.customerDocId),
      {...privatePayload, 'updatedAt': FieldValue.serverTimestamp()},
      SetOptions(merge: true),
    );
    await batch.commit();
  }

  Future<String> createJob(JobCard job) async {
    try {
      final uid = FirebaseAuth.instance.currentUser?.uid;
      if (uid == null) {
        throw Exception('Bu işlem için müşteri hesabı gerekir.');
      }
      if (job.customerId != uid) {
        throw Exception('Bu işlem için müşteri hesabı gerekir.');
      }
      // Korumalı sahip hesabı hem staff hem de kalıcı canlı müşteri olarak
      // kullanılabildiği için (bkz. clearOwnTestAccountFlag) bu tek hesap
      // için istisna — diğer tüm personel hesapları için engel aynen sürer.
      if (uid != StaffModel.protectedSuperAdminUid &&
          await isActiveStaff(uid)) {
        throw Exception('Bu işlem için müşteri hesabı gerekir.');
      }

      final customer = await getUser(uid);
      if (customer == null) {
        throw Exception('Bu işlem için müşteri hesabı gerekir.');
      }

      final fullAddress = (job.fullAddress ?? job.location).trim();
      final authUser = FirebaseAuth.instance.currentUser;
      final normalizedPhone = TrustValidation.normalizeTurkishPhone(
        job.customerPhone ?? customer.phoneNumber ?? authUser?.phoneNumber,
      );
      final phoneVerified = await ProviderPhoneVerificationResolver(this)
          .isPhoneVerified(
            uid: uid,
            authPhone: authUser?.phoneNumber,
            cachedUser: customer,
            candidatePhone: normalizedPhone,
          );

      final payloadError = TrustValidation.validateDetailedJobCreatePayload(
        customerId: uid,
        category: job.category,
        serviceType: job.serviceType ?? job.subCategory,
        city: job.city,
        district: job.district,
        fullAddress: fullAddress,
        description: job.description,
      );
      if (payloadError != null) {
        throw Exception(payloadError);
      }

      final trustError = TrustValidation.validateCustomerCanCreateJob(
        email: customer.email ?? authUser?.email,
        phoneNumber: normalizedPhone,
        phoneVerified: phoneVerified,
        city: job.city,
        district: job.district,
        fullAddress: fullAddress,
        category: job.category,
        description: job.description,
      );
      if (trustError != null) {
        throw Exception(trustError);
      }

      final customerName = _resolveCustomerName(customer, authUser);

      final enrichedJob = job.copyWith(
        customerName: customerName,
        customerPhone: phoneVerified ? normalizedPhone : null,
        fullAddress: fullAddress,
        location: fullAddress,
        city: job.city!.trim(),
        district: job.district!.trim(),
        offerStatus: JobOfferStatus.waitingOffers,
        addressHiddenUntilPayment: true,
        status: JobStatus.pending,
        paymentStatus: PaymentStatus.odemeAlinmadi,
      );

      final payload = _jobCreatePayload(
        enrichedJob,
        customerName: customerName,
        customerPublicName: _resolveCustomerPublicName(customer, authUser),
        customerEmail: customer.email ?? authUser?.email,
        phoneVerifiedOnJob: phoneVerified,
        initialStatus: phoneVerified
            ? 'open'
            : JobStatusValue.pendingPhoneVerification,
        offerStatus: JobOfferStatus.waitingOffers,
      );
      final docRef = _firestore.collection('jobs').doc();
      payload['id'] = docRef.id;
      payload['customerId'] = uid;
      payload['userId'] = uid;
      await _persistJobDocument(
        docRef: docRef,
        payload: payload,
        customerId: uid,
      );

      JobMarketplaceDiagnostics.logCreatedJob(
        jobId: docRef.id,
        customerId: uid,
        customerName: customerName,
        category: enrichedJob.category,
        city: enrichedJob.city!,
        district: enrichedJob.district!,
        status: payload['status'] as String,
        offerStatus: payload['offerStatus'] as String,
        fullAddressPresent: fullAddress.isNotEmpty,
      );

      return docRef.id;
    } catch (e) {
      if (e is Exception) rethrow;
      throw Exception('İş oluşturulamadı: $e');
    }
  }

  Future<String> createEmergencyJob(Map<String, dynamic> payload) async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) {
      throw Exception('Bu işlem için müşteri hesabı gerekir.');
    }
    if (payload['customerId'] != uid) {
      throw Exception('Bu işlem için müşteri hesabı gerekir.');
    }
    if (uid != StaffModel.protectedSuperAdminUid && await isActiveStaff(uid)) {
      throw Exception('Bu işlem için müşteri hesabı gerekir.');
    }

    try {
      final jobId = (payload['id'] as String?)?.trim();
      if (jobId == null || jobId.isEmpty) {
        throw Exception('Acil talep kimliği oluşturulamadı.');
      }
      final docRef = _firestore.collection('jobs').doc(jobId);
      await _persistJobDocument(
        docRef: docRef,
        payload: payload,
        customerId: uid,
        flow: 'createEmergencyJob',
      );
      return jobId;
    } on FirebaseException catch (e, st) {
      JobCreateDiagnostics.logFailure(
        flow: 'createEmergencyJob',
        error: e,
        stack: st,
      );
      rethrow;
    } catch (e, st) {
      JobCreateDiagnostics.logFailure(
        flow: 'createEmergencyJob',
        error: e,
        stack: st,
      );
      throw Exception('Talep oluşturulamadı. Lütfen tekrar deneyin.');
    }
  }

  String generateJobDocumentId() {
    return _firestore.collection('jobs').doc().id;
  }

  Future<void> cancelCustomerJob({
    required String jobId,
    required String customerId,
    String? cancelReason,
    String? cancellationReasonCode,
    bool requestReview = false,
  }) async {
    debugPrint('CUSTOMER_JOB_CANCEL_CALL_STARTED jobId=$jobId');
    try {
      await FirebaseFunctions.instance.httpsCallable('cancelCustomerJob').call({
        'jobId': jobId,
        if (cancelReason != null && cancelReason.trim().isNotEmpty)
          'cancelReason': cancelReason.trim(),
        if (cancellationReasonCode != null)
          'cancellationReasonCode': cancellationReasonCode,
        'requestReview': requestReview,
      });
      debugPrint('CUSTOMER_JOB_CANCEL_SUCCESS jobId=$jobId');
    } on FirebaseFunctionsException catch (error, stack) {
      debugPrint('CUSTOMER_JOB_CANCEL_FAILURE jobId=$jobId code=${error.code}');
      debugPrint('[cancelCustomerJob] stack=$stack');
      final message = error.message?.trim();
      if (message != null && message.isNotEmpty) {
        throw Exception(message);
      }
      throw Exception('İptal işlemi tamamlanamadı. Lütfen tekrar deneyin.');
    }
  }

  Future<Map<String, dynamic>> reconcileCustomerActiveFlow() async {
    final result = await FirebaseFunctions.instance
        .httpsCallable('reconcileCustomerActiveFlow')
        .call();
    final data = result.data;
    if (data is Map) {
      return Map<String, dynamic>.from(data);
    }
    return const {};
  }

  Future<void> cancelCustomerEmergencyJob({
    required String jobId,
    required String customerId,
  }) {
    return cancelCustomerJob(jobId: jobId, customerId: customerId);
  }

  Future<void> withdrawProviderOffer({
    required String jobId,
    required String providerId,
  }) async {
    final job = await getJobById(jobId, viewerUid: providerId);
    if (job == null) {
      throw Exception('İş bulunamadı');
    }
    if (job.providerId != null && job.providerId!.trim().isNotEmpty) {
      throw Exception('Bu işe zaten bir usta atanmış');
    }
    if (job.paymentStatus != PaymentStatus.odemeAlinmadi) {
      throw Exception('Ödeme başladıktan sonra teklif geri çekilemez');
    }

    final pendingOffers = await _firestore
        .collection('offers')
        .where('jobId', isEqualTo: jobId)
        .where('providerId', isEqualTo: providerId)
        .where('status', isEqualTo: 'pending')
        .get();

    if (pendingOffers.docs.isEmpty) {
      throw Exception('Geri çekilecek teklif bulunamadı');
    }

    final batch = _firestore.batch();
    for (final doc in pendingOffers.docs) {
      batch.update(doc.reference, {
        'status': 'withdrawn',
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }

  Future<void> cancelJobAsAdmin({
    required String jobId,
    required String adminId,
    String? cancelReason,
  }) async {
    await _firestore.collection('jobs').doc(jobId).update({
      'status': JobLifecycleStatus.cancelled,
      'offerStatus': JobOfferStatus.closed,
      'cancelledAt': FieldValue.serverTimestamp(),
      'cancelledBy': adminId,
      if (cancelReason != null && cancelReason.trim().isNotEmpty)
        'cancelReason': cancelReason.trim(),
      'updatedAt': FieldValue.serverTimestamp(),
      'lastStatusAt': FieldValue.serverTimestamp(),
    });
    await _closePendingOffersForJob(jobId);
  }

  Future<void> _closePendingOffersForJob(String jobId) async {
    final pendingOffers = await _firestore
        .collection('offers')
        .where('jobId', isEqualTo: jobId)
        .where('status', isEqualTo: 'pending')
        .get();

    if (pendingOffers.docs.isEmpty) return;

    final batch = _firestore.batch();
    for (final doc in pendingOffers.docs) {
      batch.update(doc.reference, {
        'status': 'cancelled',
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }

  static const String _customerJobFunctionsRegion = 'us-central1';
  static const String _createCustomerJobFunctionName =
      'createCustomerJobRequest';

  static List<Map<String, dynamic>> _sanitizeMediaForCallable(
    List<Map<String, dynamic>> media,
  ) {
    return media
        .map(
          (item) => <String, dynamic>{
            'type': item['type'],
            'url': item['url'],
            'storagePath': item['storagePath'],
            'fileName': item['fileName'],
            'contentType': item['contentType'],
            'sizeBytes': item['sizeBytes'],
          },
        )
        .toList();
  }

  Future<JobCreateResult> createJobWithMedia({
    required JobIntakeState intakeState,
    required String customerId,
    required String? customerName,
    required String? customerPhone,
    void Function(double progress)? onUploadProgress,
  }) async {
    try {
      final uid = FirebaseAuth.instance.currentUser?.uid;
      if (uid == null || uid != customerId) {
        throw Exception('Bu işlem için müşteri hesabı gerekir.');
      }
      if (uid != StaffModel.protectedSuperAdminUid &&
          await isActiveStaff(uid)) {
        throw Exception('Bu işlem için müşteri hesabı gerekir.');
      }

      final customer = await getUser(uid);
      if (customer == null) {
        throw Exception('Bu işlem için müşteri hesabı gerekir.');
      }

      final isCustomerTest = _isCustomerTestAccount(customer);
      if (isCustomerTest) {
        debugPrint(
          'CUSTOMER_TEST_JOB_CREATE_STARTED uid=$uid email=${customer.email}',
        );
        _logCustomerTestProfileCheck(customer);
      }

      if (intakeState.pendingMedia.isEmpty) {
        throw Exception(
          'Ustanın doğru teklif verebilmesi için en az 1 fotoğraf veya video eklemelisin.',
        );
      }

      final mediaValidation = await JobMediaLimits.validateFiles(
        intakeState.pendingMedia,
      );
      if (!mediaValidation.isValid) {
        throw Exception(mediaValidation.message);
      }

      final fullAddress = (intakeState.fullAddress ?? '').trim();
      final payloadError = TrustValidation.validateDetailedJobCreatePayload(
        customerId: uid,
        category: intakeState.categoryConfig.label,
        serviceType: intakeState.selectedServiceType,
        city: intakeState.city,
        district: intakeState.district,
        neighborhood: intakeState.neighborhood,
        fullAddress: fullAddress,
        description: intakeState.description,
        // Adım seviyesindeki categoryConfig.photosRequired ile tutarlı olsun
        // diye yalnızca fotoğraf zorunlu kategori olduğunda sayaç iletilir.
        mediaCount: intakeState.mediaRequired
            ? intakeState.pendingMedia.length
            : null,
      );
      if (payloadError != null) {
        throw Exception(payloadError);
      }

      if (!customer.isProfileComplete) {
        throw Exception(
          'Devam etmek için ad ve soyad bilgilerinizi tamamlayın.',
        );
      }

      final authUser = FirebaseAuth.instance.currentUser;
      final normalizedPhone = TrustValidation.normalizeTurkishPhone(
        customerPhone ?? customer.phoneNumber ?? authUser?.phoneNumber,
      );
      final phoneResolver = ProviderPhoneVerificationResolver(this);
      final phoneVerified = await phoneResolver.isPhoneVerified(
        uid: uid,
        authPhone: authUser?.phoneNumber,
        cachedUser: customer,
        candidatePhone: normalizedPhone,
      );
      debugPrint(
        '[JOB_CREATE] phoneVerified=$phoneVerified normalizedPhone=$normalizedPhone',
      );

      final trustError = TrustValidation.validateCustomerCanCreateJob(
        email: customer.email ?? authUser?.email,
        phoneNumber: normalizedPhone,
        phoneVerified: phoneVerified,
        city: intakeState.city,
        district: intakeState.district,
        fullAddress: fullAddress,
        category: intakeState.categoryConfig.label,
        description: intakeState.description,
        requirePhoneVerified: false,
      );
      if (trustError != null) {
        throw Exception(trustError);
      }

      debugPrint(
        'CUSTOMER_JOB_CREATE_ATTEMPT uid=$uid category=${intakeState.categoryConfig.label}',
      );

      final serviceName = (intakeState.selectedServiceType ?? '').trim();
      final categoryId = CategoryIdRegistry.canonicalKey(
        intakeState.categoryConfig.id.trim(),
      );
      final serviceId = CategoryMarketplaceRules.deriveServiceId(serviceName);
      final flowDecision = CustomerJobFlowContext.resolveFromIntake(
        intakeState,
      );
      // One usta was chosen; the server checks that usta and the price itself.
      final fixedPriceOrder = intakeState.fixedPriceOrder;
      final requiresDiscovery =
          fixedPriceOrder == null && flowDecision.requiresDiscovery;

      if (requiresDiscovery) {
        debugPrint(
          'CUSTOMER_JOB_CREATE_DISCOVERY_REQUIRED category=$categoryId service=$serviceName '
          'requestType=${flowDecision.requestType.key} discoveryType=${flowDecision.discoveryType.key}',
        );
      } else {
        debugPrint(
          'CUSTOMER_JOB_CREATE_NORMAL category=$categoryId service=$serviceName',
        );
      }

      if (fixedPriceOrder == null) {
        final availability = await ServiceAvailabilityService()
            .checkCustomerServiceAvailability(
              city: intakeState.city!.trim(),
              district: intakeState.district!.trim(),
              neighborhood: intakeState.neighborhood?.trim(),
              categoryId: categoryId,
              categoryName: intakeState.categoryConfig.label,
              serviceId: serviceId.isEmpty ? null : serviceId,
              serviceName: serviceName.isEmpty ? null : serviceName,
              requiresDiscovery: requiresDiscovery,
            );
        debugPrint(
          'CUSTOMER_JOB_CREATE_AVAILABILITY_RESULT '
          'available=${availability.available} reason=${availability.reasonCode} '
          'matched=${availability.matchedProviderCount}',
        );
        if (isCustomerTest) {
          debugPrint(
            'CUSTOMER_TEST_AVAILABILITY_RESULT available=${availability.available} '
            'reason=${availability.reasonCode} matched=${availability.matchedProviderCount}',
          );
          debugPrint(
            'CUSTOMER_TEST_PROVIDER_MATCH_COUNT count=${availability.matchedProviderCount}',
          );
        }
        if (!availability.available) {
          debugPrint(
            'JOB_CREATION_BLOCKED_UNAVAILABLE_LOCATION_CATEGORY '
            'city=${intakeState.city} district=${intakeState.district} '
            'category=${intakeState.categoryConfig.label} requiresDiscovery=$requiresDiscovery '
            'reason=${availability.reasonCode}',
          );
          final isSandboxTest = customer.isTestAccount == true;
          final sandboxBypassAllowed =
              isSandboxTest &&
              !requiresDiscovery &&
              availability.reasonCode == ServiceAvailabilityReasonCode.noProvider;
          if (sandboxBypassAllowed) {
            debugPrint(
              'CUSTOMER_CREATE_SANDBOX_AVAILABILITY_BYPASS '
              'reason=${availability.reasonCode}',
            );
          } else if (availability.reasonCode ==
              ServiceAvailabilityReasonCode.callableUnavailable) {
            throw Exception(
              availability.message ??
                  ServiceAvailabilityResponse.technicalUnavailableMessage,
            );
          } else if (availability.reasonCode ==
              ServiceAvailabilityReasonCode.marketClosed) {
            throw Exception(
              availability.message ??
                  ServiceAvailabilityResponse.marketClosedMessage,
            );
          } else {
            throw Exception(
              availability.message ??
                  ServiceAvailabilityResult.unavailableMessage,
            );
          }
        }
      }

      if (requiresDiscovery) {
        debugPrint(
          'JOB_CREATED_DISCOVERY_REQUIRED category=${intakeState.categoryConfig.label} '
          'city=${intakeState.city} district=${intakeState.district}',
        );
      }

      final publicName = _resolveCustomerPublicName(customer, authUser);
      final discoveryStatus = requiresDiscovery
          ? JobStatusValue.discoveryRequired
          : 'open';
      final initialStatus = !phoneVerified
          ? JobStatusValue.pendingPhoneVerification
          : discoveryStatus;
      final offerStatus = requiresDiscovery
          ? JobOfferStatus.lockedUntilDiscovery
          : JobOfferStatus.waitingOffers;
      final docRef = _firestore.collection('jobs').doc();
      final jobId = docRef.id;

      debugPrint(
        '[JOB_CREATE] createJobWithMedia start jobId=$jobId '
        'uid=$uid email=${customer.email ?? authUser?.email} '
        'category=${intakeState.categoryConfig.label} '
        'serviceType=${intakeState.selectedServiceType} '
        'city=${intakeState.city} district=${intakeState.district} '
        'neighborhood=${intakeState.neighborhood} '
        'fullAddressExists=${(intakeState.fullAddress ?? '').trim().length >= 10} '
        'mediaCount=${intakeState.pendingMedia.length} customerId=$customerId',
      );

      debugPrint(
        '[createJobWithMedia] upload start authUid=$uid customerId=$customerId jobId=$jobId '
        'projectId=${Firebase.app().options.projectId} '
        'storageBucket=${Firebase.app().options.storageBucket} '
        'mediaCount=${intakeState.pendingMedia.length}',
      );

      final uploadService = JobMediaUploadService();
      List<Map<String, dynamic>> uploadedMedia;
      try {
        uploadedMedia = await uploadService.uploadAll(
          customerId: uid,
          jobId: jobId,
          files: intakeState.pendingMedia,
          onItemProgress: (index, itemProgress) {
            final overall =
                (index + itemProgress) / intakeState.pendingMedia.length;
            onUploadProgress?.call(overall.clamp(0.0, 1.0));
          },
        );
        onUploadProgress?.call(1.0);
      } on JobMediaUploadException catch (e, st) {
        debugPrint(
          '[createJobWithMedia] upload failed code=${e.code} detail=${e.debugDetail}\n$st',
        );
        rethrow;
      } catch (e, st) {
        debugPrint(
          '[createJobWithMedia] upload unexpected: ${e.runtimeType}: $e\n$st',
        );
        throw JobMediaUploadException(
          userMessage: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
          debugDetail: '${e.runtimeType}: $e',
          code: 'unknown',
        );
      }

      if (uploadedMedia.isEmpty) {
        throw Exception('En az 1 fotoğraf veya video eklemelisin.');
      }

      for (final item in uploadedMedia) {
        final url = item['url'] as String? ?? '';
        if (!url.startsWith('https://firebasestorage.googleapis.com/') &&
            !url.startsWith('https://storage.googleapis.com/')) {
          throw Exception('Fotoğraf/video yüklenemedi. Lütfen tekrar dene.');
        }
      }

      final mediaForFirestore = uploadedMedia;
      final mediaForCallable = _sanitizeMediaForCallable(mediaForFirestore);
      final title = intakeState.buildTitle();

      final callablePayload = <String, dynamic>{
        'jobId': jobId,
        'city': intakeState.city!.trim(),
        'district': intakeState.district!.trim(),
        if (intakeState.neighborhood?.trim().isNotEmpty == true)
          'neighborhood': intakeState.neighborhood!.trim(),
        'categoryId': categoryId,
        'categoryName': intakeState.categoryConfig.label,
        if (serviceId.isNotEmpty) 'serviceId': serviceId,
        if (serviceName.isNotEmpty) 'serviceName': serviceName,
        'serviceType': serviceName,
        'title': title,
        'description': intakeState.description.trim(),
        'fullAddress': fullAddress,
        'phoneVerified': phoneVerified,
        if (phoneVerified && (normalizedPhone?.isNotEmpty ?? false))
          'customerPhone': normalizedPhone,
        'urgency': intakeState.resolveJobUrgency().name,
        'priority': intakeState.resolvePriority().name,
        if (intakeState.preferredDateType != null)
          'preferredDateType': intakeState.preferredDateType,
        if (intakeState.preferredTimeRange != null)
          'preferredTimeRange': intakeState.preferredTimeRange,
        if (intakeState.propertyType != null)
          'propertyType': intakeState.propertyType,
        if (intakeState.floor != null) 'floor': intakeState.floor,
        if (intakeState.elevatorAvailable != null)
          'elevatorAvailable': intakeState.elevatorAvailable,
        if (intakeState.parkingAvailable != null)
          'parkingAvailable': intakeState.parkingAvailable,
        if (intakeState.buildingAge != null)
          'buildingAge': intakeState.buildingAge,
        if (intakeState.materialProvidedBy != null)
          'materialProvidedBy': intakeState.materialProvidedBy,
        if (intakeState.invoiceNeeded != null)
          'invoiceNeeded': intakeState.invoiceNeeded,
        if (intakeState.addressNote != null)
          'addressNote': intakeState.addressNote,
        'answers': intakeState.buildAnswersPayload(),
        'siteConditions': intakeState.buildSiteConditions(),
        'discoveryData': intakeState.buildAnswersPayload(),
        'requiresDiscovery': requiresDiscovery,
        if (intakeState.cleanzaManaged) 'cleanzaManaged': true,
        if (fixedPriceOrder != null)
          'fixedPriceOrder': fixedPriceOrder.toPayload(),
        'discoveryType': flowDecision.discoveryType.key,
        'requestType': flowDecision.requestType.key,
        'routingDecision': flowDecision.toRoutingDecisionMap(),
        if (intakeState.budgetMin != null) 'budgetMin': intakeState.budgetMin,
        if (intakeState.budgetMax != null) 'budgetMax': intakeState.budgetMax,
        if (intakeState.preferredDate != null)
          'scheduledDate': intakeState.preferredDate!.toIso8601String(),
        if (intakeState.extraNotes != null &&
            intakeState.extraNotes!.trim().isNotEmpty)
          'customerNote': intakeState.extraNotes!.trim(),
        'media': mediaForCallable,
        'mediaCount': mediaForCallable.length,
        'hasMedia': true,
        'photosRequiredStatus': 'completed',
      };

      // Authoritative Super Test run = users/{uid}.activeSuperTestRunId
      // (just loaded). Never prefer a stale in-memory session run ID.
      final superTestSession = SuperTestJobCreateSessionResolver.resolve(
        isTestAccount: customer.isTestAccount == true,
        isSuperTestAccount: customer.isSuperTestAccount == true,
        userActiveSuperTestRunId: customer.activeSuperTestRunId,
        sessionActiveSuperTestRunId: SuperTestSession.activeSuperTestRunId,
        activePersonaActorKey:
            SuperTestSession.activePersona?.actorKey ??
            SuperTestPersona.customer.actorKey,
      );
      if (superTestSession.isSuperTestRequest) {
        if (superTestSession.isDenied) {
          throw CustomerJobCreateFailure(
            userMessage:
                superTestSession.userMessage ??
                SuperTestJobCreateSessionResolver.missingRunMessage,
            methodName: 'FirestoreService.createJobWithMedia',
            functionName: _createCustomerJobFunctionName,
            region: _customerJobFunctionsRegion,
            functionCalled: false,
            reasonCode: superTestSession.denyReasonCode,
            debugDetails: {
              'sessionWasStale': superTestSession.sessionWasStale,
              'activeSuperTestRunId': _redactRunId(
                customer.activeSuperTestRunId,
              ),
              'sessionActiveSuperTestRunId': _redactRunId(
                SuperTestSession.activeSuperTestRunId,
              ),
            },
          );
        }
        final authoritativeRunId = superTestSession.testRunId!.trim();
        if (superTestSession.sessionWasStale) {
          debugPrint(
            '[JOB_CREATE] SUPER_TEST_RUN_STALE_SYNC '
            'session=${_redactRunId(SuperTestSession.activeSuperTestRunId)} '
            'authoritative=${_redactRunId(authoritativeRunId)}',
          );
        }
        SuperTestSession.activeSuperTestRunId = authoritativeRunId;
        callablePayload['isTestData'] = true;
        callablePayload['actorKey'] = superTestSession.actorKey!;
        callablePayload['testRunId'] = authoritativeRunId;
      }

      final submitDebug = <String, String?>{
        'city': intakeState.city?.trim(),
        'district': intakeState.district?.trim(),
        'neighborhood': intakeState.neighborhood?.trim(),
        'categoryId': categoryId,
        'categoryName': intakeState.categoryConfig.label,
        'serviceId': serviceId.isEmpty ? null : serviceId,
        'serviceName': serviceName.isEmpty ? null : serviceName,
      };

      debugPrint(
        '[JOB_CREATE] callable $_createCustomerJobFunctionName start '
        'region=$_customerJobFunctionsRegion jobId=$jobId '
        'payloadKeys=${callablePayload.keys.toList()} debug=$submitDebug',
      );

      try {
        final functions = FirebaseFunctions.instanceFor(
          region: _customerJobFunctionsRegion,
        );
        final response = await functions
            .httpsCallable(_createCustomerJobFunctionName)
            .call(callablePayload);
        final rawData = response.data;
        if (rawData is! Map) {
          throw CustomerJobCreateFailure(
            userMessage:
                'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
            methodName: 'FirestoreService.createJobWithMedia',
            functionName: _createCustomerJobFunctionName,
            region: _customerJobFunctionsRegion,
            functionCalled: true,
            reasonCode: 'invalid_response',
            firebaseCode: 'invalid-response',
            firebaseMessage: 'Callable response is not a map: $rawData',
            payloadKeys: callablePayload.keys.toList(),
            location: submitDebug,
            category: {
              'categoryId': categoryId,
              'categoryName': intakeState.categoryConfig.label,
            },
            service: {
              'serviceId': serviceId.isEmpty ? null : serviceId,
              'serviceName': serviceName.isEmpty ? null : serviceName,
            },
            authUid: uid,
            authEmail: customer.email ?? authUser?.email,
            userType: customer.userType,
            roles: customer.roles,
          );
        }
        final data = Map<String, dynamic>.from(rawData);
        final createdJobId = data['jobId'] as String? ?? jobId;
        final needsPhoneVerification = data['needsPhoneVerification'] == true;
        final createdRequiresDiscovery = data['requiresDiscovery'] == true;

        if (createdRequiresDiscovery) {
          debugPrint('JOB_CREATED_DISCOVERY_REQUIRED jobId=$createdJobId');
        } else {
          debugPrint('JOB_CREATED_OPEN jobId=$createdJobId');
        }

        if (isCustomerTest) {
          debugPrint('CUSTOMER_TEST_JOB_CREATE_SUCCESS jobId=$createdJobId');
        }

        JobMarketplaceDiagnostics.logCreatedJob(
          jobId: createdJobId,
          customerId: uid,
          customerName: publicName,
          category: intakeState.categoryConfig.label,
          city: intakeState.city!.trim(),
          district: intakeState.district!.trim(),
          status: data['status'] as String? ?? initialStatus,
          offerStatus: data['offerStatus'] as String? ?? offerStatus,
          fullAddressPresent: fullAddress.isNotEmpty,
        );
        unawaited(
          AnalyticsService.instance.logJobCreated(
            category: categoryId,
            requiresDiscovery: createdRequiresDiscovery,
          ),
        );

        return JobCreateResult(
          jobId: createdJobId,
          needsPhoneVerification: needsPhoneVerification,
          requiresDiscovery: createdRequiresDiscovery,
        );
      } on FirebaseFunctionsException catch (e, st) {
        JobCreateDiagnostics.logFailure(
          flow: 'createJobWithMedia/callable',
          error: e,
          stack: st,
        );
        debugPrint(
          '[JOB_CREATE] callable failed jobId=$jobId '
          'function=$_createCustomerJobFunctionName region=$_customerJobFunctionsRegion '
          'code=${e.code} message=${e.message} details=${e.details}\n$st',
        );
        if (isCustomerTest) {
          debugPrint(
            'CUSTOMER_TEST_JOB_CREATE_CALLABLE_FAILED code=${e.code} details=${e.details}',
          );
        }
        final storagePaths = mediaForFirestore
            .map((item) => item['storagePath'] as String?)
            .whereType<String>()
            .where((path) => path.isNotEmpty)
            .toList();
        await uploadService.deleteUploadedMedia(storagePaths);

        throw CustomerJobCreateFailure.fromFunctionsException(
          error: e,
          methodName: 'FirestoreService.createJobWithMedia',
          functionName: _createCustomerJobFunctionName,
          region: _customerJobFunctionsRegion,
          payloadKeys: callablePayload.keys.toList(),
          location: submitDebug,
          category: {
            'categoryId': categoryId,
            'categoryName': intakeState.categoryConfig.label,
          },
          service: {
            'serviceId': serviceId.isEmpty ? null : serviceId,
            'serviceName': serviceName.isEmpty ? null : serviceName,
          },
          authUid: uid,
          authEmail: customer.email ?? authUser?.email,
          userType: customer.userType,
          roles: customer.roles,
        );
      } on CustomerJobCreateFailure {
        rethrow;
      } catch (e, st) {
        JobCreateDiagnostics.logFailure(
          flow: 'createJobWithMedia/callable',
          error: e,
          stack: st,
        );
        debugPrint(
          '[JOB_CREATE] callable unexpected failure jobId=$jobId: $e\n$st',
        );
        final storagePaths = mediaForFirestore
            .map((item) => item['storagePath'] as String?)
            .whereType<String>()
            .where((path) => path.isNotEmpty)
            .toList();
        await uploadService.deleteUploadedMedia(storagePaths);
        throw CustomerJobCreateFailure(
          userMessage:
              'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
          methodName: 'FirestoreService.createJobWithMedia',
          functionName: _createCustomerJobFunctionName,
          region: _customerJobFunctionsRegion,
          functionCalled: true,
          firebaseMessage: e.toString(),
          payloadKeys: callablePayload.keys.toList(),
          location: submitDebug,
          category: {
            'categoryId': categoryId,
            'categoryName': intakeState.categoryConfig.label,
          },
          service: {
            'serviceId': serviceId.isEmpty ? null : serviceId,
            'serviceName': serviceName.isEmpty ? null : serviceName,
          },
          authUid: uid,
          authEmail: customer.email ?? authUser?.email,
          userType: customer.userType,
          roles: customer.roles,
          debugDetails: {'error': e.toString()},
        );
      }
    } catch (e) {
      if (e is Exception) rethrow;
      debugPrint('CUSTOMER_TEST_JOB_CREATE_FAILED error=$e');
      throw Exception('Talep oluşturulamadı. Lütfen tekrar deneyin.');
    }
  }

  Future<String> createJobAsAdmin({
    required JobCard job,
    required String adminId,
    String? impersonatedProviderId,
  }) async {
    try {
      final payload = _jobWritePayload(job);
      payload['createdByAdminId'] = adminId;
      if (impersonatedProviderId != null) {
        payload['impersonatedProviderId'] = impersonatedProviderId;
      }
      final docRef = await _firestore.collection('jobs').add(payload);
      await docRef.update({'id': docRef.id});
      return docRef.id;
    } catch (e) {
      throw Exception('Admin iş oluşturulamadı: $e');
    }
  }

  Future<JobCard?> getJobById(
    String jobId, {
    String? viewerUid,
    bool isStaffViewer = false,
  }) async {
    try {
      final doc = await _firestore.collection('jobs').doc(jobId).get();
      if (doc.exists) {
        final merged = await _mergePrivateCustomerMap(
          jobId,
          {'id': doc.id, ...doc.data()!},
          viewerUid: viewerUid,
          isStaffViewer: isStaffViewer,
        );
        return _mapJobForViewer(
          merged,
          viewerUid: viewerUid,
          isStaffViewer: isStaffViewer,
        );
      }
      return null;
    } catch (e) {
      throw Exception('İş bilgisi alınamadı: $e');
    }
  }

  Stream<List<JobCard>> getCustomerJobs(String customerId) {
    return _firestore
        .collection('jobs')
        .where('customerId', isEqualTo: customerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return JobCard.fromMap({'id': doc.id, ...doc.data()});
          }).toList();
        });
  }

  Stream<List<JobCard>> getPendingJobs({String? viewerUid}) {
    debugPrint('PROVIDER_OPEN_JOBS_QUERY_STARTED viewerUid=$viewerUid');
    return _watchProviderOpenJobQueries(viewerUid: viewerUid);
  }

  static const int _adminLiveJobsQueryLimit = 300;

  static const List<String> _adminActiveWorkflowStatuses = [
    'payment_pending',
    'offer_accepted',
    // Set by the iyzico callback the moment a payment is verified; without it
    // a paid job vanished from the admin CRM (2026-10-03, first real payment).
    'payment_received',
    'provider_on_the_way',
    'provider_arrived',
    'work_started',
    'work_completed',
    'otp_pending',
    'active',
    'inProgress',
  ];

  static const List<String> _adminAttentionStatuses = [
    'disputed',
    'discovery_required',
  ];

  Query<Map<String, dynamic>> _adminLiveJobsByActiveWorkflowQuery() {
    return _firestore
        .collection('jobs')
        .where('status', whereIn: _adminActiveWorkflowStatuses)
        .orderBy('updatedAt', descending: true)
        .limit(_adminLiveJobsQueryLimit);
  }

  Query<Map<String, dynamic>> _adminLiveJobsByActiveWorkflowFallbackQuery() {
    return _firestore
        .collection('jobs')
        .where('status', whereIn: _adminActiveWorkflowStatuses)
        .limit(_adminLiveJobsQueryLimit);
  }

  Query<Map<String, dynamic>> _adminLiveJobsByAttentionQuery() {
    return _firestore
        .collection('jobs')
        .where('status', whereIn: _adminAttentionStatuses)
        .orderBy('updatedAt', descending: true)
        .limit(_adminLiveJobsQueryLimit);
  }

  Query<Map<String, dynamic>> _adminLiveJobsByAttentionFallbackQuery() {
    return _firestore
        .collection('jobs')
        .where('status', whereIn: _adminAttentionStatuses)
        .limit(_adminLiveJobsQueryLimit);
  }

  Query<Map<String, dynamic>> _adminLiveJobsByRecentQuery() {
    final cutoff = Timestamp.fromDate(
      DateTime.now().subtract(const Duration(days: _listingLifetimeDays)),
    );
    return _firestore
        .collection('jobs')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .limit(_adminLiveJobsQueryLimit);
  }

  List<JobCard> _mapAdminLiveJobDocs(
    List<QueryDocumentSnapshot<Map<String, dynamic>>> docs,
  ) {
    final jobs = <JobCard>[];
    for (final doc in docs) {
      final raw = {'id': doc.id, ...doc.data()};
      jobs.add(_mapJobForViewer(raw, isStaffViewer: true));
    }
    return jobs;
  }

  Stream<List<JobCard>> _watchAdminLiveJobQueries() {
    final controller = StreamController<List<JobCard>>();
    final byStatus = <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byRecent = <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byStatusFallback =
        <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byActiveWorkflow =
        <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byActiveWorkflowFallback =
        <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byAttention = <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    final byAttentionFallback =
        <String, QueryDocumentSnapshot<Map<String, dynamic>>>{};
    var statusFallbackActive = false;
    var activeWorkflowFallbackActive = false;
    var attentionFallbackActive = false;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? statusSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? recentSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? fallbackSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? activeSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? activeFallbackSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? attentionSub;
    StreamSubscription<QuerySnapshot<Map<String, dynamic>>>?
    attentionFallbackSub;

    void emitMerged() {
      // Staff CRM stream: managed ("Cleanza Halletsin") jobs must show here —
      // staff are the ones who dispatch them.
      final docs = _mergeProviderOpenJobDocs([
        ...byStatus.values,
        ...byRecent.values,
        ...byStatusFallback.values,
        ...byActiveWorkflow.values,
        ...byActiveWorkflowFallback.values,
        ...byAttention.values,
        ...byAttentionFallback.values,
      ], includeCleanzaManaged: true);
      final jobs = _mapAdminLiveJobDocs(docs);
      debugPrint('ADMIN_LIVE_JOBS_STREAM_COUNT count=${jobs.length}');
      controller.add(jobs);
    }

    void ingest(
      QuerySnapshot<Map<String, dynamic>> snapshot,
      String prefix,
      Map<String, QueryDocumentSnapshot<Map<String, dynamic>>> target,
    ) {
      target
        ..clear()
        ..addEntries(snapshot.docs.map((doc) => MapEntry(doc.id, doc)));
      debugPrint(
        'ADMIN_LIVE_JOBS_QUERY_${prefix}_COUNT count=${snapshot.docs.length}',
      );
      emitMerged();
    }

    void handleStreamError(Object error, String label) {
      debugPrint('ADMIN_STREAM_ERROR source=$label error=$error');
      if (error is FirebaseException && error.code == 'permission-denied') {
        debugPrint('ADMIN_PERMISSION_DENIED source=$label');
      }
      controller.addError(error);
    }

    void startStatusFallback() {
      if (statusFallbackActive) return;
      statusFallbackActive = true;
      fallbackSub = _providerOpenJobsByStatusFallbackQuery().snapshots().listen(
        (snapshot) => ingest(snapshot, 'BY_STATUS_FALLBACK', byStatusFallback),
        onError: (Object error) =>
            handleStreamError(error, 'BY_STATUS_FALLBACK'),
      );
    }

    statusSub = _providerOpenJobsByStatusQuery().snapshots().listen(
      (snapshot) => ingest(snapshot, 'BY_STATUS', byStatus),
      onError: (Object error) {
        handleStreamError(error, 'BY_STATUS');
        startStatusFallback();
      },
    );

    recentSub = _adminLiveJobsByRecentQuery().snapshots().listen(
      (snapshot) => ingest(snapshot, 'BY_RECENT', byRecent),
      onError: (Object error) => handleStreamError(error, 'BY_RECENT'),
    );

    void startActiveWorkflowFallback() {
      if (activeWorkflowFallbackActive) return;
      activeWorkflowFallbackActive = true;
      activeFallbackSub = _adminLiveJobsByActiveWorkflowFallbackQuery()
          .snapshots()
          .listen(
            (snapshot) => ingest(
              snapshot,
              'BY_ACTIVE_WORKFLOW_FALLBACK',
              byActiveWorkflowFallback,
            ),
            onError: (Object error) =>
                handleStreamError(error, 'BY_ACTIVE_WORKFLOW_FALLBACK'),
          );
    }

    activeSub = _adminLiveJobsByActiveWorkflowQuery().snapshots().listen(
      (snapshot) => ingest(snapshot, 'BY_ACTIVE_WORKFLOW', byActiveWorkflow),
      onError: (Object error) {
        handleStreamError(error, 'BY_ACTIVE_WORKFLOW');
        startActiveWorkflowFallback();
      },
    );

    void startAttentionFallback() {
      if (attentionFallbackActive) return;
      attentionFallbackActive = true;
      attentionFallbackSub = _adminLiveJobsByAttentionFallbackQuery()
          .snapshots()
          .listen(
            (snapshot) =>
                ingest(snapshot, 'BY_ATTENTION_FALLBACK', byAttentionFallback),
            onError: (Object error) =>
                handleStreamError(error, 'BY_ATTENTION_FALLBACK'),
          );
    }

    attentionSub = _adminLiveJobsByAttentionQuery().snapshots().listen(
      (snapshot) => ingest(snapshot, 'BY_ATTENTION', byAttention),
      onError: (Object error) {
        handleStreamError(error, 'BY_ATTENTION');
        startAttentionFallback();
      },
    );

    controller.onCancel = () async {
      await statusSub?.cancel();
      await recentSub?.cancel();
      await fallbackSub?.cancel();
      await activeSub?.cancel();
      await activeFallbackSub?.cancel();
      await attentionSub?.cancel();
      await attentionFallbackSub?.cancel();
    };

    return controller.stream;
  }

  Stream<List<JobCard>> watchAdminLiveJobs() {
    debugPrint('ADMIN_LIVE_JOBS_STREAM_STARTED');
    return _watchAdminLiveJobQueries();
  }

  Stream<List<JobCard>> watchAdminLiveUrgentJobs() {
    final cutoff = _listingCutoffTimestamp();
    return _firestore
        .collection('jobs')
        .where('priority', isEqualTo: 'urgent')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .limit(100)
        .snapshots()
        .handleError((Object error, StackTrace stack) {
          debugPrint('ADMIN_STREAM_ERROR source=urgent_jobs error=$error');
          if (error is FirebaseException && error.code == 'permission-denied') {
            debugPrint('ADMIN_PERMISSION_DENIED source=urgent_jobs');
          }
        })
        .map((snapshot) {
          return snapshot.docs
              .map(
                (doc) => _mapJobForViewer({
                  'id': doc.id,
                  ...doc.data(),
                }, isStaffViewer: true),
              )
              .where(
                (job) =>
                    !JobStatusMapper.isTerminal(job.firestoreStatus, job: job),
              )
              .toList();
        });
  }

  Stream<List<Map<String, dynamic>>> watchAdminLiveOffers() {
    debugPrint('ADMIN_LIVE_OFFERS_STREAM_STARTED');
    final cutoff = Timestamp.fromDate(
      DateTime.now().subtract(const Duration(days: _listingLifetimeDays)),
    );
    return _firestore
        .collection('offers')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .limit(500)
        .snapshots()
        .handleError((Object error, StackTrace stack) {
          debugPrint('ADMIN_STREAM_ERROR source=offers error=$error');
          if (error is FirebaseException && error.code == 'permission-denied') {
            debugPrint('ADMIN_PERMISSION_DENIED source=offers');
          }
        })
        .map((snapshot) {
          final offers = snapshot.docs
              .map((doc) => {'id': doc.id, ...doc.data()})
              .toList();
          debugPrint('ADMIN_LIVE_OFFERS_STREAM_COUNT count=${offers.length}');
          return offers;
        });
  }

  Stream<JobCard?> watchJobById(
    String jobId, {
    String? viewerUid,
    bool isStaffViewer = false,
  }) {
    return _firestore.collection('jobs').doc(jobId).snapshots().asyncMap((
      doc,
    ) async {
      if (!doc.exists || doc.data() == null) return null;
      final merged = await _mergePrivateCustomerMap(
        jobId,
        {'id': doc.id, ...doc.data()!},
        viewerUid: viewerUid,
        isStaffViewer: isStaffViewer,
      );
      return _mapJobForViewer(
        merged,
        viewerUid: viewerUid,
        isStaffViewer: isStaffViewer,
      );
    });
  }

  Future<UserModel?> getUserByEmail(String email) async {
    final normalized = email.trim().toLowerCase();
    final snapshot = await _firestore
        .collection('users')
        .where('email', isEqualTo: normalized)
        .limit(1)
        .get();
    if (snapshot.docs.isEmpty) return null;
    final uid = snapshot.docs.first.id;
    return getUser(uid);
  }

  Future<ProviderJobMatchDiagnosticResult?>
  diagnoseLatestCustomerProviderMatch({
    required String customerEmail,
    required String providerEmail,
  }) async {
    final customer = await getUserByEmail(customerEmail);
    final provider = await getUserByEmail(providerEmail);
    if (customer == null || provider == null) return null;

    DocumentSnapshot<Map<String, dynamic>>? latestDoc;
    try {
      final jobsSnap = await _firestore
          .collection('jobs')
          .where('customerId', isEqualTo: customer.uid)
          .orderBy('createdAt', descending: true)
          .limit(1)
          .get();
      if (jobsSnap.docs.isNotEmpty) latestDoc = jobsSnap.docs.first;
    } catch (e) {
      debugPrint('FIRESTORE_SERVICE_LATEST_JOB_ORDERED_QUERY_FAILED error=$e');
      final fallback = await _firestore
          .collection('jobs')
          .where('customerId', isEqualTo: customer.uid)
          .get();
      final sorted = fallback.docs.toList()
        ..sort((a, b) {
          final aDate = a.data()['createdAt'];
          final bDate = b.data()['createdAt'];
          if (aDate is Timestamp && bDate is Timestamp) {
            return bDate.compareTo(aDate);
          }
          return 0;
        });
      if (sorted.isNotEmpty) latestDoc = sorted.first;
    }

    if (latestDoc == null) return null;

    final doc = latestDoc;
    final data = doc.data();
    if (data == null) return null;
    final raw = {'id': doc.id, ...data};
    final rawJob = JobCard.fromMap(raw);
    final mappedJob = _mapJobForViewer(raw, viewerUid: provider.uid);

    final fetchedIds = await _fetchProviderOpenJobDocIds(
      viewerUid: provider.uid,
    );
    final fetchedByQuery = fetchedIds.contains(rawJob.id);
    debugPrint(
      'PROVIDER_OPEN_JOBS_QUERY_DIAGNOSTIC jobId=${rawJob.id} fetched=$fetchedByQuery '
      'candidateCount=${fetchedIds.length}',
    );

    return ProviderJobMatchDiagnostic.evaluate(
      provider: provider,
      rawJob: rawJob,
      mappedJob: mappedJob,
      jobFetchedByProviderQuery: fetchedByQuery,
      passedClientPrefilter: !JobStatusMapper.isTerminal(
        rawJob.firestoreStatus,
        job: rawJob,
      ),
    );
  }

  String _resolveCustomerPublicName(UserModel customer, User? authUser) {
    final public = PublicDisplayName.forUser(customer);
    if (public != PublicDisplayName.customerFallback) return public;
    return PublicDisplayName.fromLegacyDisplayName(
      authUser?.displayName ?? customer.displayName,
    );
  }

  Future<void> saveUserProfileNames({
    required String uid,
    required String firstName,
    required String lastName,
    String? bio,
    String? city,
    String? district,
  }) async {
    debugPrint('PROFILE_SAVE_STARTED uid=$uid');
    final validationError = RealNameValidation.validateProfileNames(
      firstName: firstName,
      lastName: lastName,
    );
    if (validationError != null) {
      debugPrint('NAME_VALIDATION_FAILED uid=$uid reason=$validationError');
      throw Exception(validationError);
    }

    final first = RealNameValidation.tidy(firstName.trim());
    final last = RealNameValidation.tidy(lastName.trim());
    final publicDisplayName = PublicDisplayName.build(
      firstName: first,
      lastName: last,
    );
    final displayName = '$first $last'.trim();

    final payload = <String, dynamic>{
      'firstName': first,
      'lastName': last,
      'displayName': displayName,
      // CRM, contracts and calls read this one first.
      'fullName': displayName,
      'publicDisplayName': publicDisplayName,
      'profileCompleted': true,
      'updatedAt': FieldValue.serverTimestamp(),
    };
    if (bio != null) payload['bio'] = bio.trim();
    if (city != null && city.trim().isNotEmpty) payload['city'] = city.trim();
    if (district != null && district.trim().isNotEmpty) {
      payload['district'] = district.trim();
    }

    try {
      await _firestore
          .collection('users')
          .doc(uid)
          .set(payload, SetOptions(merge: true));
      debugPrint(
        'PROFILE_SAVE_SUCCESS uid=$uid publicDisplayName=$publicDisplayName',
      );
    } catch (e, st) {
      debugPrint('PROFILE_SAVE_FAILED uid=$uid error=$e\n$st');
      rethrow;
    }
  }

  /// Uploads a new profile photo and points `users/{uid}.photoUrl` at it.
  /// Web-safe: takes raw bytes (from an [XFile]/image_picker pick) rather
  /// than a `dart:io.File`, which does not work on Flutter Web.
  Future<String> uploadProfilePhoto({
    required String uid,
    required Uint8List bytes,
    required String contentType,
  }) async {
    debugPrint('PROFILE_PHOTO_UPLOAD_STARTED uid=$uid size=${bytes.length}');
    try {
      final path =
          'users/$uid/profile/${DateTime.now().millisecondsSinceEpoch}.jpg';
      final ref = FirebaseStorage.instance.ref().child(path);
      final task = ref.putData(
        bytes,
        SettableMetadata(contentType: contentType),
      );
      final snapshot = await task;
      final url = await snapshot.ref.getDownloadURL();

      await _firestore.collection('users').doc(uid).set({
        'photoUrl': url,
        'updatedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));

      debugPrint('PROFILE_PHOTO_UPLOAD_SUCCESS uid=$uid');
      return url;
    } catch (e, st) {
      debugPrint('PROFILE_PHOTO_UPLOAD_FAILED uid=$uid error=$e\n$st');
      rethrow;
    }
  }

  /// Records the one-time individual/corporate choice a brand-new customer
  /// makes right after their first successful auth (see
  /// account_type_choice_sheet.dart). Never overwrites an existing value —
  /// callers must not re-ask an existing user (2026-09-28).
  Future<void> setCustomerType({
    required String uid,
    required String customerType,
  }) async {
    await _firestore.collection('users').doc(uid).set({
      'customerType': customerType,
      'updatedAt': FieldValue.serverTimestamp(),
    }, SetOptions(merge: true));
  }

  /// Uploads a provider verification document (identity, address, criminal
  /// record, company info, or a regulated-category document) to a
  /// PII-locked Storage path and denormalizes its status onto the user doc.
  Future<String> uploadVerificationDocument({
    required String uid,
    required String docType,
    required Uint8List bytes,
    required String contentType,
  }) async {
    debugPrint(
      'VERIFICATION_DOC_UPLOAD_STARTED uid=$uid docType=$docType size=${bytes.length}',
    );
    try {
      final extension = contentType == 'application/pdf' ? 'pdf' : 'jpg';
      final path = 'users/$uid/verificationDocuments/$docType.$extension';
      final ref = FirebaseStorage.instance.ref().child(path);
      final task = ref.putData(
        bytes,
        SettableMetadata(contentType: contentType),
      );
      final snapshot = await task;
      final url = await snapshot.ref.getDownloadURL();

      await _firestore.collection('users').doc(uid).set({
        'verificationDocuments': {
          docType: {
            'url': url,
            'uploadedAt': FieldValue.serverTimestamp(),
            'status': 'pending',
          },
        },
        'updatedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));

      debugPrint('VERIFICATION_DOC_UPLOAD_SUCCESS uid=$uid docType=$docType');
      return url;
    } catch (e, st) {
      debugPrint(
        'VERIFICATION_DOC_UPLOAD_FAILED uid=$uid docType=$docType error=$e\n$st',
      );
      rethrow;
    }
  }

  Future<void> publishJobAfterPhoneVerification(String jobId) async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) {
      throw Exception('Bu işlem için müşteri hesabı gerekir.');
    }

    debugPrint('JOB_PUBLISH_STARTED jobId=$jobId uid=$uid');
    final docRef = _firestore.collection('jobs').doc(jobId);
    final snap = await docRef.get();
    if (!snap.exists || snap.data() == null) {
      throw Exception('İş talebi bulunamadı.');
    }
    final data = snap.data()!;
    final ownerId = data['customerId'] as String? ?? data['userId'] as String?;
    if (ownerId != uid) {
      throw Exception('Bu işlem için müşteri hesabı gerekir.');
    }

    final requiresDiscovery =
        data['requiresDiscovery'] == true ||
        data['discoveryRequired'] == true ||
        data['status'] == JobStatusValue.discoveryRequired ||
        data['status'] == 'kesif_bekliyor';
    final nextStatus = requiresDiscovery
        ? JobStatusValue.discoveryRequired
        : 'open';
    final nextOfferStatus = requiresDiscovery
        ? JobOfferStatus.lockedUntilDiscovery
        : JobOfferStatus.waitingOffers;

    try {
      await docRef.update({
        'status': nextStatus,
        'phoneVerified': true,
        'offerStatus': nextOfferStatus,
        'publishedAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });
      debugPrint('JOB_PUBLISH_SUCCESS jobId=$jobId');
    } catch (e, st) {
      debugPrint('JOB_PUBLISH_FAILED jobId=$jobId error=$e\n$st');
      rethrow;
    }
  }

  String _resolveCustomerName(UserModel customer, User? authUser) {
    final candidates = [
      customer.displayName,
      authUser?.displayName,
      customer.email,
      authUser?.email,
    ];
    for (final value in candidates) {
      if (value != null && value.trim().isNotEmpty) {
        return value.trim();
      }
    }
    return 'Müşteri';
  }

  Stream<List<JobCard>> getJobsByCategory(
    String category, {
    String? viewerUid,
  }) {
    final cutoff = _listingCutoffTimestamp();
    return _firestore
        .collection('jobs')
        .where('category', isEqualTo: category)
        .where('status', isEqualTo: 'pending')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map(
                (doc) => _mapJobForViewer({
                  'id': doc.id,
                  ...doc.data(),
                }, viewerUid: viewerUid),
              )
              .toList();
        });
  }

  Stream<List<JobCard>> getUrgentJobs({String? viewerUid}) {
    final cutoff = _listingCutoffTimestamp();
    return _firestore
        .collection('jobs')
        .where('priority', isEqualTo: 'urgent')
        .where('status', isEqualTo: 'pending')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map(
                (doc) => _mapJobForViewer({
                  'id': doc.id,
                  ...doc.data(),
                }, viewerUid: viewerUid),
              )
              .toList();
        });
  }

  Stream<List<JobCard>> getProviderJobs(String providerId) {
    return _firestore
        .collection('jobs')
        .where('providerId', isEqualTo: providerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .asyncMap((snapshot) async {
          final jobs = <JobCard>[];
          for (final doc in snapshot.docs) {
            final merged = await _mergePrivateCustomerMap(doc.id, {
              'id': doc.id,
              ...doc.data(),
            }, viewerUid: providerId);
            jobs.add(_mapJobForViewer(merged, viewerUid: providerId));
          }
          return jobs;
        });
  }

  Future<void> updateJob(JobCard job) async {
    try {
      await _firestore
          .collection('jobs')
          .doc(job.id)
          .update(job.copyWith(updatedAt: DateTime.now()).toMap());
    } catch (e) {
      throw Exception('İş güncellenemedi: $e');
    }
  }

  Future<void> deleteJob(String jobId) async {
    try {
      await _firestore.collection('jobs').doc(jobId).delete();
    } catch (e) {
      throw Exception('İş silinemedi: $e');
    }
  }

  Future<void> assignProviderToJob(String jobId, String providerId) async {
    try {
      await _firestore.collection('jobs').doc(jobId).update({
        'providerId': providerId,
        'status': 'active',
        'updatedAt': DateTime.now(),
      });
    } catch (e) {
      throw Exception('Usta ataması yapılamadı: $e');
    }
  }

  Future<void> updateJobStatus(String jobId, JobStatus status) async {
    try {
      await _firestore.collection('jobs').doc(jobId).update({
        'status': status.toString().split('.').last,
        'updatedAt': DateTime.now(),
        if (status == JobStatus.completed) 'completedDate': DateTime.now(),
      });
    } catch (e) {
      throw Exception('İş durumu güncellenemedi: $e');
    }
  }

  Future<void> markPaymentReceived(String jobId) async {
    try {
      final job = await getJobById(jobId);
      final update = <String, dynamic>{
        'paymentStatus': PaymentStatus.odemeAlindi.toString().split('.').last,
        'paymentStage': PaymentStage.cleanzaEscrow.toString().split('.').last,
        'addressLocked': false,
        'fullAddressHidden': false,
        'addressHiddenUntilPayment': false,
        'updatedAt': DateTime.now(),
        'lastStatusAt': FieldValue.serverTimestamp(),
      };

      if (job != null) {
        final resolved = JobStatusMapper.resolveStatus(job);
        if (resolved == JobStatusValue.paymentPending ||
            job.firestoreStatus == JobStatusValue.paymentPending) {
          update['status'] = JobStatusValue.offerAccepted;
        }
      }

      await _firestore.collection('jobs').doc(jobId).update(update);
    } catch (e) {
      throw Exception('Ödeme bilgisi güncellenemedi: $e');
    }
  }

  Future<void> updatePaymentStage({
    required String jobId,
    required PaymentStage stage,
    JobStatus? status,
    PaymentStatus? paymentStatus,
  }) async {
    try {
      await _firestore.collection('jobs').doc(jobId).update({
        'paymentStage': stage.toString().split('.').last,
        if (status != null) 'status': status.toString().split('.').last,
        if (paymentStatus != null)
          'paymentStatus': paymentStatus.toString().split('.').last,
        'updatedAt': DateTime.now(),
        if (status == JobStatus.completed) 'completedDate': DateTime.now(),
      });
    } catch (e) {
      throw Exception('Ödeme aşaması güncellenemedi: $e');
    }
  }

  Future<void> releasePayment(String jobId) async {
    final job = await getJobById(jobId);
    if (job == null) {
      throw Exception('İş bulunamadı');
    }

    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_CLICKED jobId=$jobId via=releasePayment',
    );
    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_PAYMENT_STATUS=${job.paymentStatus.name}',
    );
    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_PAYMENT_PROVIDER=${job.paymentProvider}',
    );
    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_IS_MOCK_PAYMENT=${MockPaymentCompletionPolicy.isMockPaymentJob(job)}',
    );

    if (!MockPaymentCompletionPolicy.isMockPaymentJob(job)) {
      MockPaymentCompletionPolicy.log(
        'JOB_COMPLETE_RELEASE_PAYMENT_BLOCKED_NON_MOCK jobId=$jobId',
      );
      throw Exception(
        MockPaymentCompletionPolicy.providerReleasePendingMessage(),
      );
    }

    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_RELEASE_PAYMENT_STARTED jobId=$jobId mock=true',
    );
    await MockPaymentCompletionService().completeMockJob(job);
    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_SUCCESS jobId=$jobId mock=true',
    );
  }

  Future<void> openDispute(String jobId) async {
    await updatePaymentStage(
      jobId: jobId,
      stage: PaymentStage.dispute,
      status: JobStatus.active,
      paymentStatus: PaymentStatus.odemeAlindi,
    );
  }

  Future<void> updateUser(UserModel user) async {
    try {
      await _firestore
          .collection('users')
          .doc(user.uid)
          .update(user.copyWith(updatedAt: DateTime.now()).toMap());
    } catch (e) {
      throw Exception('Kullanıcı güncellenemedi: $e');
    }
  }

  /// Opens the province the device is in for bids for
  /// [UserModel.travelCityDays] days. The server finds the province from the
  /// position and saves only its name; the usta cannot name one.
  Future<void> openProviderTravelCity(DevicePosition position) =>
      _setProviderTravelCity({
        'latitude': position.latitude,
        'longitude': position.longitude,
        'accuracy': position.accuracy,
        'mocked': position.mocked,
      });

  Future<void> closeProviderTravelCity() =>
      _setProviderTravelCity({'close': true});

  Future<void> _setProviderTravelCity(Map<String, dynamic> data) =>
      FirebaseFunctions.instance
          .httpsCallable('setProviderTravelCity')
          .call<void>(data);

  Future<void> markPhoneVerified({
    required String uid,
    required String phoneNumber,
  }) async {
    try {
      await syncPhoneVerificationFields(uid: uid, phoneNumberE164: phoneNumber);
    } catch (e) {
      throw Exception('Telefon doğrulaması kaydedilemedi: $e');
    }
  }

  Future<Map<String, dynamic>?> getUserDocMap(String uid) async {
    try {
      final doc = await _firestore
          .collection('users')
          .doc(uid)
          .get(FirestoreBootstrap.userReadOptions);
      if (!doc.exists) return null;
      return doc.data();
    } catch (e) {
      throw Exception('Kullanıcı belgesi alınamadı: $e');
    }
  }

  /// Server-authoritative user read for security-sensitive login decisions.
  /// Never falls back to the local cache.
  Future<Map<String, dynamic>?> getUserDocMapFromServer(String uid) async {
    try {
      final doc = await _firestore
          .collection('users')
          .doc(uid)
          .get(const GetOptions(source: Source.server));
      if (!doc.exists) return null;
      return doc.data();
    } catch (e) {
      throw Exception('Sunucu kullanıcı bilgisi okunamadı: $e');
    }
  }

  Future<Map<String, dynamic>?> getProviderDocMap(String uid) async {
    try {
      final doc = await _firestore.collection('providers').doc(uid).get();
      if (!doc.exists) return null;
      return doc.data();
    } catch (e) {
      debugPrint('FIRESTORE_SERVICE_GET_PROVIDER_DOC_FAILED uid=$uid error=$e');
      return null;
    }
  }

  Future<void> syncPhoneVerificationFields({
    required String uid,
    String? phoneNumberE164,
    DateTime? phoneVerifiedAt,
  }) async {
    final normalized =
        TrustValidation.normalizeTurkishPhone(phoneNumberE164) ??
        phoneNumberE164;
    final payload = <String, dynamic>{
      'phoneVerified': true,
      'phoneVerificationRequired': false,
      'updatedAt': FieldValue.serverTimestamp(),
    };

    if (phoneVerifiedAt != null) {
      payload['phoneVerifiedAt'] = phoneVerifiedAt;
    } else {
      payload['phoneVerifiedAt'] = FieldValue.serverTimestamp();
    }

    if (normalized != null && normalized.isNotEmpty) {
      payload['phoneNumber'] = normalized;
      payload['phoneNumberE164'] = normalized;
    }

    await _firestore
        .collection('users')
        .doc(uid)
        .set(payload, SetOptions(merge: true));

    // Providers collection is admin/backend-managed only — firestore.rules
    // hard-denies every client write to it (match /providers/{providerId}:
    // allow create, update, delete: if false), so there is no client-side
    // sync path here.
  }

  Future<UserModel?> getUser(String uid) async {
    try {
      final userDoc = await _firestore
          .collection('users')
          .doc(uid)
          .get(FirestoreBootstrap.userReadOptions);
      if (!userDoc.exists || userDoc.data() == null) {
        return null;
      }

      Map<String, dynamic>? providerData;
      try {
        final providerDoc = await _firestore
            .collection('providers')
            .doc(uid)
            .get();
        if (providerDoc.exists) providerData = providerDoc.data();
      } catch (e) {
        debugPrint('GET_USER_PROVIDER_MERGE_SKIPPED uid=$uid error=$e');
      }

      return UserModel.fromMergedMaps(
        uid: uid,
        userData: userDoc.data()!,
        providerData: providerData,
      );
    } catch (e) {
      throw Exception('Kullanıcı bilgisi alınamadı: $e');
    }
  }

  Stream<UserModel?> getUserStream(String uid) {
    return _mergeUserProfileStream(uid);
  }

  Stream<UserModel?> _mergeUserProfileStream(String uid) {
    final controller = StreamController<UserModel?>();
    DocumentSnapshot<Map<String, dynamic>>? latestUser;
    DocumentSnapshot<Map<String, dynamic>>? latestProvider;

    void emitMerged() {
      if (latestUser == null ||
          !latestUser!.exists ||
          latestUser!.data() == null) {
        controller.add(null);
        return;
      }
      controller.add(
        UserModel.fromMergedMaps(
          uid: uid,
          userData: latestUser!.data()!,
          providerData: latestProvider?.data(),
        ),
      );
    }

    final userSub = _firestore.collection('users').doc(uid).snapshots().listen((
      snapshot,
    ) {
      latestUser = snapshot;
      emitMerged();
    }, onError: controller.addError);

    final providerSub = _firestore
        .collection('providers')
        .doc(uid)
        .snapshots()
        .listen(
          (snapshot) {
            latestProvider = snapshot;
            if (latestUser != null) emitMerged();
          },
          onError: (Object error) {
            debugPrint(
              'GET_USER_STREAM_PROVIDER_LISTEN_FAILED uid=$uid error=$error',
            );
          },
        );

    controller.onCancel = () async {
      await userSub.cancel();
      await providerSub.cancel();
    };

    return controller.stream;
  }

  Stream<List<UserModel>> getPendingProviderApplications() {
    debugPrint(
      'ADMIN_LIVE_PROVIDER_APPLICATIONS_STREAM_STARTED path=users '
      'query=providerStatus==pending_review',
    );
    return _firestore
        .collection('users')
        .where('providerStatus', isEqualTo: 'pending_review')
        .snapshots()
        .handleError((Object error, StackTrace stack) {
          debugPrint(
            'ADMIN_PROVIDER_APPLICATIONS_PERMISSION_DENIED error=$error',
          );
          debugPrint(
            'ADMIN_PROVIDER_APPLICATIONS_PERMISSION_DENIED stack=$stack',
          );
        })
        .map((snapshot) {
          debugPrint(
            'ADMIN_PROVIDER_APPLICATIONS_LOAD_SUCCESS count=${snapshot.docs.length}',
          );
          return snapshot.docs
              .map((doc) => UserModel.fromMap(doc.data()))
              .where((provider) => provider.isPendingProviderApplication)
              .toList()
            ..sort((a, b) {
              final aTime = a.updatedAt ?? a.createdAt;
              final bTime = b.updatedAt ?? b.createdAt;
              return bTime.compareTo(aTime);
            });
        });
  }

  /// Ustas who opened an account but have not finished signing up, newest
  /// first. Firestore cannot ask for a missing `providerStatus`, so this reads
  /// the newest accounts and filters them here.
  Stream<List<UserModel>> getUnfinishedProviderSignups() {
    return _firestore
        .collection('users')
        .orderBy('createdAt', descending: true)
        .limit(200)
        .snapshots()
        .map(
          (snapshot) => snapshot.docs
              .map((doc) => UserModel.fromMap({...doc.data(), 'uid': doc.id}))
              .where((user) => user.isUnfinishedProviderSignup)
              .toList(),
        );
  }

  /// Usta accounts with at least one uploaded document staff have not reviewed
  /// yet (`verificationDocuments.{type}.status == 'pending'`), whatever the
  /// account status is: an approved usta uploads documents too.
  Stream<List<Map<String, dynamic>>> getProvidersWithPendingDocuments() {
    Filter pending(String type) =>
        Filter('verificationDocuments.$type.status', isEqualTo: 'pending');
    return _firestore
        .collection('users')
        // One flat OR (Filter.or takes 2 to 30 filters as separate arguments).
        .where(Function.apply(Filter.or, ProviderDocumentType.all.map(pending).toList()) as Filter)
        .snapshots()
        .map(
          (snapshot) => snapshot.docs
              .map((doc) => {...doc.data(), 'uid': doc.id})
              .toList(),
        );
  }

  /// Anonymous ad-click "name + phone" leads — see
  /// functions/src/marketplace/provider_quick_lead.ts. No model class;
  /// this is a short-lived CRM worklist, not a domain entity.
  Stream<List<Map<String, dynamic>>> getProviderQuickLeads() {
    return _firestore
        .collection('provider_quick_leads')
        .orderBy('createdAt', descending: true)
        .limit(50)
        .snapshots()
        .map(
          (snapshot) => snapshot.docs
              .map((doc) => {'id': doc.id, ...doc.data()})
              .toList(),
        );
  }

  /// "Cleanza Halletsin" requests from the SMS-free customer ad form
  /// (submitCustomerQuickLead) — newest first, staff-only by rules.
  Stream<List<Map<String, dynamic>>> getCustomerQuickLeads() {
    return _firestore
        .collection('customer_quick_leads')
        .orderBy('createdAt', descending: true)
        .limit(50)
        .snapshots()
        .map(
          (snapshot) => snapshot.docs
              .map((doc) => {'id': doc.id, ...doc.data()})
              .toList(),
        );
  }

  Future<StaffModel?> getStaff(String uid) async {
    final staffDocPath = 'staff/$uid';
    try {
      final DocumentSnapshot<Map<String, dynamic>> doc = await _firestore
          .collection('staff')
          .doc(uid)
          .get(const GetOptions(source: Source.server));

      print(
        '[StaffRouting][getStaff] $staffDocPath isFromCache=${doc.metadata.isFromCache} exists=${doc.exists}',
      );

      if (!doc.exists || doc.data() == null) {
        print(
          '[StaffRouting][getStaff] staff doc not found on server: $staffDocPath',
        );
        return null;
      }

      final staff = StaffModel.fromMap(uid, doc.data()!);
      print(
        '[StaffRouting][getStaff] staff doc loaded: $staffDocPath isActive=${staff.isActive}',
      );
      return staff;
    } on FirebaseException catch (e) {
      print(
        '[StaffRouting][getStaff] Firestore error on $staffDocPath: ${e.code} ${e.message}',
      );
      return null;
    }
  }

  Stream<StaffModel?> watchStaff(String uid) {
    return _firestore.collection('staff').doc(uid).snapshots().map((doc) {
      if (!doc.exists || doc.data() == null) return null;
      return StaffModel.fromMap(uid, doc.data()!);
    });
  }

  Future<bool> isActiveStaff(String uid) async {
    try {
      final doc = await _firestore
          .collection('staff')
          .doc(uid)
          .get(const GetOptions(source: Source.server));
      if (!doc.exists) return false;
      final data = doc.data();
      if (data == null) return false;
      return StaffModel.fromMap(uid, data).canAccessCrm;
    } catch (e) {
      debugPrint('FIRESTORE_SERVICE_IS_ACTIVE_STAFF_FAILED uid=$uid error=$e');
      return false;
    }
  }

  Future<bool> canStaffReviewProviders(String staffUid) async {
    final authority = await StaffAuthorityService.resolveCurrent();
    if (authority == null || !authority.canApproveProviders) {
      debugPrint(
        '[ProviderReview] approval allowed=false reason=${authority?.reason ?? 'no authority'}',
      );
      return false;
    }
    if (staffUid.isNotEmpty && authority.authUser.uid != staffUid) {
      debugPrint('[ProviderReview] approval allowed=false uid mismatch');
      return false;
    }
    debugPrint(
      '[ProviderReview] approval allowed=true uid=${authority.authUser.uid}',
    );
    return true;
  }

  Future<AdminAccessCheckResult> checkAdminAccess() async {
    final authUser = await _waitForAuthenticatedUser();
    final uid = authUser?.uid;
    final email = authUser?.email;
    final staffDocPath = uid == null ? 'staff/<no-auth-uid>' : 'staff/$uid';

    debugPrint('AdminAuthCheck current auth uid: $uid');
    debugPrint('AdminAuthCheck current auth email: $email');
    debugPrint('StaffAuthCheck staff doc path: $staffDocPath');

    if (authUser == null || uid == null) {
      debugPrint(
        'StaffAuthCheck resolved isStaff: false (auth not ready or signed out)',
      );
      return AdminAccessCheckResult(
        adminDocPath: staffDocPath,
        docExists: false,
        isAdmin: false,
      );
    }

    try {
      final authority = await StaffAuthorityService.resolveCurrent(
        authUser: authUser,
      );
      final options = Firebase.app().options;
      final staff = authority?.staff;
      final uidRead = await CrmStaffAccessService.readUidDocForAdminCheck(
        authUser.uid,
      );

      final isStaff = authority?.canAccessCrm == true;
      final canApprove = authority?.canApproveProviders == true;

      debugPrint('StaffAuthCheck staff doc exists: ${uidRead.exists}');
      debugPrint('StaffAuthCheck resolved canAccessCrm: $isStaff');
      debugPrint('StaffAuthCheck resolved canApproveProviders: $canApprove');

      return AdminAccessCheckResult(
        uid: uid,
        email: email,
        adminDocPath: staffDocPath,
        docExists: uidRead.exists,
        docData: uidRead.data,
        rawIsActive: staff?.isActive,
        isAdmin: isStaff,
        canApproveProviders: canApprove,
        firebaseProjectId: options.projectId,
        firebaseAppId: options.appId,
        firebaseAuthDomain: options.authDomain,
      );
    } on FirebaseException catch (e) {
      final message = '${e.code}: ${e.message}';
      final options = Firebase.app().options;
      debugPrint('StaffAuthCheck Firestore error: $message');
      return AdminAccessCheckResult(
        uid: uid,
        email: email,
        adminDocPath: staffDocPath,
        docExists: false,
        isAdmin: false,
        firebaseProjectId: options.projectId,
        firebaseAppId: options.appId,
        firebaseAuthDomain: options.authDomain,
        firestoreErrorCode: e.code,
        firestoreErrorMessage: e.message,
        firestoreError: message,
      );
    } catch (e) {
      final message = e.toString();
      final options = Firebase.app().options;
      debugPrint('StaffAuthCheck error: $message');
      return AdminAccessCheckResult(
        uid: uid,
        email: email,
        adminDocPath: staffDocPath,
        docExists: false,
        isAdmin: false,
        firebaseProjectId: options.projectId,
        firebaseAppId: options.appId,
        firebaseAuthDomain: options.authDomain,
        firestoreErrorMessage: message,
        firestoreError: message,
      );
    }
  }

  Future<bool> resolveAdminAccess(String uid) async {
    return isActiveStaff(uid);
  }

  Future<bool> isActiveAdmin(String staffUid) async {
    return canStaffReviewProviders(staffUid);
  }

  Stream<bool> watchActiveAdmin(String uid) {
    return watchStaff(uid).map((staff) => staff?.canAccessCrm == true);
  }

  Future<User?> _waitForAuthenticatedUser({
    Duration timeout = const Duration(seconds: 15),
  }) async {
    final immediate = FirebaseAuth.instance.currentUser;
    if (immediate != null) return immediate;

    try {
      return await FirebaseAuth.instance
          .authStateChanges()
          .firstWhere((user) => user != null)
          .timeout(timeout);
    } catch (_) {
      return FirebaseAuth.instance.currentUser;
    }
  }

  String _resolveProviderReviewStaffUid(String staffUid) {
    final trimmed = staffUid.trim();
    if (trimmed.isNotEmpty) return trimmed;
    return FirebaseAuth.instance.currentUser?.uid ?? '';
  }

  Future<void> updateProviderReviewDecision({
    required String uid,
    required String adminUid,
    required Map<String, dynamic> fields,
  }) async {
    const unauthorizedMessage =
        'Bu işlem yalnızca aktif Cleanza yetkilileri tarafından yapılabilir.';

    final effectiveStaffUid = _resolveProviderReviewStaffUid(adminUid);

    final authorized = await canStaffReviewProviders(effectiveStaffUid);
    if (!authorized) {
      throw Exception(unauthorizedMessage);
    }

    try {
      await _firestore.collection('users').doc(uid).set({
        ...fields,
        'reviewedAt': FieldValue.serverTimestamp(),
        'reviewedBy': effectiveStaffUid,
        'updatedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));
    } on FirebaseException catch (e) {
      if (e.code == 'permission-denied') {
        throw Exception(
          'Firestore erişimi reddedildi. staff/$effectiveStaffUid kaydınızın aktif olduğundan ve canApproveProviders (veya super_admin/admin rolü) izninin açık olduğundan emin olun.',
        );
      }
      throw Exception('Usta inceleme kararı kaydedilemedi: ${e.message}');
    } on Exception catch (e) {
      if (e.toString().contains(unauthorizedMessage)) {
        rethrow;
      }
      throw Exception('Usta inceleme kararı kaydedilemedi: $e');
    }
  }

  Future<void> approveProviderApplication({
    required String uid,
    required String adminUid,
  }) async {
    final authUser = FirebaseAuth.instance.currentUser;
    await updateProviderReviewDecision(
      uid: uid,
      adminUid: _resolveProviderReviewStaffUid(adminUid),
      fields: {
        ...UserModel.approvedProviderReviewFields(),
        'approvedAt': FieldValue.serverTimestamp(),
        'approvedByUid': authUser?.uid,
        'approvedByEmail': authUser?.email,
      },
    );
  }

  Future<void> rejectProviderApplication({
    required String uid,
    required String adminUid,
    String? rejectionReason,
  }) async {
    final authUser = FirebaseAuth.instance.currentUser;
    await updateProviderReviewDecision(
      uid: uid,
      adminUid: _resolveProviderReviewStaffUid(adminUid),
      fields: {
        ...UserModel.rejectedProviderReviewFields(),
        'rejectedAt': FieldValue.serverTimestamp(),
        'rejectedByUid': authUser?.uid,
        'rejectedByEmail': authUser?.email,
        if (rejectionReason != null && rejectionReason.trim().isNotEmpty)
          'rejectionReason': rejectionReason.trim(),
      },
    );
  }

  Future<void> suspendProviderApplication({
    required String uid,
    required String adminUid,
    String? suspensionReason,
  }) async {
    final authUser = FirebaseAuth.instance.currentUser;
    await updateProviderReviewDecision(
      uid: uid,
      adminUid: _resolveProviderReviewStaffUid(adminUid),
      fields: {
        ...UserModel.suspendedProviderReviewFields(),
        'suspendedAt': FieldValue.serverTimestamp(),
        'suspendedByUid': authUser?.uid,
        'suspendedByEmail': authUser?.email,
        if (suspensionReason != null && suspensionReason.trim().isNotEmpty)
          'suspensionReason': suspensionReason.trim(),
      },
    );
  }

  Stream<List<UserModel>> getAllProviders() {
    return _firestore
        .collection('users')
        .where('providerStatus', isEqualTo: 'approved')
        .where('isProviderApproved', isEqualTo: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => UserModel.fromMap(doc.data()))
              .where((provider) => provider.isApprovedProvider)
              .toList();
        });
  }

  Stream<List<UserModel>> getProvidersByCategory(String category) {
    return _firestore
        .collection('users')
        .where('providerStatus', isEqualTo: 'approved')
        .where('isProviderApproved', isEqualTo: true)
        .where('serviceCategories', arrayContains: category)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => UserModel.fromMap(doc.data()))
              .where((provider) => provider.isApprovedProvider)
              .toList();
        });
  }

  Future<List<UserModel>> getNearbyProviders(
    String? city,
    String? district,
  ) async {
    try {
      Query query = _firestore
          .collection('users')
          .where('providerStatus', isEqualTo: 'approved')
          .where('isProviderApproved', isEqualTo: true);

      final snapshot = await query.get();
      final providers = snapshot.docs
          .map((doc) {
            final data = doc.data();
            if (data != null) {
              return UserModel.fromMap(data as Map<String, dynamic>);
            }
            return null;
          })
          .whereType<UserModel>()
          .where((provider) => provider.isApprovedProvider)
          .toList();

      if (city != null &&
          city.isNotEmpty &&
          city.trim().toLowerCase() != 'belirtilmedi') {
        return providers.where((provider) {
          return provider.servesJobLocation(city: city, district: district);
        }).toList();
      }

      return providers;
    } catch (e) {
      throw Exception('Yakındaki ustalar alınamadı: $e');
    }
  }

  Future<List<UserModel>> getEmergencyEligibleProviders({
    String? city,
    String? district,
  }) async {
    return getNearbyProviders(city, district);
  }

  Future<List<UserModel>> getEmergencyMatchingProviders({
    required String category,
    String? city,
    String? district,
  }) async {
    final nearby = await getNearbyProviders(city, district);
    return EmergencyProviderMatcher.filterMatchingProviders(
      nearby,
      category: category,
      city: city,
      district: district,
    );
  }

  Future<List<EmergencyProviderTarget>> getEmergencyProviderTargets({
    required String category,
    String? city,
    String? district,
  }) async {
    final nearby = await getNearbyProviders(city, district);
    return EmergencyProviderMatcher.selectEmergencyTargets(
      nearby,
      category: category,
      city: city,
      district: district,
    );
  }

  Future<List<UserModel>> getUsersByIds(List<String> uids) async {
    if (uids.isEmpty) return const [];
    final unique = uids.toSet().toList();
    final results = <UserModel>[];
    for (final uid in unique) {
      final user = await getUser(uid);
      if (user != null) results.add(user);
    }
    return results;
  }

  Future<void> updateProviderRating(String providerId, double newRating) async {
    try {
      final userDoc = await _firestore
          .collection('users')
          .doc(providerId)
          .get();
      if (userDoc.exists) {
        final currentRating = (userDoc.data()?['rating'] ?? 0.0) as double;
        final totalJobs = (userDoc.data()?['totalJobs'] ?? 0) as int;

        final newAverageRating =
            ((currentRating * totalJobs) + newRating) / (totalJobs + 1);

        await _firestore.collection('users').doc(providerId).update({
          'rating': newAverageRating,
          'totalJobs': totalJobs + 1,
          'updatedAt': DateTime.now(),
        });
      }
    } catch (e) {
      throw Exception('Usta puanı güncellenemedi: $e');
    }
  }

  Stream<List<Map<String, dynamic>>> getAllCategories() {
    return _firestore
        .collection('serviceTypes')
        .where('active', isEqualTo: true)
        .snapshots()
        .map((snapshot) {
          // Found 2026-10-11: `serviceTypes` is empty in production, so the
          // raw snapshot is always empty — but mergeRequiredCategories([])
          // still returns its 3 "always required" categories (Çilingir, Su
          // Arıtma, Demir Doğrama), which made the OLD `categories.isEmpty`
          // check below false and skipped the full 15-category fallback
          // entirely. Every real usta picking a specialty in "Hizmet
          // Alanlarım" saw only those 3 — Elektrik, Montaj and the other 12
          // were simply never offered. Check the RAW snapshot instead.
          if (snapshot.docs.isEmpty) {
            return _getDefaultCategories();
          }

          final categories = mergeRequiredCategories(
            snapshot.docs.map((doc) {
              final data = doc.data();
              return <String, dynamic>{'id': doc.id, ...data};
            }).toList(),
          );

          categories.sort(
            (a, b) => (a['name'] as String? ?? '').compareTo(
              b['name'] as String? ?? '',
            ),
          );

          return categories;
        })
        .handleError((error) {
          debugPrint('Kategori yükleme hatası, fallback kullanılıyor: $error');
          return _getDefaultCategories();
        });
  }

  /// Firestore `serviceTypes` bu üç çekirdek kategoriyi içermiyorsa (canlıda
  /// 12/15 sorunu) varsayılan listeden ekler; id ya da ad eşleşirse dokunmaz.
  static const Set<String> requiredCategoryIds = {
    'cilingir',
    'su_aritma',
    'demir_dograma',
  };

  static List<Map<String, dynamic>> mergeRequiredCategories(
    List<Map<String, dynamic>> categories,
  ) {
    final ids = categories.map((c) => '${c['id']}'.toLowerCase()).toSet();
    final names = categories
        .map((c) => '${c['name'] ?? ''}'.trim().toLowerCase())
        .toSet();
    final merged = [...categories];
    for (final d in defaultCategories()) {
      final id = '${d['id']}'.toLowerCase();
      final name = '${d['name']}'.trim().toLowerCase();
      if (requiredCategoryIds.contains(id) &&
          !ids.contains(id) &&
          !names.contains(name)) {
        merged.add(Map<String, dynamic>.from(d));
      }
    }
    return merged;
  }

  List<Map<String, dynamic>> _getDefaultCategories() => defaultCategories();

  /// Tek kaynak: giriş yapmamış ziyaretçi ve Firestore hatasında kullanılan
  /// 15 kategori (`getDefaultCategories()` de buna bağlıdır).
  static List<Map<String, dynamic>> defaultCategories() {
    return [
      {
        'id': 'temizlik',
        'name': 'Temizlik',
        'active': true,
        'icon': 'cleaning_services_outlined',
      },
      {
        'id': 'tesisat',
        'name': 'Su Tesisatı',
        'active': true,
        'icon': 'plumbing_outlined',
      },
      {
        'id': 'elektrik',
        'name': 'Elektrik',
        'active': true,
        'icon': 'bolt_outlined',
      },
      {
        'id': 'boya',
        'name': 'Boya/Badana',
        'active': true,
        'icon': 'format_paint_outlined',
      },
      {
        'id': 'montaj',
        'name': 'Montaj',
        'active': true,
        'icon': 'handyman_outlined',
      },
      {
        'id': 'tadilat',
        'name': 'Tadilat',
        'active': true,
        'icon': 'construction_outlined',
      },
      {
        'id': 'beyaz_esya',
        'name': 'Beyaz Eşya',
        'active': true,
        'icon': 'kitchen_outlined',
      },
      {
        'id': 'klima',
        'name': 'Kombi ve Klima',
        'active': true,
        'icon': 'ac_unit_outlined',
      },
      {
        'id': 'peyzaj',
        'name': 'Peyzaj',
        'active': true,
        'icon': 'grass_outlined',
      },
      {
        'id': 'door_window',
        'name': 'Kapı / Pencere',
        'active': true,
        'icon': 'window_outlined',
      },
      {
        'id': 'pest_control',
        'name': 'İlaçlama / Haşere',
        'active': true,
        'icon': 'bug_report_outlined',
      },
      {
        'id': 'periodic_maintenance',
        'name': 'Periyodik Bakım',
        'active': true,
        'icon': 'event_repeat_outlined',
      },
      {
        'id': 'cilingir',
        'name': 'Çilingir',
        'active': true,
        'icon': 'key_outlined',
      },
      {
        'id': 'su_aritma',
        'name': 'Su Arıtma',
        'active': true,
        'icon': 'water_drop_outlined',
      },
      {
        'id': 'demir_dograma',
        'name': 'Demir Doğrama',
        'active': true,
        'icon': 'fence_outlined',
      },
    ];
  }

  Stream<List<Map<String, dynamic>>> getServiceTypes() {
    return getAllCategories();
  }

  Future<void> seedServiceTypes() async {
    final snapshot = await _firestore.collection('serviceTypes').limit(1).get();
    if (snapshot.docs.isNotEmpty) return;

    final categories = [
      "Temizlik",
      "Su Tesisatı",
      "Elektrik",
      "Boya/Badana",
      "Montaj",
      "Tadilat",
      "Beyaz Eşya",
      "Kombi ve Klima",
      "Peyzaj",
      "Kapı / Pencere",
      "İlaçlama",
      "Periyodik Bakım",
    ];

    final subSkills = {
      "Temizlik": [
        "Ev temizliği",
        "Ofis temizliği",
        "İnşaat sonrası",
        "Halı/Koltuk yıkama",
      ],
      "Su Tesisatı": [
        "Su kaçağı",
        "Tıkanıklık",
        "Kombi/Petek",
        "Doğalgaz tesisat",
      ],
      "Elektrik": ["Kısa devre", "Sigorta/kaçak", "Aydınlatma", "Topraklama"],
      "Boya/Badana": ["Düz boya", "Alçı/Sıva", "Duvar kağıdı", "Saten"],
      "Montaj": ["Dolap/Kapı", "TV ünitesi", "Avize/Lamba", "Beyaz eşya"],
      "Tadilat": ["Banyo/WC", "Mutfak", "Zemin/Döşeme", "Çatı"],
      "Beyaz Eşya": ["Çamaşır", "Bulaşık", "Buzdolabı", "Fırın/Setüstü"],
      "Kombi ve Klima": [
        "Montaj",
        "Sökme/Takma",
        "Gaz dolumu",
        "Bakım/Temizlik",
      ],
      "Peyzaj": ["Çim biçme", "Budama", "Sulama sistemi", "Bahçe düzenleme"],
      "Kapı / Pencere": ["Onarım", "Değişim", "Montaj", "Aksesuar"],
      "İlaçlama": [
        "Hamam böceği / karınca",
        "Kemirgen",
        "Genel haşere",
        "Periyodik program",
      ],
      "Periyodik Bakım": [
        "Ev bakım kontrolü",
        "Mevsimsel bakım",
        "Apartman / site bakımı",
        "Teknik sistem bakımı",
      ],
    };

    final batch = _firestore.batch();

    for (var cat in categories) {
      final docRef = _firestore.collection('serviceTypes').doc();
      final skills = subSkills[cat] ?? [];

      final data = {
        'name': cat,
        'active': true,
        'unitPrice': 0,
        'extraPerRoom': 0,
        'layers': [
          {'name': 'Genel', 'details': skills},
        ],
        'updatedAt': FieldValue.serverTimestamp(),
      };

      batch.set(docRef, data);
    }

    await batch.commit();
    debugPrint("DEBUG: ServiceTypes seeded successfully.");
  }

  Future<Map<String, dynamic>?> getDiscoveryForm(String categoryId) async {
    try {
      final doc = await _firestore
          .collection('discovery_forms')
          .doc(categoryId)
          .get();
      if (doc.exists) {
        return doc.data();
      }
      return null;
    } catch (e) {
      debugPrint('GET_DISCOVERY_FORM_FAILED categoryId=$categoryId error=$e');
      return null;
    }
  }

  Stream<List<Map<String, dynamic>>> getLegalDocs({String? category}) {
    Query<Map<String, dynamic>> query = _firestore.collection('legal_docs');
    if (category != null) {
      query = query.where('category', isEqualTo: category);
    }
    return query.snapshots().map((snapshot) {
      return snapshot.docs.map((d) {
        final Map<String, dynamic> data = d.data();
        return <String, dynamic>{'id': d.id, ...data};
      }).toList();
    });
  }

  /// Offer write path (OfferService layer) — `offers/{offerId}`.
  ///
  /// [CLEANZA_CORE_SPEC.md](../../CLEANZA_CORE_SPEC.md) — Bölüm 4, Bölüm 10 (AT-04, AT-06, AT-09).
  Future<void> submitOffer({
    required String jobId,
    required String providerId,
    required double price,
    String? note,
  }) async {
    debugPrint(
      'OFFER_CREATE_STARTED jobId=$jobId providerId=$providerId price=$price',
    );
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('submitProviderOffer')
          .call({
            'jobId': jobId,
            'price': price,
            if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
          });
      final offerId = (result.data as Map)['offerId']?.toString();
      debugPrint(
        'OFFER_CREATE_SUCCESS offerId=$offerId jobId=$jobId path=callable/submitProviderOffer',
      );
      JobMarketplaceDiagnostics.logOfferSubmit(
        jobId: jobId,
        providerId: providerId,
        allowed: true,
      );
      unawaited(AnalyticsService.instance.logJobOfferSubmitted(amount: price));
      if (offerId != null) {
        await NotificationDispatchService().dispatchOfferReceived(
          jobId: jobId,
          offerId: offerId,
        );
      }
    } on FirebaseFunctionsException catch (e) {
      debugPrint(
        'OFFER_CREATE_FAILED jobId=$jobId providerId=$providerId code=${e.code} message=${e.message}',
      );
      final msg = e.message ?? '';
      if (e.code == 'failed-precondition' && msg.contains('telefon')) {
        throw Exception(msg);
      }
      throw Exception(
        msg.isNotEmpty ? msg : 'Teklif gönderilemedi. Lütfen tekrar deneyin.',
      );
    } catch (e) {
      debugPrint(
        'OFFER_CREATE_FAILED jobId=$jobId providerId=$providerId error=$e',
      );
      if (e is Exception) rethrow;
      throw Exception('Teklif gönderilemedi.');
    }
  }

  Future<void> updateProviderOffer({
    required String offerId,
    required String providerId,
    required double newPrice,
    String? note,
  }) async {
    debugPrint(
      'PROVIDER_TEST_OFFER_UPDATE_STARTED offerId=$offerId providerId=$providerId',
    );
    if (newPrice <= 0) {
      throw Exception('Geçerli bir fiyat giriniz');
    }

    try {
      await FirebaseFunctions.instance
          .httpsCallable('updateProviderOffer')
          .call({
            'offerId': offerId,
            'price': newPrice,
            if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
          });
      debugPrint('PROVIDER_TEST_OFFER_UPDATE_SUCCESS offerId=$offerId');
    } on FirebaseFunctionsException catch (e) {
      debugPrint(
        'PROVIDER_TEST_OFFER_FAILED offerId=$offerId code=${e.code} message=${e.message}',
      );
      throw Exception(
        (e.message?.isNotEmpty ?? false)
            ? e.message!
            : 'Teklif güncellenemedi. Lütfen tekrar deneyin.',
      );
    } catch (e) {
      debugPrint('PROVIDER_TEST_OFFER_FAILED offerId=$offerId error=$e');
      rethrow;
    }
  }

  Future<String> createProviderServiceChangeRequest({
    required String providerId,
    required List<String> currentServiceIds,
    required List<String> requestedServiceIds,
  }) async {
    if (requestedServiceIds.length >
        ProviderServiceLimits.maxServiceCategories) {
      debugPrint(
        'PROVIDER_SERVICE_LIMIT_ENFORCED providerId=$providerId count=${requestedServiceIds.length}',
      );
      throw Exception(ProviderServiceLimits.limitMessage);
    }

    final ref = _firestore.collection('provider_service_change_requests').doc();
    await ref.set({
      'providerId': providerId,
      'currentServiceIds': currentServiceIds,
      'requestedServiceIds': requestedServiceIds,
      'status': 'pending',
      'createdAt': FieldValue.serverTimestamp(),
    });
    debugPrint(
      'PROVIDER_SERVICE_CHANGE_REQUEST_CREATED requestId=${ref.id} providerId=$providerId',
    );
    return ref.id;
  }

  Future<void> markCustomerViewedOffers({
    required String jobId,
    required List<String> offerIds,
  }) async {
    if (offerIds.isEmpty) return;

    final batch = _firestore.batch();
    for (final offerId in offerIds) {
      if (offerId.trim().isEmpty) continue;
      batch.update(_firestore.collection('offers').doc(offerId), {
        'viewedByCustomerAt': FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();

    final reminderService = NotificationReminderService();
    for (final offerId in offerIds) {
      if (offerId.trim().isEmpty) continue;
      await reminderService.cancelOfferReminders(
        jobId: jobId,
        offerId: offerId,
        reason: 'offer_viewed',
      );
    }
  }

  Stream<List<Map<String, dynamic>>> getJobOffers(String jobId) {
    const path = 'offers';
    debugPrint('CUSTOMER_OFFERS_LOAD_STARTED jobId=$jobId');
    debugPrint(
      'CUSTOMER_OFFERS_LOAD_PATH collection=$path where jobId==$jobId orderBy createdAt desc',
    );
    return _firestore
        .collection(path)
        .where('jobId', isEqualTo: jobId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .handleError((Object error, StackTrace stack) {
          debugPrint('CUSTOMER_OFFERS_LOAD_FAILED jobId=$jobId error=$error');
        })
        .map((snapshot) {
          final offers = snapshot.docs
              .map((doc) => {'id': doc.id, ...doc.data()})
              .toList();
          debugPrint(
            'CUSTOMER_OFFERS_LOAD_COUNT jobId=$jobId count=${offers.length}',
          );
          return offers;
        });
  }

  Stream<Map<String, dynamic>?> watchProviderPendingOffer({
    required String jobId,
    required String providerId,
  }) {
    const path = 'offers';
    debugPrint(
      'PROVIDER_EXISTING_OFFER_CHECK_STARTED jobId=$jobId providerId=$providerId',
    );
    debugPrint(
      'PROVIDER_EXISTING_OFFER_CHECK_PATH collection=$path '
      'where jobId+providerId+status==pending',
    );
    return _firestore
        .collection(path)
        .where('jobId', isEqualTo: jobId)
        .where('providerId', isEqualTo: providerId)
        .where('status', isEqualTo: 'pending')
        .limit(1)
        .snapshots()
        .handleError((Object error, StackTrace stack) {
          debugPrint(
            'PROVIDER_EXISTING_OFFER_CHECK_FAILED jobId=$jobId providerId=$providerId error=$error',
          );
        })
        .map((snapshot) {
          if (snapshot.docs.isEmpty) {
            debugPrint(
              'PROVIDER_EXISTING_OFFER_FOUND jobId=$jobId providerId=$providerId found=false',
            );
            return null;
          }
          final doc = snapshot.docs.first;
          debugPrint(
            'PROVIDER_EXISTING_OFFER_FOUND jobId=$jobId providerId=$providerId '
            'found=true offerId=${doc.id}',
          );
          return {'id': doc.id, ...doc.data()};
        });
  }

  Stream<List<Map<String, dynamic>>> getProviderOffers(String providerId) {
    return _firestore
        .collection('offers')
        .where('providerId', isEqualTo: providerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => {'id': doc.id, ...doc.data()})
              .toList();
        });
  }

  Future<void> acceptOffer({
    required String offerId,
    required String jobId,
    required String providerId,
    bool paymentReceived = false,
  }) async {
    if (paymentReceived) {
      await AcceptOfferService.instance.acceptOfferForJob(
        jobId: jobId,
        offerId: offerId,
        providerId: providerId,
      );
      await MockPaymentService.instance.markMockPaymentReceived(jobId: jobId);
      return;
    }

    await AcceptOfferService.instance.acceptOfferForJob(
      jobId: jobId,
      offerId: offerId,
      providerId: providerId,
    );
  }

  Future<void> advanceJobLifecycle({
    required String jobId,
    required String providerId,
    int? etaMinutes,
    double? lat,
    double? lng,
    String? step,
  }) async {
    final job = await getJobById(jobId, viewerUid: providerId);
    if (job == null) {
      throw Exception('İş bulunamadı');
    }
    if (JobAddressPrivacy.acceptedProviderId(job) != providerId) {
      throw Exception('Bu iş için durum güncelleme yetkiniz yok');
    }

    final resolvedStep =
        step ??
        _providerWorkflowStepForStatus(
          JobLifecycle.normalize(job.firestoreStatus),
        );
    if (resolvedStep == null) {
      throw Exception('Bu aşamada durum güncellenemez');
    }

    try {
      final payload = <String, dynamic>{'jobId': jobId, 'step': resolvedStep};
      if (etaMinutes != null) payload['etaMinutes'] = etaMinutes;
      if (lat != null && lng != null) {
        payload['lat'] = lat;
        payload['lng'] = lng;
      }
      await FirebaseFunctions.instance
          .httpsCallable('advanceProviderWorkflow')
          .call(payload);
    } on FirebaseFunctionsException catch (error) {
      throw Exception(error.message ?? 'Durum güncellenemedi');
    }
  }

  String? _providerWorkflowStepForStatus(String status) {
    switch (status) {
      case JobStatusValue.paymentReceived:
      case JobStatusValue.offerAccepted:
        return 'on_the_way';
      case JobStatusValue.providerOnTheWay:
        return 'arrived';
      case JobStatusValue.providerArrived:
        return 'started';
      case JobStatusValue.workStarted:
        return 'completed';
      default:
        return null;
    }
  }

  Future<void> confirmJobOtp({
    required String jobId,
    required String customerId,
    String? otpCode,
  }) async {
    final job = await getJobById(jobId, viewerUid: customerId);
    if (job == null) {
      throw Exception('İş bulunamadı');
    }
    if (job.customerId != customerId) {
      throw Exception('Bu işlem için yetkiniz yok');
    }
    if (JobStatusMapper.resolveStatus(job) != JobStatusValue.otpPending) {
      throw Exception('OTP onayı bu aşamada yapılamaz');
    }

    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_CLICKED jobId=$jobId via=confirmOtp',
    );

    // No test-code fallback here — a null/empty otpCode means the caller
    // never collected one from the customer, which used to silently
    // succeed-or-fail against the fixed test code even for real jobs.
    // Requiring a real value forces the UI to actually ask.
    final otp = (otpCode ?? '').trim();
    if (otp.isEmpty) {
      throw Exception('Onay kodu gerekli');
    }

    // Phase 10: all OTP authority lives in confirmJobOtp Cloud Function.
    try {
      await FirebaseFunctions.instance.httpsCallable('confirmJobOtp').call({
        'jobId': jobId,
        'otp': otp,
      });
      MockPaymentCompletionPolicy.log(
        'JOB_COMPLETE_SUCCESS jobId=$jobId via=confirmJobOtp_cf',
      );
    } on FirebaseFunctionsException catch (error) {
      MockPaymentCompletionPolicy.log(
        'JOB_COMPLETE_FAILED jobId=$jobId code=${error.code} message=${error.message}',
      );
      throw Exception(error.message ?? 'Onay kodu doğrulanamadı.');
    }
  }

  /// Requests a fresh SMS OTP for job completion (real jobs only — test
  /// jobs use the fixed 123456 code and have nothing to resend).
  Future<void> resendJobOtp({required String jobId}) async {
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('resendJobOtp')
          .call({'jobId': jobId});
      // The function answers ok even when the SMS itself could not go out.
      final data = result.data;
      if (data is Map && data['sendStatus'] != 'sent') {
        throw Exception('Kod gönderilemedi.');
      }
    } on FirebaseFunctionsException catch (error) {
      throw Exception(error.message ?? 'Kod gönderilemedi.');
    }
  }

  /// CRM: draft a broadcast campaign and get back the resolved audience count.
  Future<Map<String, dynamic>> createBroadcastCampaign({
    required String title,
    required String body,
    required List<String> channels,
    required String audienceType,
    // Only used with audienceType 'providers': canonical serviceIds to narrow
    // to; empty = every usta. The backend ignores it for other audiences.
    List<String> serviceCategories = const [],
    // Page opened when the recipient taps the notification/push; must be one
    // of BROADCAST_ACTION_ROUTES (broadcast_campaign.ts), null = none.
    String? actionRoute,
    // Defaults true (commercial/marketing-gated) — pass false only for a
    // campaign staff have confirmed carries no sales/discount/campaign
    // content, which routes through the always-on transactional channel
    // instead of requiring marketing consent. See broadcast_campaign.ts.
    bool isCommercial = true,
  }) async {
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('createBroadcastCampaign')
          .call({
            'title': title,
            'body': body,
            'channels': channels,
            'audienceType': audienceType,
            'serviceCategories': serviceCategories,
            'actionRoute': actionRoute,
            'isCommercial': isCommercial,
          });
      return Map<String, dynamic>.from(result.data as Map);
    } on FirebaseFunctionsException catch (error) {
      throw Exception(error.message ?? 'Kampanya taslağı oluşturulamadı.');
    }
  }

  /// CRM: dispatch a previously drafted broadcast campaign to its audience.
  Future<Map<String, dynamic>> sendBroadcastCampaign({
    required String campaignId,
  }) async {
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('sendBroadcastCampaign')
          .call({'campaignId': campaignId});
      return Map<String, dynamic>.from(result.data as Map);
    } on FirebaseFunctionsException catch (error) {
      throw Exception(error.message ?? 'Kampanya gönderilemedi.');
    }
  }

  /// Provider-driven OTP completion. The accepted provider enters the code the
  /// customer received; a correct code completes the job and releases the lock.
  /// All authority lives in the [confirmJobOtp] Cloud Function (admin SDK).
  Future<void> confirmJobOtpAsProvider({
    required String jobId,
    required String otp,
  }) async {
    MockPaymentCompletionPolicy.log(
      'JOB_OTP_CONFIRM_CLICKED jobId=$jobId via=providerOtp',
    );
    try {
      await FirebaseFunctions.instance.httpsCallable('confirmJobOtp').call({
        'jobId': jobId,
        'otp': otp.trim(),
      });
      MockPaymentCompletionPolicy.log('JOB_OTP_CONFIRM_SUCCESS jobId=$jobId');
    } on FirebaseFunctionsException catch (error) {
      MockPaymentCompletionPolicy.log(
        'JOB_OTP_CONFIRM_FAILED jobId=$jobId code=${error.code} message=${error.message}',
      );
      throw Exception(error.message ?? 'Onay kodu doğrulanamadı.');
    }
  }

  Future<void> releaseProviderJobLock(String providerId) async {
    MockPaymentCompletionPolicy.log(
      'PROVIDER_LOCK_RELEASE_STARTED providerId=$providerId',
    );
    final payload = <String, dynamic>{
      'activeJobId': FieldValue.delete(),
      'isLockedByActiveJob': false,
      'lockReason': FieldValue.delete(),
      'updatedAt': FieldValue.serverTimestamp(),
    };
    try {
      final batch = _firestore.batch();
      batch.set(
        _firestore.collection('providers').doc(providerId),
        payload,
        SetOptions(merge: true),
      );
      batch.set(
        _firestore.collection('users').doc(providerId),
        payload,
        SetOptions(merge: true),
      );
      await batch.commit();
      MockPaymentCompletionPolicy.log(
        'PROVIDER_LOCK_RELEASE_SUCCESS providerId=$providerId',
      );
      debugPrint('PROVIDER_LOCK_RELEASED providerId=$providerId');
    } catch (error) {
      MockPaymentCompletionPolicy.log(
        'PROVIDER_LOCK_RELEASE_FAILED providerId=$providerId error=$error',
      );
      rethrow;
    }
  }

  Future<Map<String, dynamic>> sendMessage({
    required String senderId,
    required String receiverId,
    required String text,
    String? jobId,
    String? senderName,
    String? receiverName,
  }) async {
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('sendPlatformMessage')
          .call({
            'receiverId': receiverId,
            'text': text,
            if (jobId != null) 'jobId': jobId,
            if (senderName != null) 'senderName': senderName,
            if (receiverName != null) 'receiverName': receiverName,
          });
      final data = Map<String, dynamic>.from(result.data as Map);
      if (data['delivered'] != true) {
        throw Exception(
          data['userMessage']?.toString() ?? 'Mesaj gönderilemedi.',
        );
      }
      return data;
    } on FirebaseFunctionsException catch (e) {
      throw Exception(e.message ?? 'Mesaj gönderilemedi.');
    } catch (e) {
      throw Exception('Mesaj gönderilemedi: $e');
    }
  }

  Future<void> updateJobProviderLocation({
    required String jobId,
    required String providerId,
    required double lat,
    required double lng,
    double? heading,
    double? speed,
  }) async {
    try {
      await _firestore.collection('job_locations').doc(jobId).set({
        'jobId': jobId,
        'providerId': providerId,
        'position': {'lat': lat, 'lng': lng},
        if (heading != null) 'heading': heading,
        if (speed != null) 'speed': speed,
        'updatedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));
    } catch (e) {
      throw Exception('Konum güncellenemedi: $e');
    }
  }

  Stream<Map<String, dynamic>?> watchJobProviderLocation(String jobId) {
    return _firestore.collection('job_locations').doc(jobId).snapshots().map((
      doc,
    ) {
      if (!doc.exists) return null;
      return doc.data();
    });
  }

  Stream<List<MessageModel>> getChatMessages(String chatId) {
    return _firestore
        .collection('messages')
        .where('chatId', isEqualTo: chatId)
        .orderBy('timestamp', descending: false)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return MessageModel.fromMap(doc.data(), doc.id);
          }).toList();
        });
  }

  static List<QueryDocumentSnapshot<Map<String, dynamic>>> _newestFirst(
    List<QueryDocumentSnapshot<Map<String, dynamic>>> docs,
    String field,
  ) {
    int at(QueryDocumentSnapshot<Map<String, dynamic>> doc) {
      final value = doc.data()[field];
      return value is Timestamp ? value.millisecondsSinceEpoch : 0;
    }

    return [...docs]..sort((a, b) => at(b).compareTo(at(a)));
  }

  Stream<List<Map<String, dynamic>>> getUserChats(String userId) {
    return _firestore
        .collection('chats')
        .where('participants', arrayContains: userId)
        .snapshots()
        .map((snapshot) {
          // Sorted here: a server-side order needs a composite index that
          // firestore.indexes.json does not have.
          final docs = _newestFirst(snapshot.docs, 'lastMessageTime');
          return docs.map((doc) {
            final data = doc.data();
            final participants = (data['participants'] as List<dynamic>? ?? [])
                .cast<String>();
            final otherUserId = participants.firstWhere(
              (p) => p != userId,
              orElse: () => '',
            );

            final participantNames =
                data['participantNames'] as Map<String, dynamic>? ?? {};
            final otherUserName =
                participantNames[otherUserId] as String? ?? '';

            return {
              'id': doc.id,
              'otherUserId': otherUserId,
              'otherUserName': otherUserName,
              ...data,
            };
          }).toList();
        });
  }

  Future<void> markMessagesAsRead(String userId1, String userId2) async {
    try {
      await FirebaseFunctions.instance
          .httpsCallable('markPlatformMessagesRead')
          .call({'otherUserId': userId2});
    } on FirebaseFunctionsException catch (e) {
      // Fallback: receiver-only read flag when callable unavailable.
      if (e.code != 'not-found' && e.code != 'unavailable') {
        throw Exception('Mesajlar okundu olarak işaretlenemedi.');
      }
      final chatId = MessageModel.generateChatId(userId1, userId2);
      final messages = await _firestore
          .collection('messages')
          .where('chatId', isEqualTo: chatId)
          .where('receiverId', isEqualTo: userId1)
          .where('isRead', isEqualTo: false)
          .get();

      final batch = _firestore.batch();
      for (var doc in messages.docs) {
        batch.update(doc.reference, {'isRead': true});
      }
      await batch.commit();
    } catch (e) {
      throw Exception('Mesajlar okundu olarak işaretlenemedi: $e');
    }
  }

  Stream<int> getUnreadMessageCount(String userId) {
    return _firestore
        .collection('messages')
        .where('receiverId', isEqualTo: userId)
        .where('isRead', isEqualTo: false)
        .snapshots()
        .map((snapshot) => snapshot.docs.length);
  }

  /// Unread messages of [userId], counted per sender.
  Stream<Map<String, int>> watchUnreadMessagesBySender(String userId) {
    return _firestore
        .collection('messages')
        .where('receiverId', isEqualTo: userId)
        .where('isRead', isEqualTo: false)
        .snapshots()
        .map((snapshot) {
          final counts = <String, int>{};
          for (final doc in snapshot.docs) {
            final sender = doc.data()['senderId']?.toString() ?? '';
            counts[sender] = (counts[sender] ?? 0) + 1;
          }
          return counts;
        });
  }

  /// Sunucu tarafı doğrulama gerektirir (müşteri gerçekten bu işin sahibi
  /// mi, iş tamamlanmış mı, iş başına tek yorum) — bkz.
  /// functions/src/marketplace/job_reviews.ts (submitJobReview). Client
  /// artık 'reviews' koleksiyonuna doğrudan yazamaz (firestore.rules).
  Future<void> createReview({
    required String jobId,
    required int rating,
    required String comment,
    Map<String, int>? dimensionRatings,
  }) async {
    try {
      await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('submitJobReview').call(<String, dynamic>{
        'jobId': jobId,
        'rating': rating,
        'comment': comment,
        if (dimensionRatings != null) 'dimensionRatings': dimensionRatings,
      });
    } catch (e) {
      throw Exception('Yorum oluşturulamadı: $e');
    }
  }

  /// Cleanza Ligi — haftalık/aylık/yıllık/tüm-zamanlar usta sıralaması.
  /// `view: 'provider'` sadece ustalar için tam liste döner (kazanç yalnız kendi satırında);
  /// `view: 'customer'` (varsayılan) kazancı gizleyen kamuya açık listedir.
  /// Bkz. functions/src/growth/provider_leaderboard.ts.
  Future<Map<String, dynamic>> getProviderLeaderboard({
    required String periodType,
    String view = 'customer',
  }) async {
    final result = await FirebaseFunctions.instanceFor(region: 'us-central1')
        .httpsCallable('getProviderLeaderboard')
        .call(<String, dynamic>{'periodType': periodType, 'view': view});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Stream<List<ReviewModel>> getProviderReviews(String providerId) {
    return _firestore
        .collection('reviews')
        .where('providerId', isEqualTo: providerId)
        .snapshots()
        .map((snapshot) {
          // Sorted here: filter plus orderBy needs an index that firestore.indexes.json lacks.
          return [
            for (final doc in snapshot.docs) ReviewModel.fromMap(doc.data(), doc.id),
          ]..sort((a, b) => b.createdAt.compareTo(a.createdAt));
        });
  }

  Stream<List<ReviewModel>> getJobReviews(String jobId) {
    return _firestore
        .collection('reviews')
        .where('jobId', isEqualTo: jobId)
        .snapshots()
        .map((snapshot) {
          return _newestFirst(snapshot.docs, 'createdAt').map((doc) {
            return ReviewModel.fromMap(doc.data(), doc.id);
          }).toList();
        });
  }

  Stream<List<ReviewModel>> getCustomerReviews(String customerId) {
    return _firestore
        .collection('reviews')
        .where('customerId', isEqualTo: customerId)
        .snapshots()
        .map((snapshot) {
          final reviews = snapshot.docs
              .map((doc) => ReviewModel.fromMap(doc.data(), doc.id))
              .toList();
          reviews.sort((a, b) => b.createdAt.compareTo(a.createdAt));
          return reviews;
        });
  }

  Future<double> getProviderAverageRating(String providerId) async {
    try {
      final reviews = await _firestore
          .collection('reviews')
          .where('providerId', isEqualTo: providerId)
          .get();

      if (reviews.docs.isEmpty) {
        return 0.0;
      }

      double totalRating = 0;
      for (var doc in reviews.docs) {
        totalRating += (doc.data()['rating'] as num?)?.toDouble() ?? 0.0;
      }

      return totalRating / reviews.docs.length;
    } catch (e) {
      throw Exception('Ortalama puan hesaplanamadı: $e');
    }
  }

  Stream<List<Map<String, dynamic>>> getProviderPortfolio(String providerId) {
    return _firestore
        .collection('portfolios')
        .where('providerId', isEqualTo: providerId)
        .snapshots()
        .map((snapshot) {
          // Sorted here: filter plus orderBy needs an index that firestore.indexes.json lacks.
          DateTime at(Map<String, dynamic> row) =>
              (row['createdAt'] as Timestamp?)?.toDate() ?? DateTime.now();
          return [
            for (final doc in snapshot.docs) {'id': doc.id, ...doc.data()},
          ]..sort((a, b) => at(b).compareTo(at(a)));
        });
  }

  Future<String> addPortfolioItem({
    required String providerId,
    required String imageUrl,
    String? beforeImageUrl,
    required String title,
    String? description,
    String? category,
  }) async {
    try {
      final docRef = await _firestore.collection('portfolios').add({
        'providerId': providerId,
        'imageUrl': imageUrl,
        if (beforeImageUrl != null) 'beforeImageUrl': beforeImageUrl,
        'title': title,
        'description': description,
        'category': category,
        'createdAt': FieldValue.serverTimestamp(),
      });
      return docRef.id;
    } catch (e) {
      throw Exception('Portfolyo eklenemedi: $e');
    }
  }

  Future<void> deletePortfolioItem(String itemId) async {
    try {
      await _firestore.collection('portfolios').doc(itemId).delete();
    } catch (e) {
      throw Exception('Portfolyo silinemedi: $e');
    }
  }

  Future<String> createWithdrawalRequest({
    required String providerId,
    required double amount,
    required String iban,
  }) async {
    try {
      final docRef = await _firestore.collection('withdrawal_requests').add({
        'providerId': providerId,
        'amount': amount,
        'iban': iban,
        'status': 'pending',
        'createdAt': FieldValue.serverTimestamp(),
        'processedAt': null,
        'adminNote': null,
      });
      return docRef.id;
    } catch (e) {
      throw Exception('Çekim talebi oluşturulamadı: $e');
    }
  }

  Stream<List<Map<String, dynamic>>> getProviderReleasedJobs(
    String providerId,
  ) {
    return _firestore
        .collection('jobs')
        .where('providerId', isEqualTo: providerId)
        .where('paymentStage', isEqualTo: 'released')
        .snapshots()
        .map(
          (snapshot) =>
              snapshot.docs.map((doc) {
                final data = doc.data();
                return {'id': doc.id, ...data};
              }).toList()..sort((a, b) {
                final aTime =
                    ProviderSettlementSchedule.extractReleaseTimestamp(a) ??
                    DateTime.fromMillisecondsSinceEpoch(0);
                final bTime =
                    ProviderSettlementSchedule.extractReleaseTimestamp(b) ??
                    DateTime.fromMillisecondsSinceEpoch(0);
                return bTime.compareTo(aTime);
              }),
        );
  }

  Stream<List<Map<String, dynamic>>> getProviderWithdrawalRequests(
    String providerId,
  ) {
    return _firestore
        .collection('withdrawal_requests')
        .where('providerId', isEqualTo: providerId)
        .snapshots()
        .map(
          (snapshot) => _newestFirst(snapshot.docs, 'createdAt').map((doc) {
            final data = doc.data();
            return {'id': doc.id, ...data};
          }).toList(),
        );
  }

  Future<double> getProviderWithdrawableBalance(String providerId) async {
    try {
      final completedJobs = await _firestore
          .collection('jobs')
          .where('providerId', isEqualTo: providerId)
          .where('paymentStage', isEqualTo: 'released')
          .get();

      double totalEarnings = 0;
      for (var doc in completedJobs.docs) {
        final agreedPrice =
            (doc.data()['agreedPrice'] as num?)?.toDouble() ?? 0;
        totalEarnings += agreedPrice;
      }

      final approvedWithdrawals = await _firestore
          .collection('withdrawal_requests')
          .where('providerId', isEqualTo: providerId)
          .where('status', isEqualTo: 'approved')
          .get();

      double totalWithdrawn = 0;
      for (var doc in approvedWithdrawals.docs) {
        final amount = (doc.data()['amount'] as num?)?.toDouble() ?? 0;
        totalWithdrawn += amount;
      }

      return totalEarnings - totalWithdrawn;
    } catch (e) {
      throw Exception('Bakiye hesaplanamadı: $e');
    }
  }

  /// Lifetime gross earnings (sum of agreedPrice across every released job,
  /// never reduced by withdrawals) — distinct from
  /// [getProviderWithdrawableBalance], which nets out approved withdrawals.
  /// A provider who already withdrew everything still needs to see "how
  /// much have I earned on this platform total", not just today's ₺0 balance.
  Future<double> getProviderLifetimeEarnings(String providerId) async {
    try {
      final completedJobs = await _firestore
          .collection('jobs')
          .where('providerId', isEqualTo: providerId)
          .where('paymentStage', isEqualTo: 'released')
          .get();

      double totalEarnings = 0;
      for (var doc in completedJobs.docs) {
        final agreedPrice =
            (doc.data()['agreedPrice'] as num?)?.toDouble() ?? 0;
        totalEarnings += agreedPrice;
      }
      return totalEarnings;
    } catch (e) {
      throw Exception('Toplam kazanç hesaplanamadı: $e');
    }
  }

  /// Customer-facing KYC/billing identity required before iyzico checkout
  /// will initialize (see iyzico_checkout.ts's required() — fullName,
  /// identityNumber, verifiedAddress, city on users/{uid}). Writes only the
  /// caller's own document.
  Future<void> setMyPaymentIdentity({
    String? firstName,
    String? lastName,
    String? identityNumber,
    String? verifiedAddress,
    String? city,
    bool forProductOrder = false,
  }) async {
    String? clean(String? v) =>
        (v == null || v.trim().isEmpty) ? null : v.trim();
    await FirebaseFunctions.instance
        .httpsCallable('setMyPaymentIdentity')
        .call({
          // A product + install order is saved without a TC Kimlik No.
          if (forProductOrder) 'forProductOrder': true,
          if (clean(firstName) != null) 'firstName': clean(firstName),
          if (clean(lastName) != null) 'lastName': clean(lastName),
          if (clean(identityNumber) != null)
            'identityNumber': clean(identityNumber),
          if (clean(verifiedAddress) != null)
            'verifiedAddress': clean(verifiedAddress),
          if (clean(city) != null) 'city': clean(city),
        });
  }

  Future<int> getProviderCompletedJobsCount(String providerId) async {
    try {
      final snapshot = await _firestore
          .collection('jobs')
          .where('providerId', isEqualTo: providerId)
          .where('paymentStage', isEqualTo: 'released')
          .count()
          .get();
      return snapshot.count ?? 0;
    } catch (e) {
      debugPrint(
        'GET_PROVIDER_COMPLETED_JOBS_COUNT_FAILED providerId=$providerId error=$e',
      );
      return 0;
    }
  }

  Future<String> uploadImage({
    required File file,
    required String path,
    Function(double)? onProgress,
  }) async {
    try {
      final ref = _storage.ref().child(path);
      final uploadTask = ref.putFile(file);

      if (onProgress != null) {
        uploadTask.snapshotEvents.listen((event) {
          final progress = event.bytesTransferred / event.totalBytes;
          onProgress(progress);
        });
      }

      final snapshot = await uploadTask;
      return await snapshot.ref.getDownloadURL();
    } catch (e) {
      throw Exception('Resim yüklenemedi: $e');
    }
  }

  Future<List<String>> uploadJobImages({
    required List<File> files,
    required String jobId,
    Function(int current, int total, double progress)? onOverallProgress,
  }) async {
    List<String> urls = [];
    for (int i = 0; i < files.length; i++) {
      final fileName =
          'job_${jobId}_${i}_${DateTime.now().millisecondsSinceEpoch}.jpg';
      final url = await uploadImage(
        file: files[i],
        path: 'jobs/$jobId/$fileName',
        onProgress: (progress) {
          if (onOverallProgress != null) {
            onOverallProgress(i + 1, files.length, progress);
          }
        },
      );
      urls.add(url);
    }
    return urls;
  }
}
