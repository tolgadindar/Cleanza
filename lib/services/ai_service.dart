import 'package:cloud_functions/cloud_functions.dart';

import '../core/crm/ai_assistance_data.dart';

class AiService {
  AiService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<CustomerAiDraftResult> createCustomerDraft({
    required String description,
    String? city,
    String? district,
    String? priceRangeText,
    bool isLargeUncertain = false,
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions
        .httpsCallable('createCustomerAiDraft')
        .call({
          'description': description,
          if (city != null) 'city': city,
          if (district != null) 'district': district,
          if (priceRangeText != null) 'priceRangeText': priceRangeText,
          'isLargeUncertain': isLargeUncertain,
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    return CustomerAiDraftResult.fromMap(
      Map<String, dynamic>.from(result.data),
    );
  }

  Future<CustomerAiDraftResult> continueCustomerDraft({
    required String conversationId,
    required String answer,
  }) async {
    final result = await _functions
        .httpsCallable('continueCustomerAiDraft')
        .call({'conversationId': conversationId, 'answer': answer});
    return CustomerAiDraftResult.fromMap(
      Map<String, dynamic>.from(result.data),
    );
  }

  Future<Map<String, dynamic>> confirmCustomerDraft({
    required String conversationId,
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions
        .httpsCallable('confirmCustomerAiDraft')
        .call({
          'conversationId': conversationId,
          'confirmed': true,
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data);
  }

  Future<ProviderAiBrief> getProviderBrief({
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions.httpsCallable('getProviderAiBrief').call({
      'environment': environment,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
    });
    return ProviderAiBrief.fromMap(Map<String, dynamic>.from(result.data));
  }

  Future<Map<String, dynamic>> createProviderMessageDraft({
    required String jobId,
    String tone = 'professional',
  }) async {
    final result = await _functions
        .httpsCallable('createProviderMessageDraft')
        .call({'jobId': jobId, 'tone': tone});
    return Map<String, dynamic>.from(result.data);
  }

  Future<AgentCopilotSummary> getAgentCaseSummary({
    String? caseId,
    List<String>? missingEvidence,
    bool slaRisk = false,
  }) async {
    final result = await _functions
        .httpsCallable('getAgentAiCaseSummary')
        .call({
          if (caseId != null) 'caseId': caseId,
          if (missingEvidence != null) 'missingEvidence': missingEvidence,
          'slaRisk': slaRisk,
        });
    return AgentCopilotSummary.fromMap(Map<String, dynamic>.from(result.data));
  }

  Future<Map<String, dynamic>> getAgentNextAction({
    String recommendationType = 'suggest_case_update',
    String requiredPermission = 'cases.update',
  }) async {
    final result = await _functions.httpsCallable('getAgentAiNextAction').call({
      'recommendationType': recommendationType,
      'requiredPermission': requiredPermission,
    });
    return Map<String, dynamic>.from(result.data);
  }

  Future<Map<String, dynamic>> moderateMessage({
    required String message,
    String sourceType = 'chat',
    String? sourceId,
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions
        .httpsCallable('moderatePlatformMessage')
        .call({
          'message': message,
          'sourceType': sourceType,
          if (sourceId != null) 'sourceId': sourceId,
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data);
  }

  Future<PilotReadinessOverview> getPilotReadinessOverview({
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions
        .httpsCallable('getPilotReadinessOverview')
        .call({
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    return PilotReadinessOverview.fromMap(
      Map<String, dynamic>.from(result.data),
    );
  }

  Future<PilotReadinessOverview> evaluatePilotReadiness({
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions
        .httpsCallable('evaluatePilotReadiness')
        .call({
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    return PilotReadinessOverview.fromMap(
      Map<String, dynamic>.from(result.data),
    );
  }

  Future<Map<String, dynamic>> approvePilotLaunch({
    required String reason,
    String? supervisorId,
    String? rollbackPlan,
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions.httpsCallable('approvePilotLaunch').call({
      'reason': reason,
      'environment': environment,
      if (supervisorId != null) 'supervisorId': supervisorId,
      if (rollbackPlan != null) 'rollbackPlan': rollbackPlan,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
      'scope': {'city': 'İzmir'},
    });
    return Map<String, dynamic>.from(result.data);
  }

  Future<Map<String, dynamic>> getPilotMonitoring({
    String? testRunId,
    String environment = 'sandbox',
  }) async {
    final result = await _functions
        .httpsCallable('getPilotMonitoringOverview')
        .call({
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data);
  }

  /// Cleanza Rehber serbest sohbet (Canlı Destek) — gerçek LLM yanıtı.
  Future<Map<String, dynamic>> sendCleanzaRehberMessage({
    required String message,
    String? conversationId,
    String? testRunId,
    String? guestSessionId,
  }) async {
    final result = await _functions
        .httpsCallable('sendCleanzaRehberMessage')
        .call({
          'message': message,
          if (conversationId != null) 'conversationId': conversationId,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
          if (guestSessionId != null) 'guestSessionId': guestSessionId,
        });
    return Map<String, dynamic>.from(result.data);
  }

  /// Usta Rehber serbest sohbet (usta tarafı) — gerçek LLM yanıtı.
  Future<Map<String, dynamic>> sendProviderRehberMessage({
    required String message,
    String? conversationId,
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('sendProviderRehberMessage')
        .call({
          'message': message,
          if (conversationId != null) 'conversationId': conversationId,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data);
  }

  /// CRM Rehber serbest sohbet (personel tarafı) — gerçek LLM yanıtı,
  /// her mesajda canlı operasyonel özetle (anlaşmazlık/SLA/onay) beslenir.
  Future<Map<String, dynamic>> sendCrmRehberMessage({
    required String message,
    String? conversationId,
    String? caseId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('sendCrmRehberMessage').call({
      'message': message,
      if (conversationId != null) 'conversationId': conversationId,
      if (caseId != null && caseId.isNotEmpty) 'caseId': caseId,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data);
  }

  Future<void> submitFeedback({
    required String runId,
    required String feedbackType,
    String? testRunId,
  }) async {
    await _functions.httpsCallable('submitAiFeedback').call({
      'runId': runId,
      'feedbackType': feedbackType,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
      'environment': 'sandbox',
    });
  }
}
