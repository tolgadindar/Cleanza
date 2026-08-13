import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/features/job_create/job_intake_config.dart';
import 'package:cleanza/features/job_create/pest_control_intake_schema.dart';
import 'package:cleanza/features/job_create/models/job_intake_models.dart';

/// Regresyon koruması: "varsa" gibi opsiyonel ima eden etiketli sorular,
/// IntakeQuestion.required varsayılanı `true` olduğu için, açıkça
/// `required: false` verilmezse sessizce zorunlu hale gelebilir. Bu test,
/// gelecekte eklenen bir soru bu deseni bozarsa CI'da yakalar.
void main() {
  test(
    '"varsa" içeren tüm soru etiketleri required:false olmalı '
    '(12 kategori + haşere şeması)',
    () {
      final failures = <String>[];

      void check(String categoryLabel, List<IntakeQuestion> questions) {
        for (final q in questions) {
          if (q.label.toLowerCase().contains('varsa') && q.required) {
            failures.add('$categoryLabel → ${q.id} ("${q.label}")');
          }
        }
      }

      for (final config in JobIntakeConfig.all) {
        check(config.label, config.questions);
      }
      check('İlaçlama/Haşere', PestControlIntakeSchema.questions);

      expect(
        failures,
        isEmpty,
        reason:
            '"varsa" etiketli ama required:true kalan sorular bulundu:\n'
            '${failures.join('\n')}',
      );
    },
  );
}
