import 'package:flutter/material.dart';

/// Turkish labels for `crm_cases` status/priority and timeline actions, shared
/// by the case list and the case detail screen. Unknown values fall back to the
/// raw string so a new backend status never renders blank.
const _statusLabels = {
  'new': 'Yeni',
  'assigned': 'Atandı',
  'in_progress': 'İşlemde',
  'reopened': 'Yeniden açıldı',
  'waiting_for_customer': 'Müşteri / aday bekleniyor',
  'waiting_for_provider': 'Usta bekleniyor',
  'waiting_for_internal_team': 'Ekip bekleniyor',
  'resolved': 'Çözüldü',
  'closed': 'Kapandı',
};

const _priorityLabels = {
  'low': 'Düşük',
  'normal': 'Normal',
  'high': 'Yüksek',
  'urgent': 'Acil',
  'critical': 'Kritik',
};

const _actionLabels = {
  'case_created': 'Kayıt oluşturuldu',
  'crm_case_created': 'Kayıt oluşturuldu',
  'agent_assigned': 'Çalışana atandı',
  'crm_case_assigned': 'Çalışana atandı',
  'status_changed': 'Durum değişti',
  'priority_changed': 'Öncelik değişti',
  'resolution': 'Çözüldü olarak işaretlendi',
  'reopened': 'Yeniden açıldı',
  'note_added': 'Not eklendi',
  // 2026-10-12 red-team denetimi: backend bu action'ları üretiyordu ama
  // etiket haritasında yoktu — ekranda ham İngilizce string olarak düşüyordu.
  'customer_contacted': 'Arandı (yapay zeka)',
  'manual_contact_logged': 'İletişime geçildi',
  'task_created': 'Görev oluşturuldu',
  'task_completed': 'Görev tamamlandı',
  'crm_work_reassigned_from_suspended_agent': 'Askıya alınan çalışandan devredildi',
};

const _manualContactKindLabels = {
  'call': 'Arandı',
  'sms': 'SMS atıldı',
  'message': 'Mesaj gönderildi',
};

String crmCaseManualContactKindLabel(String? kind) =>
    _manualContactKindLabels[kind] ?? (kind == null || kind.isEmpty ? '—' : kind);

String crmCaseStatusLabel(String? status) =>
    _statusLabels[status] ?? (status == null || status.isEmpty ? '—' : status);

String crmCasePriorityLabel(String? priority) =>
    _priorityLabels[priority] ??
    (priority == null || priority.isEmpty ? '—' : priority);

String crmCaseActionLabel(String? action) =>
    _actionLabels[action] ?? (action == null || action.isEmpty ? '—' : action);

/// Resolved and closed cases need no further work.
bool crmCaseIsClosed(String? status) =>
    status == 'resolved' || status == 'closed';

Color crmCaseStatusColor(String? status) {
  if (crmCaseIsClosed(status)) return Colors.green.shade400;
  if (status != null && status.startsWith('waiting_for')) {
    return Colors.blueGrey.shade200;
  }
  return const Color(0xFFF59E0B);
}

Color crmCasePriorityColor(String? priority) =>
    priority == 'critical' || priority == 'urgent'
    ? Colors.redAccent
    : const Color(0xFFF59E0B);
