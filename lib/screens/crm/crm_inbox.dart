import '../../core/firestore/firestore_timestamp.dart';
import '../../core/services/provider_document_status.dart';
import '../../core/users/public_display_name.dart';
import '../../features/products/product_marketplace_models.dart';
import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../../features/provider_area/provider_service_area.dart';
import 'crm_case_labels.dart';
import 'crm_section.dart';

/// Gelen Kutusu (2026-12-21): every record that came IN and still waits for
/// someone, from all the places it used to be scattered over, as one list.
/// Read-only: a row opens the section where that record is handled. This file
/// is the pure merge logic; `crm_inbox_screen.dart` wires the data and draws it.
enum CrmInboxKind {
  customerLead,
  job,
  productOrder,
  providerLead,
  providerApplication,
  providerUnfinished,
  providerDocument,
  providerFinance,
  providerArea,
  phoneCall,
  supportCase,
}

enum CrmInboxGroup { customer, provider, phone, support }

extension CrmInboxGroupX on CrmInboxGroup {
  String get label => switch (this) {
    CrmInboxGroup.customer => 'Müşteri',
    CrmInboxGroup.provider => 'Usta ve Satıcı',
    CrmInboxGroup.phone => 'Telefon',
    CrmInboxGroup.support => 'Destek',
  };
}

extension CrmInboxKindX on CrmInboxKind {
  String get label => switch (this) {
    CrmInboxKind.customerLead => 'Müşteri talebi',
    CrmInboxKind.job => 'İş talebi',
    CrmInboxKind.productOrder => 'Ürün siparişi',
    CrmInboxKind.providerLead => 'Usta başvurusu',
    CrmInboxKind.providerApplication => 'Usta onay bekliyor',
    CrmInboxKind.providerUnfinished => 'Kaydını bitirmedi',
    CrmInboxKind.providerDocument => 'Usta belgesi',
    CrmInboxKind.providerFinance => 'Usta ödeme bilgisi',
    CrmInboxKind.providerArea => 'İl değişikliği talebi',
    CrmInboxKind.phoneCall => 'Telefon',
    CrmInboxKind.supportCase => 'Destek kaydı',
  };

  CrmInboxGroup get group => switch (this) {
    CrmInboxKind.customerLead ||
    CrmInboxKind.job ||
    CrmInboxKind.productOrder => CrmInboxGroup.customer,
    CrmInboxKind.providerLead ||
    CrmInboxKind.providerApplication ||
    CrmInboxKind.providerUnfinished ||
    CrmInboxKind.providerDocument ||
    CrmInboxKind.providerFinance ||
    CrmInboxKind.providerArea => CrmInboxGroup.provider,
    CrmInboxKind.phoneCall => CrmInboxGroup.phone,
    CrmInboxKind.supportCase => CrmInboxGroup.support,
  };

  /// The section where this kind of record is handled; a row opens it, and a
  /// staff member who may not open it does not see the row.
  CrmSection get section => switch (this) {
    CrmInboxKind.customerLead => CrmSection.customers,
    CrmInboxKind.job => CrmSection.jobs,
    CrmInboxKind.productOrder => CrmSection.products,
    CrmInboxKind.providerLead ||
    CrmInboxKind.providerApplication ||
    CrmInboxKind.providerUnfinished ||
    CrmInboxKind.providerArea => CrmSection.providers,
    CrmInboxKind.providerDocument => CrmSection.providerCapabilityReview,
    CrmInboxKind.providerFinance => CrmSection.expenseVouchers,
    CrmInboxKind.phoneCall ||
    CrmInboxKind.supportCase => CrmSection.supportCases,
  };
}

class CrmInboxItem {
  const CrmInboxItem({
    required this.kind,
    required this.id,
    required this.title,
    required this.detail,
    this.phone = '',
    this.createdAt,
  });

  final CrmInboxKind kind;
  final String id;

  /// Who: the person's name, or what the record calls itself.
  final String title;

  /// What they want, in one line.
  final String detail;
  final String phone;
  final DateTime? createdAt;
}

String _text(dynamic value) => value is String ? value.trim() : '';

/// A quick lead nobody has called yet: status 'new' or missing. Same rule as
/// the menu badge ([CrmSectionX.newQuickLeadCount]).
bool _isNewLead(Map<String, dynamic> lead) =>
    ((lead['status'] as String?) ?? 'new') == 'new';

/// "Cleanza Halletsin" form requests not yet called.
List<CrmInboxItem> crmInboxCustomerLeads(List<Map<String, dynamic>> leads) => [
  for (final lead in leads.where(_isNewLead))
    CrmInboxItem(
      kind: CrmInboxKind.customerLead,
      id: _text(lead['id']),
      title: _text(lead['fullName']).isEmpty
          ? 'İsimsiz talep'
          : _text(lead['fullName']),
      detail: [
        if (_text(lead['category']).isNotEmpty) _text(lead['category']),
        if (lead['providerIntent'] == true) 'usta olabilir',
        if (_text(lead['note']).isNotEmpty) _text(lead['note']),
      ].join(' · '),
      phone: _text(lead['phone']),
      createdAt: firestoreTimestampToDate(lead['createdAt']),
    ),
];

/// Usta ad-form applications not yet called. A lead whose owner has opened an
/// account is 'registered' and shows up as [crmInboxProviderApplications].
List<CrmInboxItem> crmInboxProviderLeads(List<Map<String, dynamic>> leads) => [
  for (final lead in leads.where(_isNewLead))
    CrmInboxItem(
      kind: CrmInboxKind.providerLead,
      id: _text(lead['id']),
      title: _text(lead['fullName']).isEmpty
          ? 'İsimsiz başvuru'
          : _text(lead['fullName']),
      detail: [
        if (_text(lead['city']).isNotEmpty) _text(lead['city']),
        if (lead['trades'] is List && (lead['trades'] as List).isNotEmpty)
          (lead['trades'] as List).map((t) => '$t').join(', '),
      ].join(' · '),
      phone: _text(lead['phone']),
      createdAt: firestoreTimestampToDate(lead['createdAt']),
    ),
];

/// Usta accounts waiting for staff approval.
List<CrmInboxItem> crmInboxProviderApplications(List<UserModel> pending) => [
  for (final user in pending)
    CrmInboxItem(
      kind: CrmInboxKind.providerApplication,
      id: user.uid,
      title: (user.displayName ?? '').trim().isEmpty
          ? 'İsimsiz usta'
          : user.displayName!.trim(),
      detail: 'Hesap açtı, onay bekliyor',
      phone: (user.phoneNumber ?? '').trim(),
      createdAt: user.createdAt,
    ),
];

/// Usta accounts whose owner has not picked a category and city yet.
List<CrmInboxItem> crmInboxUnfinishedProviders(List<UserModel> users) => [
  for (final user in users)
    CrmInboxItem(
      kind: CrmInboxKind.providerUnfinished,
      id: user.uid,
      title: (user.displayName ?? '').trim().isEmpty
          ? 'İsimsiz usta'
          : user.displayName!.trim(),
      detail: 'Hesap açtı, kategori ve şehir seçmedi',
      phone: (user.phoneNumber ?? '').trim(),
      createdAt: user.createdAt,
    ),
];

/// Ustas who uploaded documents nobody has reviewed yet: one row per usta, dated
/// by the latest upload. Test and closed accounts are left out.
List<CrmInboxItem> crmInboxProviderDocuments(List<Map<String, dynamic>> users) {
  final items = <CrmInboxItem>[];
  for (final user in users) {
    if (user['isTestData'] == true ||
        user['isTestAccount'] == true ||
        user['providerStatus'] == 'closed') {
      continue;
    }
    final docs = user['verificationDocuments'];
    if (docs is! Map) continue;
    final labels = <String>[];
    DateTime? latest;
    for (final MapEntry(:key, :value) in docs.entries) {
      if (value is! Map || value['status'] != 'pending') continue;
      labels.add(ProviderDocumentType.label('$key'));
      final at = firestoreTimestampToDate(value['uploadedAt']);
      if (at != null && (latest == null || at.isAfter(latest))) latest = at;
    }
    if (labels.isEmpty) continue;
    labels.sort();
    items.add(
      CrmInboxItem(
        kind: CrmInboxKind.providerDocument,
        id: _text(user['uid']),
        title: PublicDisplayName.fullLegalNameFromMap(
          user,
          fallback: 'İsimsiz usta',
        ),
        detail: 'Onay bekliyor: ${labels.join(', ')}',
        phone: _text(user['phoneNumber']),
        createdAt: latest,
      ),
    );
  }
  return items;
}

/// Ustas whose IBAN and tax/identity details wait for the accounting review
/// (`listProviderFinanceReviews`).
List<CrmInboxItem> crmInboxProviderFinance(
  List<Map<String, dynamic>> reviews,
) => [
  for (final review in reviews)
    if (review['isTestData'] != true)
      CrmInboxItem(
        kind: CrmInboxKind.providerFinance,
        id: _text(review['providerId']),
        title: _text(review['providerName']).isEmpty
            ? 'İsimsiz usta'
            : _text(review['providerName']),
        detail: [
          review['legalStatus'] == 'PERSONAL_NON_TAXPAYER'
              ? 'IBAN ve kimlik bilgisini girdi, onay bekliyor'
              : 'IBAN ve vergi bilgisini girdi, onay bekliyor',
          if (review['ibanValid'] == false) 'IBAN geçersiz',
        ].join(' · '),
        phone: _text(review['phoneNumber']),
        createdAt: firestoreTimestampToDate(review['submittedAt']),
      ),
];

/// Approved ustas who asked for another province. The row opens the usta's
/// record, where the team approves or refuses.
List<CrmInboxItem> crmInboxAreaRequests(List<ServiceAreaRequestRow> rows) => [
  for (final row in rows)
    CrmInboxItem(
      kind: CrmInboxKind.providerArea,
      id: row.providerId,
      title: row.name,
      detail:
          '${row.currentCity.isEmpty ? 'İl yok' : row.currentCity} yerine '
          '${row.request.city} (${row.request.districts.join(', ')})',
      phone: row.phoneNumber,
      createdAt: row.requestedAt,
    ),
];

/// Customer job requests still waiting for an offer. Product orders are jobs
/// too, but they arrive through [crmInboxProductOrders]; test jobs are left out.
List<CrmInboxItem> crmInboxJobs(List<JobCard> jobs) => [
  for (final job in jobs)
    if (job.status == JobStatus.pending &&
        job.isTestData != true &&
        !job.isProductInstallOrder)
      CrmInboxItem(
        kind: CrmInboxKind.job,
        id: job.id,
        title: (job.customerName ?? job.customerPublicName ?? '').trim().isEmpty
            ? 'Müşteri'
            : (job.customerName ?? job.customerPublicName)!.trim(),
        detail: [
          if (job.title.trim().isNotEmpty) job.title.trim(),
          if ((job.district ?? '').trim().isNotEmpty) job.district!.trim(),
        ].join(' · '),
        createdAt: job.createdAt,
      ),
];

/// An unpaid checkout older than this is an abandoned basket, not a record
/// someone is waiting on.
const crmInboxUnpaidOrderWindow = Duration(hours: 48);

/// Product orders that need a person: paid and waiting for the seller, or a
/// fresh checkout that has not been paid yet (worth a call while it is warm).
List<CrmInboxItem> crmInboxProductOrders(
  List<ProductOrderView> orders, {
  DateTime? now,
}) {
  final reference = now ?? DateTime.now();
  bool waits(ProductOrderView order) {
    if (order.isTestData) return false;
    if (order.stage == ProductOrderStage.awaitingSeller) return true;
    if (order.stage != ProductOrderStage.awaitingPayment) return false;
    final created = order.createdAt;
    return created != null &&
        reference.difference(created) <= crmInboxUnpaidOrderWindow;
  }

  return [
    for (final order in orders.where(waits))
      CrmInboxItem(
        kind: CrmInboxKind.productOrder,
        id: order.jobId,
        title: order.title.trim().isEmpty
            ? 'Ürün siparişi'
            : order.title.trim(),
        detail: [
          order.stage == ProductOrderStage.awaitingSeller
              ? 'Ödendi, satıcı onayı bekliyor'
              : 'Ödeme bekleniyor',
          if (order.district.trim().isNotEmpty) order.district.trim(),
        ].join(' · '),
        createdAt: order.createdAt,
      ),
  ];
}

/// Calls the system itself placed. They are follow-ups we started, not
/// something that came in, so they stay out of the inbox (they still have
/// their own tabs under Destek Kayıtları).
const _outboundCaseTypes = {
  'provider_onboarding_call',
  'customer_satisfaction_call',
  'custom_ai_call',
};

const _phonePrefix = 'Telefon (YZ):';

/// Open support cases that came in: Elif's inbound phone records and every
/// other open case that is not one of our own outbound calls.
List<CrmInboxItem> crmInboxCases(List<Map<String, dynamic>> cases) => [
  for (final row in cases)
    if (!crmCaseIsClosed(row['status']?.toString()) &&
        !_outboundCaseTypes.contains(row['caseType']))
      _caseItem(row),
];

CrmInboxItem _caseItem(Map<String, dynamic> row) {
  final isPhone = row['source'] == 'voice_ai';
  final name = _text(row['applicantName']);
  var subject = _text(row['subject']);
  if (subject.startsWith(_phonePrefix)) {
    subject = subject.substring(_phonePrefix.length).trim();
  }
  final profession = _text(row['applicantProfession']);
  return CrmInboxItem(
    kind: isPhone ? CrmInboxKind.phoneCall : CrmInboxKind.supportCase,
    id: _text(row['caseId']),
    title: name.isNotEmpty ? name : (subject.isEmpty ? 'Kayıt' : subject),
    detail: [
      if (name.isNotEmpty && profession.isNotEmpty) profession,
      if (name.isNotEmpty && profession.isEmpty && subject.isNotEmpty) subject,
      if (row['caseType'] == 'provider_request') 'usta başvurusu',
      crmCaseStatusLabel(row['status']?.toString()),
      if (_text(row['caseNumber']).isNotEmpty) _text(row['caseNumber']),
    ].join(' · '),
    createdAt: firestoreTimestampToDate(row['createdAt']),
  );
}

/// Newest first; records without a date go last. Ties keep their given order.
List<CrmInboxItem> crmInboxSorted(Iterable<CrmInboxItem> items) {
  final indexed = items.indexed.toList();
  indexed.sort((a, b) {
    final ta = a.$2.createdAt;
    final tb = b.$2.createdAt;
    if (ta != null && tb != null && ta != tb) return tb.compareTo(ta);
    if (ta == null && tb != null) return 1;
    if (tb == null && ta != null) return -1;
    return a.$1.compareTo(b.$1);
  });
  return [for (final (_, item) in indexed) item];
}

/// How many records each filter chip holds.
Map<CrmInboxGroup, int> crmInboxGroupCounts(Iterable<CrmInboxItem> items) {
  final counts = {for (final group in CrmInboxGroup.values) group: 0};
  for (final item in items) {
    counts[item.kind.group] = counts[item.kind.group]! + 1;
  }
  return counts;
}
