/// Canonical Phase 13 staff permission scopes — mirrors Functions `staff_permissions.ts`.
class StaffPermissionCatalog {
  StaffPermissionCatalog._();

  static const scopes = <String>[
    'crm.access',
    'dashboard.read',
    'customers.read',
    'customers.update_identity',
    'customers.suspend',
    'providers.read',
    'providers.review',
    'providers.approve',
    'providers.suspend',
    'providers.reactivate',
    'provider_map.read',
    'operational_location.read',
    'jobs.read',
    'jobs.assign',
    'jobs.correct',
    'emergency.read',
    'emergency.invite',
    'emergency.reassign',
    'payments.read_masked',
    'accounting.review',
    'vouchers.manage',
    'disputes.manage',
    'quality.manage',
    'market_locations.read',
    'market_locations.manage',
    'audit.read',
    'staff.read',
    'staff.create',
    'staff.update',
    'staff.permissions_manage',
    'staff.suspend',
    'staff.terminate',
    'staff.sessions_revoke',
  ];

  static const roleTemplates = <String>[
    'super_admin',
    'operations_manager',
    'customer_support_agent',
    'provider_operations_agent',
    'emergency_dispatch_agent',
    'accounting_agent',
    'dispute_agent',
    'quality_control_agent',
    'read_only_auditor',
  ];

  static const roleLabels = <String, String>{
    'super_admin': 'Süper yönetici',
    'operations_manager': 'Operasyon yöneticisi',
    'customer_support_agent': 'Müşteri destek temsilcisi',
    'provider_operations_agent': 'Usta operasyon temsilcisi',
    'emergency_dispatch_agent': 'Acil sevk temsilcisi',
    'accounting_agent': 'Muhasebe temsilcisi',
    'dispute_agent': 'Uyuşmazlık temsilcisi',
    'quality_control_agent': 'Kalite kontrol temsilcisi',
    'read_only_auditor': 'Salt okunur denetçi',
  };

  static const permissionLabels = <String, String>{
    'crm.access': 'CRM erişimi',
    'dashboard.read': 'Kontrol paneli',
    'customers.read': 'Müşteri görüntüleme',
    'customers.update_identity': 'Kimlik düzeltme',
    'customers.suspend': 'Müşteri askıya alma',
    'providers.read': 'Usta görüntüleme',
    'providers.review': 'Usta inceleme',
    'providers.approve': 'Usta onaylama',
    'providers.suspend': 'Usta askıya alma',
    'providers.reactivate': 'Usta yeniden etkinleştirme',
    'provider_map.read': 'Usta haritası',
    'operational_location.read': 'Operasyonel konum',
    'jobs.read': 'İş görüntüleme',
    'jobs.assign': 'İş atama',
    'jobs.correct': 'İş düzeltme',
    'emergency.read': 'Acil sevk görüntüleme',
    'emergency.invite': 'Acil davet gönderme',
    'emergency.reassign': 'Acil yeniden atama',
    'payments.read_masked': 'Maskeli ödeme görüntüleme',
    'accounting.review': 'Muhasebe inceleme',
    'vouchers.manage': 'Gider pusulası yönetimi',
    'disputes.manage': 'Uyuşmazlık yönetimi',
    'quality.manage': 'Kalite yönetimi',
    'market_locations.read': 'Pazar konumu görüntüleme',
    'market_locations.manage': 'Pazar konumu yönetimi',
    'audit.read': 'Denetim kayıtları',
    'staff.read': 'Personel görüntüleme',
    'staff.create': 'Personel oluşturma',
    'staff.update': 'Personel güncelleme',
    'staff.permissions_manage': 'Yetki yönetimi',
    'staff.suspend': 'Personel askıya alma',
    'staff.terminate': 'Personel sonlandırma',
    'staff.sessions_revoke': 'Oturum iptali',
  };

  static Map<String, bool> emptyPermissions() {
    return {for (final scope in scopes) scope: false};
  }

  static bool has(Map<String, bool> permissions, String scope) =>
      permissions[scope] == true;
}
