class CrmTaskModel {
  const CrmTaskModel({
    required this.id,
    required this.title,
    required this.description,
    required this.type,
    required this.priority,
    required this.status,
    this.relatedJobId,
    this.relatedCustomerId,
    this.relatedProviderId,
    this.assignedAgentId,
    this.createdByAdminId,
    this.dueAt,
    this.createdAt,
    this.updatedAt,
    this.resolvedAt,
    this.notes = const [],
  });

  final String id;
  final String title;
  final String description;
  final String type;
  final String priority;
  final String status;
  final String? relatedJobId;
  final String? relatedCustomerId;
  final String? relatedProviderId;
  final String? assignedAgentId;
  final String? createdByAdminId;
  final DateTime? dueAt;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final DateTime? resolvedAt;
  final List<String> notes;

  factory CrmTaskModel.fromMap(String id, Map<String, dynamic> map) {
    return CrmTaskModel(
      id: id,
      title: map['title']?.toString() ?? '',
      description: map['description']?.toString() ?? '',
      type: map['type']?.toString() ?? 'new_job_check',
      priority: map['priority']?.toString() ?? 'normal',
      status: map['status']?.toString() ?? 'open',
      relatedJobId: map['relatedJobId']?.toString(),
      relatedCustomerId: map['relatedCustomerId']?.toString(),
      relatedProviderId: map['relatedProviderId']?.toString(),
      assignedAgentId: map['assignedAgentId']?.toString(),
      createdByAdminId: map['createdByAdminId']?.toString(),
      dueAt: _readDate(map['dueAt']),
      createdAt: _readDate(map['createdAt']),
      updatedAt: _readDate(map['updatedAt']),
      resolvedAt: _readDate(map['resolvedAt']),
      notes: map['notes'] is List
          ? (map['notes'] as List).map((e) => e.toString()).toList()
          : const [],
    );
  }

  Map<String, dynamic> toCreateMap() {
    return {
      'title': title,
      'description': description,
      'type': type,
      'priority': priority,
      'status': status,
      if (relatedJobId != null) 'relatedJobId': relatedJobId,
      if (relatedCustomerId != null) 'relatedCustomerId': relatedCustomerId,
      if (relatedProviderId != null) 'relatedProviderId': relatedProviderId,
      if (assignedAgentId != null) 'assignedAgentId': assignedAgentId,
      if (createdByAdminId != null) 'createdByAdminId': createdByAdminId,
      if (dueAt != null) 'dueAt': dueAt,
      'notes': notes,
    };
  }

  static DateTime? _readDate(dynamic value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    try {
      return (value as dynamic).toDate() as DateTime?;
    } catch (_) {
      return null;
    }
  }
}

class CrmTaskTypes {
  CrmTaskTypes._();

  static const newJobCheck = 'new_job_check';
  static const missingJobInfo = 'missing_job_info';
  static const noOfferJob = 'no_offer_job';
  static const paymentPendingJob = 'payment_pending_job';
  static const otpPendingJob = 'otp_pending_job';
  static const complaintJob = 'complaint_job';
  static const providerApplication = 'provider_application';
  static const customerSatisfaction = 'customer_satisfaction';
  static const providerFollowUp = 'provider_follow_up';
  static const accountingCheck = 'accounting_check';

  static const all = [
    newJobCheck,
    missingJobInfo,
    noOfferJob,
    paymentPendingJob,
    otpPendingJob,
    complaintJob,
    providerApplication,
    customerSatisfaction,
    providerFollowUp,
    accountingCheck,
  ];

  static String label(String type) => switch (type) {
        newJobCheck => 'Yeni iş kontrolü',
        missingJobInfo => 'Eksik iş bilgisi',
        noOfferJob => 'Teklif gelmeyen iş',
        paymentPendingJob => 'Ödeme bekleyen iş',
        otpPendingJob => 'OTP bekleyen iş',
        complaintJob => 'Şikayet / sorunlu iş',
        providerApplication => 'Usta başvurusu kontrolü',
        customerSatisfaction => 'Müşteri memnuniyeti araması',
        providerFollowUp => 'Usta geri dönüşü',
        accountingCheck => 'Muhasebe kontrolü',
        _ => type,
      };
}

class CrmTaskStatuses {
  CrmTaskStatuses._();

  static const open = 'open';
  static const inProgress = 'in_progress';
  static const waitingCustomer = 'waiting_customer';
  static const waitingProvider = 'waiting_provider';
  static const resolved = 'resolved';
  static const cancelled = 'cancelled';

  static const all = [
    open,
    inProgress,
    waitingCustomer,
    waitingProvider,
    resolved,
    cancelled,
  ];

  static String label(String status) => switch (status) {
        open => 'Açık',
        inProgress => 'Devam ediyor',
        waitingCustomer => 'Müşteri bekleniyor',
        waitingProvider => 'Usta bekleniyor',
        resolved => 'Çözüldü',
        cancelled => 'İptal',
        _ => status,
      };
}
