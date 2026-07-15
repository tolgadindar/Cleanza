/// Cleanza justice principles — internal policy foundation (not public ideology).
class ConductJusticePrinciples {
  ConductJusticePrinciples._();

  static const policyVersion = '1.0.0-test';
  static const effectiveDateIso = '2026-07-15';

  static const all = <String>[
    'truth_and_evidence',
    'personal_responsibility',
    'proportionality',
    'repair_of_harm',
    'prevention_of_recurrence',
    'equal_treatment',
    'no_sanction_without_evidence',
    'right_to_explanation',
    'right_to_correction',
    'right_to_appeal',
    'complete_auditability',
  ];

  static const labelsTr = <String, String>{
    'truth_and_evidence': 'Doğruluk ve kanıt',
    'personal_responsibility': 'Kişisel sorumluluk',
    'proportionality': 'Ölçülülük',
    'repair_of_harm': 'Zararın giderilmesi',
    'prevention_of_recurrence': 'Tekrarın önlenmesi',
    'equal_treatment': 'Eşit muamele',
    'no_sanction_without_evidence': 'Kanıtsız yaptırım uygulanmaz',
    'right_to_explanation': 'Açıklama hakkı',
    'right_to_correction': 'Düzeltme hakkı (uygun hallerde)',
    'right_to_appeal': 'İtiraz hakkı',
    'complete_auditability': 'Tam denetlenebilirlik',
  };

  static const publicSummaryTr =
      'Cleanza, ihlalleri kanıta dayalı, ölçülü ve eşit şekilde değerlendirir. '
      'Kullanıcılar açıklama, uygun hallerde düzeltme ve itiraz hakkına sahiptir. '
      'Kalıcı ve geri dönüşü zor yaptırımlar için insan incelemesi zorunludur.';
}
