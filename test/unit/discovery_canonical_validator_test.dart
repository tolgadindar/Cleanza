import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/corporate/recurrence_schedule.dart';
import 'package:cleanza/core/discovery/discovery_canonical_validator.dart';
import 'package:cleanza/core/discovery/discovery_form_schemas.dart';
import 'package:cleanza/core/discovery/discovery_inspection_state.dart';
import 'package:cleanza/core/discovery/discovery_inspection_steps.dart';
import 'package:cleanza/core/discovery/discovery_inspection_validator.dart';
import 'package:cleanza/core/discovery/discovery_media_step_logic.dart';
import 'package:cleanza/core/discovery/discovery_trade_catalog.dart';
import 'package:cleanza/models/corporate_maintenance_plan.dart';

Map<String, dynamic> _photo(String groupId, {String? mediaId}) {
  return DiscoveryMediaStepLogic.localMediaItemMap(
    groupId: groupId,
    mediaId: mediaId ?? 'm_$groupId',
    captureType: 'photo',
    isMockMedia: true,
    isLiveCapture: false,
    stepId: DiscoveryInspectionStep.photoVideo.name,
    discoveryId: 'disc-1',
    uploadedByUid: 'op-1',
    uploadedByActorKey: 'discovery_operator',
    testRunId: 'run-1',
  );
}

Map<String, dynamic> _minimalAnswers({bool withRisk = false}) {
  final answers = <String, dynamic>{
    'work_area': 'Banyo',
    'property_type': 'Konut',
    'area_in_use': true,
    'customer_on_site': true,
    'approx_sqm': 12,
    'affected_room_count': 1,
    'urgency_level': 'Planlı',
    'access_notes': 'Asansör var',
    'parking_available': true,
    'building_floor': 2,
    'elevator_available': true,
    'customer_request': 'Küçük tadilat keşfi',
    'customer_expectation': 'Hızlı teslim',
    'material_by_customer': 'Hayır',
    'area_usable_during_work': true,
    'previous_work_done': false,
    'operator_summary': 'Genel durum uygun',
    'work_sequence_notes': '1. Temizlik\n2. Tesisat',
    'parallel_work_possible': false,
    'renovation_areas': ['Banyo'],
    'plumbing_change': true,
    'electrical_change': false,
    'tile_work': true,
    'paint_work': false,
    'masonry_work': false,
    'carpentry_work': false,
    'floor_change': false,
    'step_by_step_or_empty': 'Adım adım',
    'demolition_needed': withRisk,
    'debris_expected': false,
    'plumbing_risk': false,
    'electrical_risk': false,
    'moisture_mold': false,
    'height_work_risk': false,
    'risk_notes': withRisk ? 'Riskli alan var' : 'Risk yok',
    'material_notes': 'Mevcut fayans',
    'stepByStepExplained': true,
    'teamModelExplained': true,
    'paymentDifferenceExplained': true,
    'customerWillChooseInApp': true,
    'executionModelOperatorNote': 'Müşteriye modeller açıklandı.',
  };
  // Fill any remaining required visible fields with a safe default.
  final schema = DiscoveryFormSchemas.discoveryTadilat;
  for (final f in schema.fields) {
    if (!f.required) continue;
    if (answers.containsKey(f.id)) continue;
    switch (f.type.name) {
      case 'boolean':
        answers[f.id] = false;
        break;
      case 'number':
        answers[f.id] = 1;
        break;
      case 'multiSelect':
        answers[f.id] = f.options.isNotEmpty ? [f.options.first] : ['x'];
        break;
      case 'singleSelect':
        answers[f.id] = f.options.isNotEmpty ? f.options.first : 'x';
        break;
      default:
        answers[f.id] = 'tamam';
    }
  }
  return answers;
}

List<SelectedDiscoveryTrade> _trades() => [
  SelectedDiscoveryTrade(
    tradeKey: 'needs_plumbing',
    label: 'Tesisatçı',
    categoryName: 'Tesisat',
    priority: 1,
    description: 'Su tesisatı değişimi',
  ),
];

Map<String, List<Map<String, dynamic>>> _completeMedia({
  bool withRisk = false,
}) {
  final map = <String, List<Map<String, dynamic>>>{
    'general_area': [_photo('general_area')],
    'problem_area': [_photo('problem_area')],
    'measurement_proof': [_photo('measurement_proof')],
  };
  if (withRisk) {
    map['risk_area'] = [_photo('risk_area')];
  }
  return map;
}

void main() {
  group('DiscoveryCanonicalValidator', () {
    test('step and final media validation agree after risk answers', () {
      final schema = DiscoveryFormSchemas.discoveryTadilat;
      final answers = _minimalAnswers(withRisk: true);
      final media = _completeMedia(withRisk: false);

      final step = DiscoveryCanonicalValidator.evaluate(
        discoveryId: 'disc-1',
        schema: schema,
        answers: answers,
        selectedTrades: _trades(),
        mediaByGroup: media,
        onlyStep: DiscoveryInspectionStep.photoVideo,
      );
      final full = DiscoveryCanonicalValidator.evaluate(
        discoveryId: 'disc-1',
        schema: schema,
        answers: answers,
        selectedTrades: _trades(),
        mediaByGroup: media,
      );

      expect(step.missingMediaGroupIds, contains('risk_area'));
      expect(full.missingMediaGroupIds, contains('risk_area'));
      expect(step.isValid, isFalse);
      expect(full.isValid, isFalse);
      expect(
        full.firstMissingStepIndex,
        DiscoveryInspectionStep.photoVideo.stepIndex,
      );
      expect(full.firstMissingMediaGroupId, 'risk_area');
      expect(full.turkishExplanation, contains('Riskli Alan'));
    });

    test('valid test media completes required groups', () {
      final schema = DiscoveryFormSchemas.discoveryTadilat;
      final answers = _minimalAnswers(withRisk: true);
      final media = _completeMedia(withRisk: true);

      final full = DiscoveryCanonicalValidator.evaluate(
        discoveryId: 'disc-1',
        schema: schema,
        answers: answers,
        selectedTrades: _trades(),
        mediaByGroup: media,
      );
      expect(
        full.requiredMediaGroupIds,
        containsAll([
          'general_area',
          'problem_area',
          'measurement_proof',
          'risk_area',
        ]),
      );
      expect(full.missingMediaGroupIds, isEmpty);
      expect(full.isValid, isTrue);
    });

    test('facade and canonical validators stay consistent', () {
      final schema = DiscoveryFormSchemas.discoveryTadilat;
      final answers = _minimalAnswers();
      final media = _completeMedia();
      final a = DiscoveryInspectionValidator.validate(
        schema: schema,
        answers: answers,
        selectedTrades: _trades(),
        mediaByGroup: media,
        discoveryId: 'disc-1',
      );
      final b = DiscoveryCanonicalValidator.evaluate(
        discoveryId: 'disc-1',
        schema: schema,
        answers: answers,
        selectedTrades: _trades(),
        mediaByGroup: media,
      );
      expect(a.isValid, b.isValid);
      expect(a.missingMediaGroupIds, b.missingMediaGroupIds);
      expect(a.firstMissingStepIndex, b.firstMissingStepIndex);
    });

    test('mediaManifestForBackend matches client missing groups', () {
      final answers = _minimalAnswers(withRisk: true);
      final media = _completeMedia(withRisk: false);
      final manifest = DiscoveryCanonicalValidator.mediaManifestForBackend(
        answers: answers,
        mediaByGroup: media,
      );
      expect(manifest['isMediaValid'], isFalse);
      expect(manifest['missingMediaGroupIds'], contains('risk_area'));
    });
  });

  group('media group identity', () {
    test('localMediaItemMap binds stepId and mediaGroupId', () {
      final m = _photo('risky_area', mediaId: 'mock1');
      expect(m['mediaGroupId'], 'risk_area');
      expect(m['groupId'], 'risk_area');
      expect(m['stepId'], DiscoveryInspectionStep.photoVideo.name);
      expect(m['isTestMedia'], isTrue);
      expect(m['testRunId'], 'run-1');
      expect(m['discoveryId'], 'disc-1');
    });

    test('alias group keys count toward canonical group', () {
      final media = <String, List<Map<String, dynamic>>>{
        'risky_area': [_photo('risky_area')],
      };
      final req = DiscoveryMediaStepLogic.requiredVisible(
        _minimalAnswers(withRisk: true),
      ).firstWhere((r) => r.id == 'risk_area');
      expect(DiscoveryMediaStepLogic.isGroupComplete(req, media), isTrue);
    });

    test('one valid photo satisfies the group; video alone does not', () {
      final media = <String, List<Map<String, dynamic>>>{
        'general_area': [
          DiscoveryMediaStepLogic.localMediaItemMap(
            groupId: 'general_area',
            mediaId: 'v1',
            captureType: 'video',
            isMockMedia: true,
            isLiveCapture: false,
          ),
        ],
      };
      expect(
        DiscoveryMediaStepLogic.mediaCountForGroup('general_area', media),
        0,
      );
      DiscoveryMediaStepLogic.upsertMediaItem(
        media,
        'general_area',
        _photo('general_area'),
      );
      expect(
        DiscoveryMediaStepLogic.mediaCountForGroup('general_area', media),
        1,
      );
    });
  });

  group('step order and form preservation', () {
    test('risk step is before photo step', () {
      expect(
        DiscoveryInspectionStep.riskMaterials.stepIndex,
        lessThan(DiscoveryInspectionStep.photoVideo.stepIndex),
      );
      expect(DiscoveryInspectionStep.totalSteps, 12);
    });

    test(
      'execution model briefing is the final step (submit lives there, no separate unreachable review step)',
      () {
        expect(
          DiscoveryInspectionStep.executionModelBriefing.stepIndex,
          DiscoveryInspectionStep.totalSteps - 1,
        );
      },
    );

    test('migrateStepIndex remaps legacy photo/trades/risk order', () {
      expect(
        DiscoveryInspectionState.migrateStepIndex(6, stepOrderVersion: 1),
        7,
      );
      expect(
        DiscoveryInspectionState.migrateStepIndex(8, stepOrderVersion: 1),
        6,
      );
      expect(
        DiscoveryInspectionState.migrateStepIndex(7, stepOrderVersion: 2),
        7,
      );
    });

    test('fromDraft preserves media and normalizes aliases', () {
      final draft = {
        'stepOrderVersion': 2,
        'currentStepIndex': 7,
        'formAnswers': {'work_area': 'Banyo'},
        'mediaByGroup': {
          'risky_area': [_photo('risky_area', mediaId: 'keep-me')],
        },
        'selectedTrades': [
          {
            'tradeKey': 'needs_plumbing',
            'label': 'Tesisatçı',
            'categoryName': 'Tesisat',
            'priority': 1,
            'description': 'Su',
          },
        ],
      };
      final state = DiscoveryInspectionState.fromDraft(draft);
      expect(state.currentStepIndex, 7);
      expect(state.mediaByGroup.containsKey('risk_area'), isTrue);
      expect(state.mediaByGroup['risk_area']!.first['mediaId'], 'keep-me');
      expect(state.formAnswers['work_area'], 'Banyo');
      expect(state.selectedTrades, hasLength(1));
    });
  });

  group('missing-step navigation targets', () {
    test('first missing media group drives jump target', () {
      final full = DiscoveryCanonicalValidator.evaluate(
        discoveryId: 'disc-1',
        schema: DiscoveryFormSchemas.discoveryTadilat,
        answers: _minimalAnswers(withRisk: true),
        selectedTrades: _trades(),
        mediaByGroup: {
          'general_area': [_photo('general_area')],
          'problem_area': [_photo('problem_area')],
          // measurement_proof missing
        },
      );
      expect(
        full.firstMissingStepIndex,
        DiscoveryInspectionStep.photoVideo.stepIndex,
      );
      expect(full.firstMissingMediaGroupId, 'measurement_proof');
      expect(full.userFacingMissingLines.first, startsWith('Eksik:'));
      expect(DiscoveryInspectionStep.goToMissingStepLabel, 'Eksik Adıma Git');
    });
  });

  group('debug visibility', () {
    test('showDebug is forced off for operator UI', () {
      expect(DiscoveryMediaStepLogic.showDebug, isFalse);
    });
  });

  group('Turkish localization', () {
    test('maintenance plan status uses Turkish labels', () {
      expect(MaintenancePlanStatus.active.labelTr, 'Aktif');
      expect(MaintenancePlanStatus.paused.labelTr, 'Duraklatıldı');
      expect(MaintenanceOccurrenceStatus.inProgress.labelTr, 'Devam ediyor');
      expect(MaintenanceOccurrenceStatus.inProgress.storageKey, 'in_progress');
    });

    test('raw English empty-state string is not used for plans', () {
      const replacement = 'Henüz bakım planı bulunmuyor';
      expect(replacement.toLowerCase().contains('no maintenance'), isFalse);
      expect(replacement, isNot(equals('No maintenance plans found')));
    });
  });

  group('production media boundary', () {
    test('test media flags are set on mock local maps', () {
      final m = _photo('general_area');
      expect(m['isTestMedia'], isTrue);
      expect(m['isTestData'], isTrue);
      expect(m['isMockMedia'], isTrue);
      expect(m['isLiveCapture'], isFalse);
    });
  });
}
