import 'discovery_answer_utils.dart';
import 'discovery_form_schemas.dart';
import 'discovery_inspection_steps.dart';

/// Tek bir medya gereksinimi — ID bazlı kaynak.
class DiscoveryMediaRequirement {
  const DiscoveryMediaRequirement({
    required this.id,
    required this.label,
    required this.requiredCount,
    required this.isRequired,
    required this.isVisible,
  });

  final String id;
  final String label;
  final int requiredCount;
  final bool isRequired;
  final bool isVisible;
}

/// Medya adımı için tek doğrulama kaynağı.
class DiscoveryMediaStepLogic {
  DiscoveryMediaStepLogic._();

  /// Legacy / alias group IDs → canonical schema id.
  static String normalizeGroupId(String? raw) {
    final id = (raw ?? '').trim().toLowerCase();
    if (id.isEmpty) return '';
    switch (id) {
      case 'risk_area':
      case 'risky_area':
      case 'riskli_alan':
      case 'riskli alan':
      case 'risk':
      case 'risk_areas':
        return 'risk_area';
      case 'general_area':
      case 'genel_alan':
      case 'genel alan':
        return 'general_area';
      case 'problem_area':
      case 'problem_areas':
      case 'sorunlu_bolge':
        return 'problem_area';
      case 'measurement_proof':
      case 'olcu_kaniti':
        return 'measurement_proof';
      case 'material_condition':
      case 'malzeme':
        return 'material_condition';
      default:
        return id;
    }
  }

  static bool _anyRiskMarked(Map<String, dynamic> answers) {
    bool risk(String id) => DiscoveryAnswerUtils.parseBool(answers[id]) == true;
    return risk('demolition_needed') ||
        risk('debris_expected') ||
        risk('plumbing_risk') ||
        risk('electrical_risk') ||
        risk('moisture_mold') ||
        risk('height_work_risk');
  }

  /// Görünür medya grupları (zorunlu + opsiyonel).
  static List<DiscoveryMediaRequirement> visibleRequirements(
    Map<String, dynamic> answers,
  ) {
    final out = <DiscoveryMediaRequirement>[];
    for (final entry in DiscoveryFormSchemas.mediaGroups.entries) {
      final id = entry.key;
      final meta = entry.value;
      final requiredWhen = meta['requiredWhen']?.toString();
      final alwaysRequired = meta['required'] == true;

      // Koşullu grup: risk yoksa gizle (opsiyonel olarak gösterme).
      if (requiredWhen == 'any_risk' && !_anyRiskMarked(answers)) {
        continue;
      }

      final isRequired =
          alwaysRequired ||
          (requiredWhen == 'any_risk' && _anyRiskMarked(answers));

      out.add(
        DiscoveryMediaRequirement(
          id: id,
          label: meta['label']?.toString() ?? id,
          requiredCount: (meta['minPhotos'] as num?)?.toInt() ?? 1,
          isRequired: isRequired,
          isVisible: true,
        ),
      );
    }
    return out;
  }

  static List<DiscoveryMediaRequirement> requiredVisible(
    Map<String, dynamic> answers,
  ) {
    return visibleRequirements(answers).where((r) => r.isRequired).toList();
  }

  static bool _isCountablePhoto(Map<String, dynamic> m) {
    final type = m['captureType']?.toString() ?? 'photo';
    return type != 'video';
  }

  static String _itemGroupId(Map<String, dynamic> m) {
    return normalizeGroupId(
      m['mediaGroupId']?.toString() ??
          m['groupId']?.toString() ??
          m['group']?.toString(),
    );
  }

  /// Grup içindeki geçerli medya sayısı (video hariç; mock dahil).
  /// Alias anahtarları ve item.mediaGroupId ile eşleşenleri birleştirir.
  static int mediaCountForGroup(
    String groupId,
    Map<String, List<Map<String, dynamic>>> mediaByGroup,
  ) {
    final canonical = normalizeGroupId(groupId);
    final seen = <String>{};
    var count = 0;

    void consider(Map<String, dynamic> m) {
      if (!_isCountablePhoto(m)) return;
      final mid =
          m['mediaId']?.toString() ??
          m['id']?.toString() ??
          '${m['downloadUrl']}_${m['createdAt']}';
      if (seen.contains(mid)) return;
      seen.add(mid);
      count++;
    }

    for (final entry in mediaByGroup.entries) {
      final keyCanon = normalizeGroupId(entry.key);
      for (final m in entry.value) {
        final itemCanon = _itemGroupId(m);
        if (keyCanon == canonical || itemCanon == canonical) {
          consider(m);
        }
      }
    }
    return count;
  }

  /// Medya eklerken canonical anahtara yazar; alias listelerini birleştirir.
  static void upsertMediaItem(
    Map<String, List<Map<String, dynamic>>> mediaByGroup,
    String groupId,
    Map<String, dynamic> item,
  ) {
    final canonical = normalizeGroupId(groupId);
    final normalized = Map<String, dynamic>.from(item)
      ..['mediaGroupId'] = canonical
      ..['groupId'] = canonical;
    final list = List<Map<String, dynamic>>.from(
      mediaByGroup[canonical] ?? const [],
    )..add(normalized);
    mediaByGroup[canonical] = list;

    // Legacy alias keys temizle / birleştir
    for (final alias in ['risky_area', 'riskli_alan', 'risk', 'risk_areas']) {
      if (canonical == 'risk_area' && mediaByGroup.containsKey(alias)) {
        final legacy = mediaByGroup.remove(alias) ?? const [];
        for (final m in legacy) {
          final mid = m['mediaId']?.toString();
          final exists = list.any((x) => x['mediaId']?.toString() == mid);
          if (!exists) list.add(Map<String, dynamic>.from(m));
        }
        mediaByGroup[canonical] = list;
      }
    }
  }

  static bool isGroupComplete(
    DiscoveryMediaRequirement req,
    Map<String, List<Map<String, dynamic>>> mediaByGroup,
  ) {
    return mediaCountForGroup(req.id, mediaByGroup) >= req.requiredCount;
  }

  static int requiredCount(Map<String, dynamic> answers) =>
      requiredVisible(answers).length;

  static int completedCount(
    Map<String, dynamic> answers,
    Map<String, List<Map<String, dynamic>>> mediaByGroup,
  ) {
    return requiredVisible(
      answers,
    ).where((r) => isGroupComplete(r, mediaByGroup)).length;
  }

  static bool isStepValid(
    Map<String, dynamic> answers,
    Map<String, List<Map<String, dynamic>>> mediaByGroup,
  ) {
    return requiredVisible(
      answers,
    ).every((r) => isGroupComplete(r, mediaByGroup));
  }

  static List<String> missingMessages(
    Map<String, dynamic> answers,
    Map<String, List<Map<String, dynamic>>> mediaByGroup,
  ) {
    final missing = <String>[];
    for (final req in requiredVisible(answers)) {
      if (isGroupComplete(req, mediaByGroup)) continue;
      final have = mediaCountForGroup(req.id, mediaByGroup);
      missing.add(
        '${req.label}: en az ${req.requiredCount} fotoğraf gerekli ($have/${req.requiredCount})',
      );
    }
    return missing;
  }

  static Map<String, dynamic> localMediaItemMap({
    required String groupId,
    required String mediaId,
    required String captureType,
    required bool isMockMedia,
    required bool isLiveCapture,
    String? stepId,
    String? discoveryId,
    String? uploadedByUid,
    String? uploadedByActorKey,
    String? testRunId,
  }) {
    final canonical = normalizeGroupId(groupId);
    return {
      'mediaId': mediaId,
      'mediaGroupId': canonical,
      'groupId': canonical,
      'mediaType': captureType,
      'captureType': captureType,
      'isMockMedia': isMockMedia,
      'isTestMedia': isMockMedia,
      'isLiveCapture': isLiveCapture,
      'isTestData': isMockMedia,
      'stage': 'discovery_$canonical',
      'stepId': stepId ?? DiscoveryInspectionStep.photoVideo.name,
      if (discoveryId != null) 'discoveryId': discoveryId,
      if (uploadedByUid != null) 'uploadedByUid': uploadedByUid,
      if (uploadedByActorKey != null) 'uploadedByActorKey': uploadedByActorKey,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
      'createdAt': DateTime.now().toIso8601String(),
      'capturedAt': DateTime.now().toIso8601String(),
      'downloadUrl': isMockMedia ? 'test://discovery-media/$mediaId' : '',
      'storagePath': isMockMedia ? 'test/discovery/$canonical/$mediaId' : null,
    };
  }

  static bool get showDebug => false;
}
