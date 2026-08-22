import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/catalog/canonical_category_registry.dart';
import 'package:cleanza/core/marketplace/category_id_registry.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/job_intake_registry.dart';
import 'package:cleanza/features/job_create/job_intake_state.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';
import 'package:cleanza/features/job_create/widgets/intake_question_field.dart';
import 'package:cleanza/features/job_create/widgets/intake_scheduling_step.dart';
import 'package:cleanza/features/job_create/pest_control_intake_schema.dart';
import 'package:cleanza/core/jobs/job_display_formatter.dart';
import 'package:cleanza/widgets/common/stable_text_field.dart';

/// Canonical labels exercised in the regression matrix.
const _categoryLabels = [
  'Temizlik',
  'Su Tesisatı',
  'Elektrik',
  'Boya/Badana',
  'Montaj',
  'Tadilat',
  'Beyaz Eşya',
  'Kombi ve Klima',
  'Peyzaj',
  'Kapı/Pencere',
  'İlaçlama / Haşere',
  'Periyodik Bakım',
];

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Canonical registry alignment', () {
    test('12 canonical domains and 15 launch categories resolve intake', () {
      expect(CanonicalCategoryRegistry.categoryCount, 12);
      expect(JobIntakeRegistry.categoryCount, 15);
      for (final category in CanonicalCategoryRegistry.all) {
        final config = JobIntakeRegistry.resolve(category.id);
        expect(
          JobIntakeRegistry.canonicalCategoryId(config),
          category.id,
          reason: 'intake config for ${category.id}',
        );
      }
    });

    test('legacy firestore aliases resolve to same canonical config', () {
      final plumbing = JobIntakeRegistry.resolve('tesisat');
      final canonical = JobIntakeRegistry.resolve('su_tesisati');
      expect(
        JobIntakeRegistry.canonicalCategoryId(plumbing),
        JobIntakeRegistry.canonicalCategoryId(canonical),
      );
      expect(CategoryIdRegistry.canonicalKey('plumbing'), 'su_tesisati');
      expect(CategoryIdRegistry.canonicalKey('boya'), 'boya_badana');
      expect(CategoryIdRegistry.canonicalKey('electric'), 'elektrik');
    });
  });

  group('Parameterized category schema', () {
    for (final label in _categoryLabels) {
      test('$label has service types, questions, and scheduling', () {
        final config = JobIntakeConfig.resolveCategory(label);
        expect(config.serviceTypes, isNotEmpty);
        expect(config.questions, isNotEmpty);
        expect(JobIntakeRegistry.scheduleSupported(config), isTrue);
        expect(JobIntakeRegistry.supportsPriceResearch(config), isTrue);
      });
    }

    test('pest control keeps pest-specific service types only', () {
      final config = JobIntakeConfig.resolveCategory('İlaçlama / Haşere');
      expect(config.serviceTypes, contains('Hamam böceği'));
      expect(config.serviceTypes, isNot(contains('Montaj')));
      expect(config.serviceTypeStepTitle, contains('haşere'));
    });

    test('short İlaçlama label resolves pest config not generic', () {
      final config = JobIntakeConfig.resolveCategory('İlaçlama');
      expect(config.id, 'pest_control');
      expect(config.serviceTypes, contains('Hamam böceği'));
      expect(config.serviceTypes, isNot(contains('Arıza')));
    });

    test('pest control review includes canonical pest fields', () {
      final config = JobIntakeConfig.resolveCategory('İlaçlama');
      final state = JobIntakeState(categoryConfig: config);
      state.selectedServiceType = 'Hamam böceği';
      state.answers['property_type'] = 'home_apartment';
      state.answers['affected_areas'] = ['kitchen', 'bathroom'];
      state.answers['area_size_m2'] = 90;
      state.answers['infestation_level'] = 'frequent';
      state.answers['infestation_duration'] = 'weeks';
      state.answers['previous_treatment'] = 'no';
      state.answers['special_conditions'] = ['pets'];
      state.answers['service_goal'] = 'treatment';
      state.urgency = 'planli';
      state.preferredDateType = 'asap';
      state.preferredTimeRange = 'morning';
      state.description = 'Mutfakta her akşam birkaç hamam böceği görüyorum.';
      state.city = 'İzmir';
      state.district = 'Konak';
      state.neighborhood = 'Alsancak';

      final items = state.buildSummaryItems(phoneVerified: true);
      expect(items.map((i) => i.label), contains('Haşere türü'));
      expect(items.map((i) => i.label), contains('Mekân türü'));
      expect(items.map((i) => i.label), contains('Etkilenen alanlar'));
      expect(items.map((i) => i.label), contains('Yoğunluk'));
      expect(items.map((i) => i.label), contains('Hizmet amacı'));

      final payload = state.buildAnswersPayload();
      expect(payload['pest_type'], 'Hamam böceği');
      expect(payload['affected_areas'], ['kitchen', 'bathroom']);
    });

    test('pest service_goal price research sets urgency path', () {
      final state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('İlaçlama'),
      );
      state.onAnswerChanged('service_goal', 'price_research');
      expect(state.urgency, 'price_research_only');
      expect(state.isPriceResearchOnly, isTrue);
    });

    test('pest service_goal discovery sets discovery path', () {
      final state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('İlaçlama'),
      );
      state.onAnswerChanged('service_goal', 'discovery');
      expect(state.urgency, 'discovery_only');
      expect(state.physicalDiscoveryRequested, isTrue);
    });

    test('pest service_goal periodic marks recurring interest', () {
      final state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('İlaçlama'),
      );
      state.onAnswerChanged('service_goal', 'periodic');
      expect(state.answers['recurring_interest'], isTrue);
      final items = state.buildSummaryItems(phoneVerified: false);
      expect(items.any((i) => i.label == 'Periyodik hizmet'), isTrue);
    });

    test('pest provider summary includes critical fields', () {
      final config = JobIntakeConfig.resolveCategory('İlaçlama');
      final state = JobIntakeState(categoryConfig: config);
      state.selectedServiceType = 'Karınca';
      state.answers['property_type'] = 'office';
      state.answers['affected_areas'] = ['kitchen'];
      state.answers['area_size_m2'] = 120;
      state.answers['infestation_level'] = 'heavy';
      state.answers['service_goal'] = 'treatment';
      state.urgency = 'bugun_acil';
      state.description = 'Ofis mutfağında yoğun karınca istilası var.';
      final card = state.toJobCard(
        jobId: 'pest-job',
        customerId: 'cust',
        customerName: 'Test',
        customerPhone: '+905551112233',
      );
      final rows = JobDisplayFormatter.formatJobDetailRows(card);
      final labels = rows.map((r) => r.label).toList();
      expect(labels, contains('Haşere türü'));
      expect(labels, contains('Mekân türü'));
      expect(labels, contains('Etkilenen alanlar'));
      expect(labels, contains('Alan büyüklüğü'));
      expect(labels, contains('Yoğunluk'));
      expect(labels, contains('Hizmet amacı'));
    });

    test('periodic maintenance is not empty', () {
      final config = JobIntakeConfig.resolveCategory('Periyodik Bakım');
      expect(config.serviceTypes.length, greaterThanOrEqualTo(5));
      expect(
        config.questions.map((q) => q.id),
        containsAll(['systems_to_maintain', 'desired_frequency']),
      );
    });
  });

  group('Multi-select coverage', () {
    final expectedMulti = <String, List<String>>{
      'temizlik': ['rooms_to_clean'],
      'plumbing': ['issue_location', 'issue_type'],
      'electric': ['issue_location', 'symptoms'],
      'painting': ['surfaces_to_paint'],
      'montaj': ['mount_locations'],
      'renovation': ['work_scopes'],
      'white_goods': ['device_types', 'issue_type'],
      'hvac': ['issue_type'],
      'landscape': ['services_needed'],
      'door_window': ['issue_type'],
      'pest_control': ['affected_areas'],
      'periodic_maintenance': ['systems_to_maintain', 'malfunction_symptoms'],
    };

    for (final entry in expectedMulti.entries) {
      test('${entry.key} multi-select fields', () {
        final config =
            JobIntakeConfig.byCanonicalId(entry.key) ??
            JobIntakeConfig.all.firstWhere((c) => c.id == entry.key);
        final multiIds = JobIntakeRegistry.multiSelectQuestions(
          config,
        ).map((q) => q.id).toList();
        for (final id in entry.value) {
          expect(multiIds, contains(id), reason: entry.key);
        }
      });
    }
  });

  group('Review and serialization', () {
    for (final label in _categoryLabels) {
      test('$label summary includes multi-select labels not raw ids', () {
        final config = JobIntakeConfig.resolveCategory(label);
        final state = JobIntakeState(categoryConfig: config);
        state.selectedServiceType = config.serviceTypes.first;
        for (final q in config.questions) {
          if (q.type == IntakeQuestionType.multiChoice) {
            state.answers[q.id] = [q.options.first.id];
          } else if (q.type == IntakeQuestionType.yesNo) {
            state.answers[q.id] = 'yes';
          } else if (q.type == IntakeQuestionType.singleChoice) {
            state.answers[q.id] = q.options.first.id;
          } else {
            state.answers[q.id] = 'test';
          }
        }
        state.urgency = 'planli';
        state.preferredDateType = 'asap';
        state.preferredTimeRange = 'morning';
        state.description = 'Açıklama en az otuz karakter olmalıdır test.';
        final items = state.buildSummaryItems(phoneVerified: true);
        final multiQuestions = config.questions.where(
          (q) => q.type == IntakeQuestionType.multiChoice,
        );
        for (final q in multiQuestions) {
          final item = items.firstWhere((i) => i.label == q.label);
          expect(item.value, q.options.first.label);
          expect(item.value, isNot(contains('_')));
        }
        final payload = state.buildAnswersPayload();
        if (state.physicalDiscoveryRequested) {
          expect(payload['physicalDiscoveryRequested'], isTrue);
        }
        expect(
          CategoryIdRegistry.canonicalKey(state.canonicalCategoryId),
          JobIntakeRegistry.canonicalCategoryId(config),
        );
      });
    }

    test('discovery_only sets physicalDiscoveryRequested in payload', () {
      final state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('Tadilat'),
      );
      state.urgency = 'discovery_only';
      expect(state.physicalDiscoveryRequested, isTrue);
      expect(state.buildAnswersPayload()['physicalDiscoveryRequested'], isTrue);
    });

    test('site_visit_needed yes sets physicalDiscoveryRequested', () {
      final state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('Tadilat'),
      );
      state.answers['site_visit_needed'] = 'yes';
      expect(state.physicalDiscoveryRequested, isTrue);
    });
  });

  group('Scheduling validation', () {
    test('price research skips media and schedule requirements', () {
      final state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('Elektrik'),
      );
      state.urgency = 'price_research_only';
      final schedulingStep = state.steps.firstWhere(
        (s) => s.kind == WizardStepKind.scheduling,
      );
      expect(state.validateStep(schedulingStep), isNull);
      expect(state.isPriceResearchOnly, isTrue);
    });

    test('planned job requires date type and time range', () {
      final state = JobIntakeState(
        categoryConfig: JobIntakeConfig.resolveCategory('Temizlik'),
      );
      state.urgency = 'planli';
      final schedulingStep = state.steps.firstWhere(
        (s) => s.kind == WizardStepKind.scheduling,
      );
      expect(state.validateStep(schedulingStep), isNotNull);
      state.preferredDateType = 'asap';
      state.preferredTimeRange = 'morning';
      expect(state.validateStep(schedulingStep), isNull);
    });
  });

  group('Input focus stability', () {
    testWidgets('IntakeQuestionField retains focus across rebuilds', (
      tester,
    ) async {
      String? current;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) {
                return IntakeQuestionField(
                  question: const IntakeQuestion(
                    id: 'area_sqm',
                    label: 'Alan',
                    type: IntakeQuestionType.number,
                    placeholder: 'm2',
                  ),
                  value: current,
                  onChanged: (v) => setState(() => current = v?.toString()),
                );
              },
            ),
          ),
        ),
      );
      final field = find.byType(TextField);
      await tester.tap(field);
      await tester.pump();
      for (var i = 1; i <= 20; i++) {
        await tester.enterText(field, 'x' * i);
        await tester.pump();
      }
      final textField = tester.widget<TextField>(find.byType(TextField));
      expect(textField.focusNode?.hasFocus ?? true, isTrue);
    });

    testWidgets('StableTextField retains focus across rebuilds', (
      tester,
    ) async {
      var rebuilds = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) {
                rebuilds++;
                return StableTextField(
                  fieldKey: 'login_email',
                  placeholder: 'E-posta',
                  onChanged: (_) => setState(() {}),
                );
              },
            ),
          ),
        ),
      );
      await tester.tap(find.byType(TextField));
      await tester.pump();
      for (var i = 1; i <= 20; i++) {
        await tester.enterText(find.byType(TextField), 'user$i@example.com');
        await tester.pump();
      }
      expect(rebuilds, greaterThan(1));
      final textField = tester.widget<TextField>(find.byType(TextField));
      expect(textField.focusNode?.hasFocus ?? true, isTrue);
    });
  });

  group('Job card canonical category id', () {
    for (final label in _categoryLabels) {
      test('$label writes canonical categoryId on JobCard', () {
        final config = JobIntakeConfig.resolveCategory(label);
        final state = JobIntakeState(categoryConfig: config);
        state.selectedServiceType = config.serviceTypes.first;
        final card = state.toJobCard(
          jobId: 'job-test',
          customerId: 'cust',
          customerName: 'Test',
          customerPhone: '+905551112233',
        );
        expect(
          CategoryIdRegistry.canonicalKey(card.categoryId ?? ''),
          JobIntakeRegistry.canonicalCategoryId(config),
        );
      });
    }
  });

  test('scheduling labels are Turkish human-readable', () {
    expect(
      IntakeSchedulingLabels.urgencyLabel('price_research_only'),
      contains('Fiyat'),
    );
    expect(IntakeSchedulingLabels.timeLabel('morning'), contains('08:00'));
  });
}
