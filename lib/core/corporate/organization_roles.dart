/// Internal corporate organization roles (server-authorized).
/// Not exposed as public login choices.
class OrganizationRoles {
  OrganizationRoles._();

  static const organizationOwner = 'organization_owner';
  static const organizationAdmin = 'organization_admin';
  static const requester = 'requester';
  static const approver = 'approver';
  static const finance = 'finance';
  static const viewer = 'viewer';

  static const all = <String>{
    organizationOwner,
    organizationAdmin,
    requester,
    approver,
    finance,
    viewer,
  };

  static bool isValid(String? raw) => all.contains((raw ?? '').trim());

  static String labelTr(String role) {
    switch (role) {
      case organizationOwner:
        return 'Kurum Sahibi';
      case organizationAdmin:
        return 'Kurum Yöneticisi';
      case requester:
        return 'Talep Eden';
      case approver:
        return 'Onaycı';
      case finance:
        return 'Finans';
      case viewer:
        return 'Görüntüleyici';
      default:
        return role;
    }
  }
}

class OrganizationTypes {
  OrganizationTypes._();

  static const company = 'company';
  static const facility = 'facility';
  static const publicInstitution = 'public_institution';
  static const other = 'other';

  static const all = <String>{company, facility, publicInstitution, other};

  static String labelTr(String type) {
    switch (type) {
      case company:
        return 'Şirket';
      case facility:
        return 'Tesis / Site';
      case publicInstitution:
        return 'Kamu Kurumu';
      case other:
        return 'Diğer';
      default:
        return type;
    }
  }
}

/// Who created a request/project under the canonical marketplace model.
class RequesterTypes {
  RequesterTypes._();

  static const individualCustomer = 'individual_customer';
  static const organization = 'organization';

  static String normalize(String? raw) {
    final v = (raw ?? '').trim();
    if (v == organization || v == 'corporate' || v == 'org') {
      return organization;
    }
    return individualCustomer;
  }

  static bool isOrganization(String? raw) => normalize(raw) == organization;
}
