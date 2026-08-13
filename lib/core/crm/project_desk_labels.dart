/// Turkish labels for Project Desk operational UI.
class ProjectDeskRiskLabels {
  ProjectDeskRiskLabels._();

  static const labels = <String, String>{
    'estimated_budget_major': 'Yüksek bütçeli proje',
    'commercial_property': 'Ticari mülk',
    'duration_threshold_exceeded': 'Uzun süreli proje',
    'demolition_risk': 'Yıkım riski',
    'structural_work': 'Taşıyıcı sistem çalışması',
    'electrical_risk': 'Elektrik riski',
    'staged_delivery_required': 'Aşamalı teslimat gerekli',
    'mandatory_site_inspection': 'Zorunlu keşif',
    'unclear_customer_scope': 'Belirsiz kapsam',
    'ai_recommends_project_review': 'Yapay zeka inceleme önerisi',
    'multi_trade_coordination': 'Çoklu usta koordinasyonu',
    'permit_uncertainty': 'İzin belirsizliği',
    'high_material_variance': 'Malzeme maliyeti belirsizliği',
  };

  static String labelFor(String code) => labels[code] ?? humanizeCode(code);

  static List<String> labelsFor(Iterable<dynamic>? codes) {
    if (codes == null) return const [];
    return codes.map((e) => labelFor('$e')).toList(growable: false);
  }
}

class ProjectDeskClassificationLabels {
  ProjectDeskClassificationLabels._();

  static const labels = <String, String>{
    'standard_service': 'Standart hizmet',
    'specialist_service': 'Uzman hizmet',
    'project_review_required': 'Proje incelemesi gerekli',
    'major_project': 'Büyük proje',
  };

  static String labelFor(String? code) {
    if (code == null || code.isEmpty) return 'Sınıflandırılmamış';
    return labels[code] ?? humanizeCode(code);
  }
}

String humanizeCode(String code) {
  return code
      .replaceAll('_', ' ')
      .split(' ')
      .where((p) => p.isNotEmpty)
      .map((p) => '${p[0].toUpperCase()}${p.substring(1)}')
      .join(' ');
}
