import 'package:cloud_functions/cloud_functions.dart';

class CrmWorkspaceService {
  CrmWorkspaceService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> getAgentDashboard({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getAgentCrmDashboard').call({
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getCustomer360({
    required String customerId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getAdminCustomer360').call({
      'customerId': customerId,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getProvider360({
    required String providerId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getAdminProvider360').call({
      'providerId': providerId,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> createCase(Map<String, dynamic> payload) async {
    final result = await _functions.httpsCallable('createCrmCase').call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> updateCase(Map<String, dynamic> payload) async {
    final result = await _functions.httpsCallable('updateCrmCase').call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> assignCase({
    required String caseId,
    required String assignedAgentId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('assignCrmCase').call({
      'caseId': caseId,
      'assignedAgentId': assignedAgentId,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> addCaseNote({
    required String caseId,
    required String note,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('addCrmCaseNote').call({
      'caseId': caseId,
      'note': note,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> resolveCase({
    required String caseId,
    String resolutionCode = 'resolved',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('resolveCrmCase').call({
      'caseId': caseId,
      'resolutionCode': resolutionCode,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Owner request 2026-10-18: a free-form AI call — staff write what the
  /// call should be about, Elif talks about exactly that instead of one of
  /// the fixed purposes (satisfaction/onboarding/interview). Either
  /// [toNumber] or one of [customerId]/[providerId] (to look the phone up)
  /// is required; the backend throws if neither resolves to a number.
  Future<Map<String, dynamic>> triggerCustomAiCall({
    required String topic,
    String? toNumber,
    String? targetName,
    String? customerId,
    String? providerId,
  }) async {
    final result = await _functions.httpsCallable('adminTriggerCustomAiCall').call({
      'topic': topic,
      if (toNumber != null && toNumber.isNotEmpty) 'toNumber': toNumber,
      if (targetName != null && targetName.isNotEmpty) 'targetName': targetName,
      if (customerId != null && customerId.isNotEmpty) 'customerId': customerId,
      if (providerId != null && providerId.isNotEmpty) 'providerId': providerId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> reopenCase({
    required String caseId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('reopenCrmCase').call({
      'caseId': caseId,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Personelin elle "aradım / SMS attım / mesaj gönderdim" işaretlemesi —
  /// AI aramaları otomatik loglanır, insan aramaları için bu gerekir
  /// (2026-10-12 red-team denetimi).
  Future<Map<String, dynamic>> logManualContact({
    required String caseId,
    required String kind,
    String? note,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('logCaseManualContact').call({
      'caseId': caseId,
      'kind': kind,
      if (note != null && note.isNotEmpty) 'note': note,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getCaseDetail({
    required String caseId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getCrmCaseDetail').call({
      'caseId': caseId,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<List<Map<String, dynamic>>> listCases({
    String environment = 'sandbox',
    String? testRunId,
    String? queue,
    bool assignedToMe = false,
    int limit = 25,
  }) async {
    final result = await _functions.httpsCallable('listCrmCases').call({
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
      if (queue != null) 'queue': queue,
      'assignedToMe': assignedToMe,
      'limit': limit,
    });
    final data = Map<String, dynamic>.from(result.data as Map);
    return (data['cases'] as List? ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  Future<Map<String, dynamic>> createTask(Map<String, dynamic> payload) async {
    final result = await _functions.httpsCallable('createCrmTask').call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> completeTask({
    required String taskId,
    String? completionNote,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('completeCrmTask').call({
      'taskId': taskId,
      if (completionNote != null) 'completionNote': completionNote,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<List<Map<String, dynamic>>> listTasks({
    String environment = 'sandbox',
    String? testRunId,
    String view = 'mine',
    int limit = 25,
  }) async {
    final result = await _functions.httpsCallable('listCrmTasks').call({
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
      'view': view,
      'limit': limit,
    });
    final data = Map<String, dynamic>.from(result.data as Map);
    return (data['tasks'] as List? ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  Future<Map<String, dynamic>> getSupervisorSnapshot({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getSupervisorCrmSnapshot').call({
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// CRM "Satıcı Adayları": the sales caller's work list, in server order
  /// (hot -> timed recalls -> warm -> cold), with the day's count and the funnel.
  Future<Map<String, dynamic>> listSellerProspectQueue() async {
    final result = await _functions.httpsCallable('listSellerProspectQueue').call();
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// One outcome per call to a seller prospect. The server decides the firm's
  /// next state and whether the approved link SMS is sent (`sms` in the result:
  /// sent / landline / outside_hours / already_sent / failed / not_requested).
  /// [linkPhone]: the mobile the firm gave on the call; the link SMS goes there.
  Future<Map<String, dynamic>> recordSellerProspectOutcome({
    required String prospectId,
    required String outcome,
    int? recallAtMs,
    String? reason,
    String? note,
    String? linkPhone,
  }) async {
    final result = await _functions.httpsCallable('recordSellerProspectOutcome').call({
      'prospectId': prospectId,
      'outcome': outcome,
      if (recallAtMs != null) 'recallAtMs': recallAtMs,
      if (reason != null && reason.isNotEmpty) 'reason': reason,
      if (note != null && note.isNotEmpty) 'note': note,
      if (linkPhone != null && linkPhone.isNotEmpty) 'linkPhone': linkPhone,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }
}
