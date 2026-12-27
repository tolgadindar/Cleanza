import 'package:cloud_functions/cloud_functions.dart';

import '../core/crm/provider_map_data.dart';

class AdminOperationsService {
  AdminOperationsService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  /// Internal Cleanza record (not an official e-Fatura) for a regular,
  /// non-corporate job's captured payment — see functions/src/marketplace/
  /// job_invoice.ts. Corporate jobs use getCorporateJobInvoiceData instead.
  Future<Map<String, dynamic>> getJobInvoiceRecord(String jobId) async {
    final result = await _functions
        .httpsCallable('getJobInvoiceRecord')
        .call(<String, dynamic>{'jobId': jobId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// SMS with the personal usta sign-up link to applicants without an
  /// account. `dryRun: true` only counts them.
  Future<Map<String, dynamic>> sendProviderSignupSms({
    required bool dryRun,
  }) async {
    final result = await _functions
        .httpsCallable('sendProviderSignupSms')
        .call(<String, dynamic>{'dryRun': dryRun});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<List<Map<String, dynamic>>> search({
    required String query,
    required String environment,
    String entityType = 'all',
  }) async {
    final response = await _functions.httpsCallable('adminGlobalSearch').call({
      'query': query,
      'environment': environment,
      if (entityType != 'all') 'entityType': entityType,
    });
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['results'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  Future<List<Map<String, dynamic>>> listApprovedProviders({
    required String environment,
    int limit = 100,
  }) async {
    final response = await _functions
        .httpsCallable('listAdminApprovedProviders')
        .call({'environment': environment, 'limit': limit});
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['providers'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  Future<List<Map<String, dynamic>>> listCustomers({
    required String environment,
    int limit = 100,
  }) async {
    final response = await _functions.httpsCallable('listAdminCustomers').call({
      'environment': environment,
      'limit': limit,
    });
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['customers'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  /// Auth accounts with no profile. Backend: listIncompleteSignupsHandler.
  Future<List<Map<String, dynamic>>> listIncompleteSignups() async {
    final response = await _functions
        .httpsCallable('listIncompleteSignups')
        .call(<String, dynamic>{});
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['signups'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  /// CRM "İsim düzeni": preview, apply or undo. Backend: userNameCleanupHandler.
  Future<Map<String, dynamic>> userNameCleanup(
    String action, {
    String? token,
    String? runId,
    List<String> skip = const [],
  }) async {
    final response = await _functions.httpsCallable('userNameCleanup').call({
      'action': action,
      if (token != null) 'token': token,
      if (runId != null) 'runId': runId,
      if (skip.isNotEmpty) 'skip': skip,
    });
    return Map<String, dynamic>.from(response.data as Map);
  }

  /// CRM "Tüm Kullanıcılar" directory — customers and providers combined,
  /// unmasked contact fields. Backend: listAdminAllUsersHandler.
  Future<List<Map<String, dynamic>>> listAllUsers({
    required String environment,
    int limit = 100,
  }) async {
    final response = await _functions.httpsCallable('listAdminAllUsers').call({
      'environment': environment,
      'limit': limit,
    });
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['users'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  Future<AdminProviderMapResult> providerMap({
    required String environment,
    required String testRunId,
    String? city,
    String? district,
    String? neighborhood,
    String? category,
    bool availableOnly = false,
    bool emergencyOnly = false,
  }) async {
    final response = await _functions
        .httpsCallable('getAdminProviderMap')
        .call({
          'environment': environment,
          if (testRunId.isNotEmpty) 'testRunId': testRunId,
          if (city?.isNotEmpty == true) 'city': city,
          if (district?.isNotEmpty == true) 'district': district,
          if (neighborhood?.isNotEmpty == true) 'neighborhood': neighborhood,
          if (category?.isNotEmpty == true) 'category': category,
          'availableOnly': availableOnly,
          'emergencyOnly': emergencyOnly,
          'limit': 100,
        });
    return AdminProviderMapResult.fromMap(
      Map<String, dynamic>.from(response.data as Map),
    );
  }

  Future<Map<String, dynamic>> emergencyCandidates({
    required String jobId,
    required String testRunId,
  }) async {
    final response = await _functions
        .httpsCallable('getAdminEmergencyCandidates')
        .call({
          'jobId': jobId,
          'testRunId': testRunId,
          'environment': 'sandbox',
        });
    final data = Map<String, dynamic>.from(response.data as Map);
    if (data['bounded'] != true) {
      throw StateError('Acil sevk sorgusu sınırlandırılamadı.');
    }
    return {
      'candidates': (data['candidates'] as List? ?? const [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList(),
      'exclusions': (data['exclusions'] as List? ?? const [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList(),
    };
  }

  Future<void> sendEmergencyInvitation({
    required String jobId,
    required String providerId,
    required String testRunId,
    required double approximateDistanceKm,
  }) async {
    await _functions.httpsCallable('sendAdminEmergencyInvitation').call({
      'jobId': jobId,
      'providerId': providerId,
      'testRunId': testRunId,
      'environment': 'sandbox',
      'approximateDistanceKm': approximateDistanceKm,
      'reason': 'Phase 13 izole acil operasyon sevki',
    });
  }

  Future<Map<String, dynamic>> operationalLocation({
    required String jobId,
    required String testRunId,
  }) async {
    final response = await _functions
        .httpsCallable('getAdminOperationalLocation')
        .call({
          'jobId': jobId,
          'testRunId': testRunId,
          'environment': 'sandbox',
          'reason': 'Phase 13 izole operasyon konumu incelemesi',
        });
    return Map<String, dynamic>.from(response.data as Map);
  }

  Future<void> correctCustomerIdentity({
    required String customerId,
    required String firstName,
    required String lastName,
    required String reason,
    required String testRunId,
  }) async {
    await _functions.httpsCallable('correctAdminCustomerIdentity').call({
      'customerId': customerId,
      'firstName': firstName,
      'lastName': lastName,
      'reason': reason,
      'environment': 'sandbox',
      'testRunId': testRunId,
    });
  }

  /// Live-environment identity/KYC stopgap — writes fullName, identityNumber
  /// and verifiedAddress, the fields iyzico_checkout.ts requires before it
  /// will initialize a real payment, which no customer-facing screen
  /// currently collects.
  Future<void> setCustomerPaymentIdentity({
    String? customerId,
    String? email,
    required String firstName,
    required String lastName,
    required String identityNumber,
    required String verifiedAddress,
    required String reason,
    required String environment,
  }) async {
    await _functions.httpsCallable('correctAdminCustomerIdentity').call({
      if (customerId != null && customerId.isNotEmpty) 'customerId': customerId,
      if (email != null && email.isNotEmpty) 'email': email,
      'firstName': firstName,
      'lastName': lastName,
      'identityNumber': identityNumber,
      'verifiedAddress': verifiedAddress,
      'reason': reason,
      'environment': environment,
    });
  }

  /// Reverts an accidental provider registration (entering the provider
  /// interview screen writes isProvider:true immediately, before review) so
  /// a customer-only account stops being misrouted to the provider home.
  /// Refuses accounts whose application already reached admin review.
  Future<void> revertAccidentalProviderRegistration({
    String? userId,
    String? email,
    required String reason,
    required String environment,
  }) async {
    await _functions.httpsCallable('adminRevertAccidentalProviderRegistration').call({
      if (userId != null && userId.isNotEmpty) 'userId': userId,
      if (email != null && email.isNotEmpty) 'email': email,
      'reason': reason,
      'environment': environment,
    });
  }

  /// Recalculates a provider's trust profile (trust score, document
  /// compliance status, mandatory-training status) from source events —
  /// use when a stale profile is blocking offer acceptance even though the
  /// provider's underlying documents/training are actually fine.
  Future<void> recalculateProviderTrust({
    String? providerId,
    String? email,
    required String environment,
  }) async {
    await _functions.httpsCallable('recalculateProviderTrust').call({
      if (providerId != null && providerId.isNotEmpty) 'providerId': providerId,
      if (email != null && email.isNotEmpty) 'email': email,
      'environment': environment,
    });
  }

  /// Staff override of a provider's working-hours calendar — use when a
  /// provider is genuinely willing to work but their default 09:00-19:00
  /// shift blocks an otherwise-eligible offer acceptance.
  Future<void> updateProviderAvailability({
    String? providerId,
    String? email,
    required String reason,
    required String environment,
    String shiftStart = '00:00',
    String shiftEnd = '23:59',
  }) async {
    await _functions.httpsCallable('updateProviderAvailability').call({
      if (providerId != null && providerId.isNotEmpty) 'providerId': providerId,
      if (email != null && email.isNotEmpty) 'email': email,
      'reason': reason,
      'environment': environment,
      'shiftStart': shiftStart,
      'shiftEnd': shiftEnd,
      'workingDays': const [1, 2, 3, 4, 5, 6, 7],
    });
  }

  /// Clears a provider's active-job lock (activeJobId/isLockedByActiveJob)
  /// for jobs left stuck by data corruption — mirrors what a real OTP
  /// confirmation would have cleared.
  Future<void> releaseProviderActiveJobLock({
    String? providerId,
    String? email,
    required String reason,
  }) async {
    await _functions.httpsCallable('adminReleaseProviderActiveJobLock').call({
      if (providerId != null && providerId.isNotEmpty) 'providerId': providerId,
      if (email != null && email.isNotEmpty) 'email': email,
      'reason': reason,
    });
  }

  /// The actual account-level provider approval gate (setProviderAccountStatus
  /// in provider_capability_admin.ts) — flips providerStatus from
  /// pending_review to approved/rejected and grants the can*/documentsApproved
  /// flags offer/checkout eligibility actually reads. Replaces the old direct
  /// Firestore write (FirestoreService.approveProviderApplication /
  /// rejectProviderApplication), which firestore.rules never actually let
  /// take a provider out of pending_review.
  Future<void> setProviderAccountStatus({
    required String providerId,
    required String status,
    String reason = '',
  }) async {
    await _functions.httpsCallable('setProviderAccountStatus').call({
      'providerId': providerId,
      'status': status,
      'reason': reason,
    });
  }
}
