/// Platform assistant personas — each opens role-aware guidance (no auto-actions).
enum CleanzaAssistantRole { customer, provider, crm, admin }

extension CleanzaAssistantRoleLabels on CleanzaAssistantRole {
  String get sheetTitleTr => switch (this) {
    CleanzaAssistantRole.customer => 'Cleanza Rehber',
    CleanzaAssistantRole.provider => 'Cleanza Rehber',
    CleanzaAssistantRole.crm => 'CRM Copilot',
    CleanzaAssistantRole.admin => 'Operasyon Asistanı',
  };

  String get sheetSubtitleTr => switch (this) {
    CleanzaAssistantRole.customer => 'Sor, yönlendireyim',
    CleanzaAssistantRole.provider => 'Sor, yönlendireyim',
    CleanzaAssistantRole.crm => 'Özet, risk ve sonraki adım',
    CleanzaAssistantRole.admin => 'Pilot ve operasyon rehberi',
  };

  String get semanticsLabelTr => switch (this) {
    CleanzaAssistantRole.customer => 'Cleanza Rehber, müşteri asistanı',
    CleanzaAssistantRole.provider => 'Cleanza Rehber, usta asistanı',
    CleanzaAssistantRole.crm => 'CRM Copilot asistanı',
    CleanzaAssistantRole.admin => 'Operasyon asistanı',
  };

  String get semanticsHintTr => 'Bana sor, seni yönlendireyim';

  String get safetyNoteTr => switch (this) {
    CleanzaAssistantRole.customer =>
      'Fiyat tahmini bağlayıcı değildir. Talep onayı sizden gelir.',
    CleanzaAssistantRole.provider =>
      'Mesaj ve teklif taslakları otomatik gönderilmez; iş kapanışı sizin onayınızla olur.',
    CleanzaAssistantRole.crm =>
      'Öneriler bilgilendirme amaçlıdır; kritik işlemler manuel onay gerektirir.',
    CleanzaAssistantRole.admin =>
      'Pilot ve risk önerileri yürütülmez; yalnızca rehberlik sağlar.',
  };
}
