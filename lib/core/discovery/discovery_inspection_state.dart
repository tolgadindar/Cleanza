import 'discovery_form_schemas.dart';
import 'discovery_media_step_logic.dart';
import 'discovery_trade_catalog.dart';

/// Keşif inceleme oturum durumu — taslak kayıt ve geri yükleme.
class DiscoveryInspectionState {
  DiscoveryInspectionState({
    Map<String, dynamic>? formAnswers,
    List<SelectedDiscoveryTrade>? selectedTrades,
    Map<String, List<Map<String, dynamic>>>? mediaByGroup,
    this.operatorNotes = '',
    this.currentStepIndex = 0,
    this.schemaId,
    this.stepByStepExplained = false,
    this.teamModelExplained = false,
    this.paymentDifferenceExplained = false,
    this.customerWillChooseInApp = false,
    this.executionModelOperatorNote = '',
  }) : formAnswers = formAnswers ?? <String, dynamic>{},
       selectedTrades = selectedTrades ?? <SelectedDiscoveryTrade>[],
       mediaByGroup = mediaByGroup ?? <String, List<Map<String, dynamic>>>{};

  Map<String, dynamic> formAnswers;
  List<SelectedDiscoveryTrade> selectedTrades;
  Map<String, List<Map<String, dynamic>>> mediaByGroup;
  String operatorNotes;
  int currentStepIndex;
  String? schemaId;

  bool stepByStepExplained;
  bool teamModelExplained;
  bool paymentDifferenceExplained;
  bool customerWillChooseInApp;
  String executionModelOperatorNote;

  Map<String, dynamic> toDraftMap() => {
    'formAnswers': formAnswers,
    'selectedTrades': selectedTrades.map((t) => t.toMap()).toList(),
    'mediaByGroup': mediaByGroup,
    'operatorNotes': operatorNotes,
    'currentStepIndex': currentStepIndex,
    'stepOrderVersion': 2,
    if (schemaId != null) 'schemaId': schemaId,
    'stepByStepExplained': stepByStepExplained,
    'teamModelExplained': teamModelExplained,
    'paymentDifferenceExplained': paymentDifferenceExplained,
    'customerWillChooseInApp': customerWillChooseInApp,
    'executionModelOperatorNote': executionModelOperatorNote,
    'updatedAt': DateTime.now().toIso8601String(),
  };

  /// Old order: photo=6, trades=7, risk=8 → New: risk=6, photo=7, trades=8.
  static int migrateStepIndex(int raw, {required int stepOrderVersion}) {
    if (stepOrderVersion >= 2) return raw;
    switch (raw) {
      case 6:
        return 7;
      case 7:
        return 8;
      case 8:
        return 6;
      default:
        return raw;
    }
  }

  factory DiscoveryInspectionState.fromDraft(Map<String, dynamic>? draft) {
    if (draft == null || draft.isEmpty) return DiscoveryInspectionState();
    final tradesRaw = draft['selectedTrades'];
    final trades = <SelectedDiscoveryTrade>[];
    if (tradesRaw is List) {
      for (final item in tradesRaw) {
        if (item is Map) {
          trades.add(
            SelectedDiscoveryTrade.fromMap(Map<String, dynamic>.from(item)),
          );
        }
      }
    }
    final mediaRaw = draft['mediaByGroup'];
    final media = <String, List<Map<String, dynamic>>>{};
    if (mediaRaw is Map) {
      for (final entry in mediaRaw.entries) {
        if (entry.value is List) {
          final canonical = DiscoveryMediaStepLogic.normalizeGroupId(
            entry.key.toString(),
          );
          if (canonical.isEmpty) continue;
          final list = (entry.value as List).whereType<Map>().map((m) {
            final map = Map<String, dynamic>.from(m);
            map['mediaGroupId'] = canonical;
            map['groupId'] = canonical;
            return map;
          }).toList();
          final existing = media[canonical] ?? <Map<String, dynamic>>[];
          final seen = existing
              .map((m) => m['mediaId']?.toString() ?? '')
              .where((id) => id.isNotEmpty)
              .toSet();
          for (final m in list) {
            final mid = m['mediaId']?.toString() ?? '';
            if (mid.isNotEmpty && seen.contains(mid)) continue;
            if (mid.isNotEmpty) seen.add(mid);
            existing.add(m);
          }
          media[canonical] = existing;
        }
      }
    }
    final version = (draft['stepOrderVersion'] as num?)?.toInt() ?? 1;
    final rawStep = (draft['currentStepIndex'] as num?)?.toInt() ?? 0;
    return DiscoveryInspectionState(
      formAnswers: draft['formAnswers'] is Map
          ? Map<String, dynamic>.from(draft['formAnswers'] as Map)
          : null,
      selectedTrades: trades,
      mediaByGroup: media,
      operatorNotes: draft['operatorNotes']?.toString() ?? '',
      currentStepIndex: migrateStepIndex(rawStep, stepOrderVersion: version),
      schemaId: draft['schemaId']?.toString(),
      stepByStepExplained: draft['stepByStepExplained'] == true,
      teamModelExplained: draft['teamModelExplained'] == true,
      paymentDifferenceExplained: draft['paymentDifferenceExplained'] == true,
      customerWillChooseInApp: draft['customerWillChooseInApp'] == true,
      executionModelOperatorNote:
          draft['executionModelOperatorNote']?.toString() ?? '',
    );
  }

  /// Müşteriye gösterilecek özet.
  Map<String, dynamic> buildCustomerSummary(DiscoveryFormSchema schema) {
    final ordered = List<SelectedDiscoveryTrade>.from(selectedTrades)
      ..sort((a, b) {
        final pa = a.priority;
        final pb = b.priority;
        if (pa != pb) return pa.compareTo(pb);
        return a.label.compareTo(b.label);
      });
    final steps = <String>[];
    for (final trade in ordered) {
      steps.add('${trade.priority}. ${trade.label}: ${trade.description}');
    }
    return {
      'title': 'Keşif Raporu Özeti',
      'workSummary':
          formAnswers['operator_summary']?.toString() ??
          formAnswers['customer_request']?.toString() ??
          '',
      'requiredSteps': steps,
      // Sunucu workPlan sırasıyla üzerine yazar; geçici önizleme.
      'nextOpenJob': steps.isNotEmpty
          ? steps.first.split(':').first.trim()
          : null,
      'pendingSteps': steps.length > 1 ? steps.sublist(1) : <String>[],
      'riskNotes': formAnswers['risk_notes']?.toString(),
      'materialNotes': formAnswers['material_notes']?.toString(),
      'approxSqm': formAnswers['approx_sqm']?.toString(),
      'schemaTitle': schema.title,
    };
  }

  /// Sunucuya gönderilecek rapor.
  Map<String, dynamic> buildReportPayload({
    required String operatorId,
    required String operatorName,
    required DiscoveryFormSchema schema,
  }) {
    final tradeKeys = selectedTrades.map((t) => t.tradeKey).toList();
    final tradeDetails = <String, String>{
      for (final t in selectedTrades) t.tradeKey: t.description,
    };
    final customerSummary = buildCustomerSummary(schema);

    return {
      'schemaId': schema.schemaId,
      'schemaVersion': 2,
      'summary': formAnswers['operator_summary']?.toString() ?? '',
      'formAnswers': formAnswers,
      'measurements': {
        'approxSqm': formAnswers['approx_sqm'],
        'roomCount':
            formAnswers['room_count'] ?? formAnswers['affected_room_count'],
        'facadeSqm': formAnswers['facade_sqm'],
        'bathroomSqm': formAnswers['bathroom_sqm'],
        'kitchenSqm': formAnswers['kitchen_sqm'],
      },
      'requiredTradeKeys': tradeKeys,
      'requiredTrades': tradeKeys,
      'selectedTrades': selectedTrades.map((t) => t.toMap()).toList(),
      'tradeDetails': tradeDetails,
      'tradeScopes': tradeDetails,
      'riskNotes': formAnswers['risk_notes']?.toString() ?? '',
      'materialNotes': formAnswers['material_notes']?.toString() ?? '',
      'customerExpectations':
          formAnswers['customer_expectation']?.toString() ?? '',
      'sequencePlan': formAnswers['work_sequence_notes']?.toString() ?? '',
      'parallelWorkPossible': formAnswers['parallel_work_possible'] == true,
      'mediaByGroup': mediaByGroup,
      'media': mediaByGroup.values.expand((list) => list).toList(),
      'operatorNotes': operatorNotes,
      'customerSummary': customerSummary,
      'operatorId': operatorId,
      'operatorName': operatorName,
      'executionModelExplanation': {
        'stepByStepExplained': stepByStepExplained,
        'teamModelExplained': teamModelExplained,
        'paymentDifferenceExplained': paymentDifferenceExplained,
        'customerWillChooseInApp': customerWillChooseInApp,
        'operatorNote': executionModelOperatorNote.trim(),
        'explainedAt': DateTime.now().toIso8601String(),
      },
    };
  }

  bool get isExecutionModelExplanationComplete =>
      stepByStepExplained &&
      teamModelExplained &&
      paymentDifferenceExplained &&
      customerWillChooseInApp &&
      executionModelOperatorNote.trim().length >= 10;
}
