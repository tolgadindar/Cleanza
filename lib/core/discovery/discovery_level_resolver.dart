import '../catalog/canonical_category_registry.dart';
import '../catalog/catalog_models.dart';
import '../catalog/discovery_level.dart';
import '../marketplace/request_type.dart';

/// Deterministic discovery-level input (no AI).
class DiscoveryLevelResolveInput {
  const DiscoveryLevelResolveInput({
    this.categoryId,
    this.subcategoryId,
    this.answerFlags = const {},
    this.scaleBand,
    this.riskFlags = const [],
    this.isCorporateLocation = false,
    this.requiresRegulation = false,
    this.mediaSufficient = true,
    this.explicitEscalationKey,
  });

  final String? categoryId;
  final String? subcategoryId;

  /// Free-form answer flags (e.g. breaking_required=true).
  final Map<String, bool> answerFlags;

  /// Optional scale band: small | medium | large.
  final String? scaleBand;

  final List<String> riskFlags;
  final bool isCorporateLocation;
  final bool requiresRegulation;
  final bool mediaSufficient;

  /// Explicit registry escalation condition key to force raise.
  final String? explicitEscalationKey;
}

class DiscoveryLevelResolveResult {
  const DiscoveryLevelResolveResult({
    required this.level,
    required this.reasonKeys,
    required this.nextActionId,
    required this.allowsEscalation,
    required this.requiresFieldDiscovery,
    this.schemaKeys = const [],
    this.credentialKeys = const [],
    this.requestType,
    this.discoveryType,
  });

  final DiscoveryLevel level;
  final List<String> reasonKeys;
  final String nextActionId;
  final bool allowsEscalation;
  final bool requiresFieldDiscovery;
  final List<String> schemaKeys;
  final List<String> credentialKeys;
  final RequestType? requestType;
  final DiscoveryType? discoveryType;

  Map<String, Object?> toJson() => {
    'level': level.key,
    'reasonKeys': reasonKeys,
    'nextActionId': nextActionId,
    'allowsEscalation': allowsEscalation,
    'requiresFieldDiscovery': requiresFieldDiscovery,
    'schemaKeys': schemaKeys,
    'credentialKeys': credentialKeys,
    'requestType': requestType?.key,
    'discoveryType': discoveryType?.key,
  };
}

/// Deterministic K0–K3 resolver contract (Phase 01 — not wired to writers).
class DiscoveryLevelResolver {
  DiscoveryLevelResolver._();

  static DiscoveryLevelResolveResult resolve(DiscoveryLevelResolveInput input) {
    final sub = CanonicalCategoryRegistry.subcategoryById(input.subcategoryId);
    final cat =
        CanonicalCategoryRegistry.categoryById(input.categoryId) ??
        (sub == null
            ? null
            : CanonicalCategoryRegistry.categoryById(sub.categoryId));

    final reasons = <String>[];
    var level =
        sub?.defaultDiscoveryLevel ??
        CanonicalCategoryRegistry.defaultDiscoveryLevel(
          categoryId: input.categoryId,
          subcategoryId: input.subcategoryId,
        ) ??
        DiscoveryLevel.k0;

    if (sub != null) {
      reasons.add('default_from_subcategory:${sub.id}');
    } else if (cat != null) {
      reasons.add('default_from_category:${cat.id}');
    } else {
      reasons.add('default_fallback_k0');
    }

    level = _applyEscalations(
      base: level,
      sub: sub,
      input: input,
      reasons: reasons,
    );

    if (input.requiresRegulation || (sub?.officialPeriodicControl ?? false)) {
      level = level.maxWith(DiscoveryLevel.k3);
      reasons.add('regulation_or_official_control');
    }

    if (!input.mediaSufficient && level == DiscoveryLevel.k0) {
      level = DiscoveryLevel.k1;
      reasons.add('media_insufficient_escalate_k1');
    }

    final schemaKeys = <String>[...?sub?.schemas.allNonEmpty];
    final credentials = List<String>.from(
      sub?.credentialRequirements ?? const [],
    );

    return DiscoveryLevelResolveResult(
      level: level,
      reasonKeys: reasons,
      nextActionId: _nextAction(level),
      allowsEscalation:
          (sub?.escalationConditionKeys.isNotEmpty ?? false) ||
          level.rank < DiscoveryLevel.k3.rank,
      requiresFieldDiscovery:
          level == DiscoveryLevel.k2 || level == DiscoveryLevel.k3,
      schemaKeys: schemaKeys,
      credentialKeys: credentials,
      requestType: _toRequestType(level),
      discoveryType: _toDiscoveryType(level),
    );
  }

  static DiscoveryLevel _applyEscalations({
    required DiscoveryLevel base,
    required CanonicalSubcategory? sub,
    required DiscoveryLevelResolveInput input,
    required List<String> reasons,
  }) {
    var level = base;
    final escalateKeys = sub?.escalationConditionKeys ?? const <String>[];

    void raise(DiscoveryLevel target, String reason) {
      if (target.rank > level.rank) {
        level = target;
        reasons.add(reason);
      }
    }

    if (input.explicitEscalationKey != null &&
        input.explicitEscalationKey!.isNotEmpty) {
      final key = input.explicitEscalationKey!;
      if (escalateKeys.contains(key) || escalateKeys.isEmpty) {
        final target = key.contains('regulated') || key.contains('official')
            ? DiscoveryLevel.k3
            : DiscoveryLevel.k2;
        raise(target, 'explicit_escalation:$key');
      }
    }

    for (final flag in input.riskFlags) {
      if (escalateKeys.contains(flag) ||
          flag == 'breaking_required' ||
          flag == 'hidden_line' ||
          flag == 'gas_safety' ||
          flag == 'heavy_infestation') {
        raise(DiscoveryLevel.k2, 'risk_flag:$flag');
      }
      if (flag == 'regulated_gas' || flag == 'official_control') {
        raise(DiscoveryLevel.k3, 'risk_flag:$flag');
      }
    }

    for (final entry in input.answerFlags.entries) {
      if (!entry.value) continue;
      if (escalateKeys.contains(entry.key) ||
          entry.key == 'breaking_required' ||
          entry.key == 'line_renewal') {
        raise(DiscoveryLevel.k2, 'answer_flag:${entry.key}');
      }
    }

    final scale = (input.scaleBand ?? '').trim().toLowerCase();
    if (scale == 'large') {
      if (level == DiscoveryLevel.k0) {
        raise(DiscoveryLevel.k1, 'scale_large');
      } else {
        raise(DiscoveryLevel.k2, 'scale_large');
      }
    }

    if (input.isCorporateLocation && level.rank < DiscoveryLevel.k1.rank) {
      raise(DiscoveryLevel.k1, 'corporate_location');
    }
    if (input.isCorporateLocation &&
        (sub?.supportsCorporate ?? false) &&
        escalateKeys.any(
          (k) => k.contains('corporate') || k.contains('site'),
        )) {
      raise(DiscoveryLevel.k2, 'corporate_site_escalation');
    }

    return level;
  }

  static String _nextAction(DiscoveryLevel level) {
    switch (level) {
      case DiscoveryLevel.k0:
        return 'offer_submit';
      case DiscoveryLevel.k1:
        return 'discovery_pay';
      case DiscoveryLevel.k2:
        return 'discovery_pay';
      case DiscoveryLevel.k3:
        return 'discovery_pay';
    }
  }

  static RequestType _toRequestType(DiscoveryLevel level) {
    switch (level) {
      case DiscoveryLevel.k0:
        return RequestType.directService;
      case DiscoveryLevel.k1:
        return RequestType.remotePreDiscovery;
      case DiscoveryLevel.k2:
        return RequestType.onsiteDiscovery;
      case DiscoveryLevel.k3:
        return RequestType.onsiteDiscovery;
    }
  }

  static DiscoveryType _toDiscoveryType(DiscoveryLevel level) {
    switch (level) {
      case DiscoveryLevel.k0:
        return DiscoveryType.none;
      case DiscoveryLevel.k1:
        return DiscoveryType.remote;
      case DiscoveryLevel.k2:
      case DiscoveryLevel.k3:
        return DiscoveryType.onsite;
    }
  }
}
