class CustomerAiDraftResult {
  const CustomerAiDraftResult({
    required this.conversationId,
    this.runId,
    this.assistantMessage,
    this.clarifyingQuestion,
    this.draft = const {},
    this.isBindingPrice = false,
  });

  final String? conversationId;
  final String? runId;
  final String? assistantMessage;
  final String? clarifyingQuestion;
  final Map<String, dynamic> draft;
  final bool isBindingPrice;

  factory CustomerAiDraftResult.fromMap(Map<String, dynamic> map) {
    return CustomerAiDraftResult(
      conversationId: map['conversationId'] as String?,
      runId: map['runId'] as String?,
      assistantMessage: map['assistantMessage'] as String?,
      clarifyingQuestion: map['clarifyingQuestion'] as String?,
      draft: Map<String, dynamic>.from(map['draft'] as Map? ?? {}),
      isBindingPrice: map['isBindingPrice'] == true,
    );
  }
}

class ProviderAiBrief {
  const ProviderAiBrief({
    required this.todaySummary,
    required this.nextAction,
    required this.evidenceReminder,
    this.eligibilityNote,
    this.messageDraftHint,
  });

  final String todaySummary;
  final String nextAction;
  final String evidenceReminder;
  final String? eligibilityNote;
  final String? messageDraftHint;

  factory ProviderAiBrief.fromMap(Map<String, dynamic> map) {
    return ProviderAiBrief(
      todaySummary: map['todaySummary'] as String? ?? '',
      nextAction: map['nextAction'] as String? ?? '',
      evidenceReminder: map['evidenceReminder'] as String? ?? '',
      eligibilityNote: map['eligibilityNote'] as String?,
      messageDraftHint: map['messageDraftHint'] as String?,
    );
  }
}

class AgentCopilotSummary {
  const AgentCopilotSummary({
    required this.ozet,
    required this.riskler,
    required this.eksikBilgiler,
    required this.onerilenSonrakiAdim,
    required this.gerekliYetki,
    required this.taslakMesaj,
  });

  final String ozet;
  final List<String> riskler;
  final List<String> eksikBilgiler;
  final String onerilenSonrakiAdim;
  final String gerekliYetki;
  final String taslakMesaj;

  factory AgentCopilotSummary.fromMap(Map<String, dynamic> map) {
    return AgentCopilotSummary(
      ozet: map['ozet'] as String? ?? '',
      riskler: List<String>.from(map['riskler'] as List? ?? []),
      eksikBilgiler: List<String>.from(map['eksikBilgiler'] as List? ?? []),
      onerilenSonrakiAdim: map['onerilenSonrakiAdim'] as String? ?? '',
      gerekliYetki: map['gerekliYetki'] as String? ?? '',
      taslakMesaj: map['taslakMesaj'] as String? ?? '',
    );
  }
}

class PilotReadinessCheck {
  const PilotReadinessCheck({
    required this.checkId,
    required this.label,
    required this.status,
    required this.detail,
  });

  final String checkId;
  final String label;
  final String status;
  final String detail;

  factory PilotReadinessCheck.fromMap(Map<String, dynamic> map) {
    return PilotReadinessCheck(
      checkId: map['checkId'] as String? ?? '',
      label: map['label'] as String? ?? '',
      status: map['status'] as String? ?? 'not_tested',
      detail: map['detail'] as String? ?? '',
    );
  }
}

class PilotReadinessOverview {
  const PilotReadinessOverview({
    required this.city,
    required this.overall,
    required this.checks,
    this.blockedCount = 0,
    this.warningCount = 0,
    this.autoActivation = false,
    this.checkRecordId,
  });

  final String city;
  final String overall;
  final List<PilotReadinessCheck> checks;
  final int blockedCount;
  final int warningCount;
  final bool autoActivation;
  final String? checkRecordId;

  factory PilotReadinessOverview.fromMap(Map<String, dynamic> map) {
    final rawChecks = map['checks'] as List? ?? [];
    return PilotReadinessOverview(
      city: map['city'] as String? ?? 'İzmir',
      overall: map['overall'] as String? ?? 'not_tested',
      checks: rawChecks
          .map(
            (e) => PilotReadinessCheck.fromMap(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList(),
      blockedCount: (map['blockedCount'] as num?)?.toInt() ?? 0,
      warningCount: (map['warningCount'] as num?)?.toInt() ?? 0,
      autoActivation: map['autoActivation'] == true,
      checkRecordId: map['checkRecordId'] as String?,
    );
  }
}

const kCustomerAiFallbackTr =
    'Akıllı asistan şu anda kullanılamıyor. Hizmet talebinizi standart form üzerinden oluşturabilirsiniz.';

const kProhibitedAiProjectionKeys = <String>[
  'phone',
  'email',
  'iban',
  'internalNotes',
  'subMerchantKey',
  'card',
  'token',
  'secret',
];

bool containsProhibitedAiProjection(Map<String, dynamic> map) {
  for (final key in map.keys) {
    final lower = key.toLowerCase();
    if (kProhibitedAiProjectionKeys.any((p) => lower.contains(p.toLowerCase()))) {
      return true;
    }
    final value = map[key];
    if (value is Map) {
      if (containsProhibitedAiProjection(Map<String, dynamic>.from(value))) {
        return true;
      }
    }
  }
  return false;
}
