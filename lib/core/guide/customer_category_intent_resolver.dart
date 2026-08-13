import '../marketplace/category_marketplace_rules.dart';
import '../../features/job_create/job_intake_config.dart';
import '../../features/job_create/job_intake_registry.dart';

/// Deterministic Turkish intent → canonical category routing for Cleanza Rehber.
class CustomerCategoryIntentMatch {
  const CustomerCategoryIntentMatch({
    required this.canonicalCategoryId,
    required this.intakeLabel,
    required this.confidence,
    this.alternateLabels = const [],
  });

  final String canonicalCategoryId;
  final String intakeLabel;
  final double confidence;
  final List<String> alternateLabels;
}

class CustomerCategoryIntentResult {
  const CustomerCategoryIntentResult({
    required this.primary,
    required this.alternates,
    required this.requiresManualPick,
  });

  final CustomerCategoryIntentMatch? primary;
  final List<CustomerCategoryIntentMatch> alternates;
  final bool requiresManualPick;

  bool get hasMatch => primary != null && !requiresManualPick;
}

class CustomerCategoryIntentResolver {
  CustomerCategoryIntentResolver._();

  static const lowConfidenceThreshold = 0.55;

  static List<String> get allIntakeLabels =>
      List<String>.unmodifiable(JobIntakeConfig.mainCategoryLabels);

  static String intakeLabelForCanonical(String canonicalId) {
    final config = JobIntakeRegistry.resolve(canonicalId);
    return config.label;
  }

  static CustomerCategoryIntentResult classify(String description) {
    final text = CategoryMarketplaceRules.normalizeTr(description);
    if (text.isEmpty) {
      return const CustomerCategoryIntentResult(
        primary: null,
        alternates: [],
        requiresManualPick: true,
      );
    }

    final scored = <_RuleHit>[];
    for (final rule in _rules) {
      if (rule.pattern.hasMatch(text)) {
        scored.add(_RuleHit(rule: rule, confidence: rule.confidence));
      }
    }
    scored.sort((a, b) => b.confidence.compareTo(a.confidence));

    if (scored.isEmpty) {
      return const CustomerCategoryIntentResult(
        primary: null,
        alternates: [],
        requiresManualPick: true,
      );
    }

    final top = scored.first;
    if (top.confidence < lowConfidenceThreshold) {
      final alternates = scored
          .take(3)
          .map((hit) => _toMatch(hit.rule, hit.confidence * 0.9))
          .toList(growable: false);
      return CustomerCategoryIntentResult(
        primary: null,
        alternates: alternates,
        requiresManualPick: true,
      );
    }

    final primary = _toMatch(top.rule, top.confidence);
    final alternates = scored
        .skip(1)
        .where((hit) => hit.rule.canonicalId != top.rule.canonicalId)
        .take(2)
        .map((hit) => _toMatch(hit.rule, hit.confidence))
        .toList(growable: false);

    return CustomerCategoryIntentResult(
      primary: primary,
      alternates: alternates,
      requiresManualPick: false,
    );
  }

  static CustomerCategoryIntentMatch _toMatch(
    _IntentRule rule,
    double confidence,
  ) {
    final label = intakeLabelForCanonical(rule.canonicalId);
    return CustomerCategoryIntentMatch(
      canonicalCategoryId: rule.canonicalId,
      intakeLabel: label,
      confidence: confidence,
    );
  }
}

class _RuleHit {
  const _RuleHit({required this.rule, required this.confidence});

  final _IntentRule rule;
  final double confidence;
}

class _IntentRule {
  const _IntentRule({
    required this.canonicalId,
    required this.pattern,
    required this.confidence,
  });

  final String canonicalId;
  final RegExp pattern;
  final double confidence;
}

final List<_IntentRule> _rules = [
  _IntentRule(
    canonicalId: 'pest_control',
    pattern: RegExp(
      r'hamam\s*bocegi|hamamboc|karinca|fare|kemirgen|tahtakurusu|pire|kene|'
      r'sivrisinek|sinek|guve|\besek\s*arisi\b|\bari\b|hasere|ilaclama|bocek|'
      r'dezenfeksiyon',
    ),
    confidence: 0.9,
  ),
  _IntentRule(
    canonicalId: 'plumbing',
    pattern: RegExp(
      r'musluk|tesisat|su\s*kac|kaciriyor|tikanik|gider|klozet|rezervuar|'
      r'petek|boru|sizinti|su\s*borusu',
    ),
    confidence: 0.88,
  ),
  _IntentRule(
    canonicalId: 'electrical',
    pattern: RegExp(
      r'elektrik|priz|sigorta|aydinlatma|ampul|kablo|otomatik\s*sigorta|'
      r'kisa\s*devre',
    ),
    confidence: 0.86,
  ),
  _IntentRule(
    canonicalId: 'painting',
    pattern: RegExp(
      r'boya|badana|duvar\s*boya|tavan\s*boya|astar|silikon|firca',
    ),
    confidence: 0.85,
  ),
  _IntentRule(
    canonicalId: 'hvac',
    pattern: RegExp(
      r'klima|kombi|petek\s*temiz|kalorifer|havalandirma|gaz\s*kac|'
      r'sogutma|isitma',
    ),
    confidence: 0.84,
  ),
  _IntentRule(
    canonicalId: 'white_goods',
    pattern: RegExp(
      r'beyaz\s*esya|bulasik\s*mak|camasir\s*mak|buzdolabi|firin|kurutma|'
      r'ankastre',
    ),
    confidence: 0.83,
  ),
  _IntentRule(
    canonicalId: 'installation',
    pattern: RegExp(
      r'montaj|asma|duvar\s*montaj|tv\s*montaj|dolap\s*montaj|raf\s*montaj',
    ),
    confidence: 0.8,
  ),
  _IntentRule(
    canonicalId: 'renovation',
    pattern: RegExp(
      r'tadilat|yenileme|mutfak\s*revizyon|banyo\s*revizyon|alci|siva|'
      r'fayans|seramik|demir\s*deg',
    ),
    confidence: 0.82,
  ),
  _IntentRule(
    canonicalId: 'landscaping',
    pattern: RegExp(r'peyzaj|bahce|cim|agac|budama|sulama|cit|havuz\s*temiz'),
    confidence: 0.8,
  ),
  _IntentRule(
    canonicalId: 'door_window',
    pattern: RegExp(r'kapi|pencere|cam\s*deg|kilit|sineklik|panjur|jaluzi'),
    confidence: 0.79,
  ),
  _IntentRule(
    canonicalId: 'periodic_maintenance',
    pattern: RegExp(
      r'periyodik|bakim\s*plan|sozlesmeli\s*bakim|duzenli\s*bakim|'
      r'yillik\s*bakim',
    ),
    confidence: 0.78,
  ),
  _IntentRule(
    canonicalId: 'cleaning',
    pattern: RegExp(
      r'temizli|temizlik|temizle|hali\s*yika|koltuk\s*yika|cam\s*temiz|detayli\s*temiz',
    ),
    confidence: 0.77,
  ),
];
