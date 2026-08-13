DateTime? _readFirestoreDate(dynamic value) {
  if (value == null) return null;
  try {
    return (value as dynamic).toDate() as DateTime?;
  } catch (_) {
    return null;
  }
}

class JobWorkflowMediaEntry {
  const JobWorkflowMediaEntry({
    required this.url,
    required this.storagePath,
    required this.type,
    required this.step,
    this.fileName,
    this.contentType,
    this.sizeBytes,
    this.uploadedBy,
    this.uploadedAt,
    this.capturedAt,
    this.isMockMedia = false,
    this.label,
  });

  final String url;
  final String storagePath;
  final String type;
  final String step;
  final String? fileName;
  final String? contentType;
  final int? sizeBytes;
  final String? uploadedBy;
  final DateTime? uploadedAt;
  final DateTime? capturedAt;
  final bool isMockMedia;
  /// Required-shot label for category evidence checklists (e.g. "Eski bağlantı").
  /// Null for categories without a defined checklist.
  final String? label;

  factory JobWorkflowMediaEntry.fromMap(Map<String, dynamic> map) {
    DateTime? uploadedAt;
    final raw = map['uploadedAt'];
    if (raw != null) {
      try {
        uploadedAt = (raw as dynamic).toDate() as DateTime?;
      } catch (_) {}
    }
    return JobWorkflowMediaEntry(
      url: map['url'] as String? ?? '',
      storagePath: map['storagePath'] as String? ?? '',
      type: map['type'] as String? ?? 'image',
      step: map['step'] as String? ?? 'before',
      fileName: map['fileName'] as String?,
      contentType: map['contentType'] as String?,
      sizeBytes: (map['sizeBytes'] as num?)?.toInt(),
      uploadedBy: map['uploadedBy'] as String?,
      uploadedAt: uploadedAt,
      capturedAt: _readFirestoreDate(map['capturedAt']),
      isMockMedia: map['isMockMedia'] == true,
      label: map['label'] as String?,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'url': url,
      'storagePath': storagePath,
      'type': type,
      'step': step,
      if (fileName != null) 'fileName': fileName,
      if (contentType != null) 'contentType': contentType,
      if (sizeBytes != null) 'sizeBytes': sizeBytes,
      if (uploadedBy != null) 'uploadedBy': uploadedBy,
      if (uploadedAt != null) 'uploadedAt': uploadedAt,
      if (capturedAt != null) 'capturedAt': capturedAt,
      if (isMockMedia) 'isMockMedia': true,
      if (label != null) 'label': label,
    };
  }
}

class JobWorkflowState {
  const JobWorkflowState({
    this.beforeMedia = const [],
    this.duringMedia = const [],
    this.afterMedia = const [],
    this.beforeMediaCompleted = false,
    this.afterMediaCompleted = false,
    this.beforeMediaCompletedAt,
    this.afterMediaCompletedAt,
    this.otpRequired = false,
    this.otpConfirmed = false,
    this.testOtp,
    this.providerCompletedAt,
    this.otpPendingAt,
    this.customerOtpConfirmedAt,
    this.completedAt,
  });

  final List<JobWorkflowMediaEntry> beforeMedia;
  final List<JobWorkflowMediaEntry> duringMedia;
  final List<JobWorkflowMediaEntry> afterMedia;
  final bool beforeMediaCompleted;
  final bool afterMediaCompleted;
  final DateTime? beforeMediaCompletedAt;
  final DateTime? afterMediaCompletedAt;
  final bool otpRequired;
  final bool otpConfirmed;
  final String? testOtp;
  final DateTime? providerCompletedAt;
  final DateTime? otpPendingAt;
  final DateTime? customerOtpConfirmedAt;
  final DateTime? completedAt;

  factory JobWorkflowState.fromMap(Map<String, dynamic>? map) {
    if (map == null || map.isEmpty) return const JobWorkflowState();
    return JobWorkflowState(
      beforeMedia: _parseList(map['beforeMedia']),
      duringMedia: _parseList(map['duringMedia']),
      afterMedia: _parseList(map['afterMedia']),
      beforeMediaCompleted: map['beforeMediaCompleted'] == true,
      afterMediaCompleted: map['afterMediaCompleted'] == true,
      beforeMediaCompletedAt: _readFirestoreDate(map['beforeMediaCompletedAt']),
      afterMediaCompletedAt: _readFirestoreDate(map['afterMediaCompletedAt']),
      otpRequired: map['otpRequired'] == true,
      otpConfirmed: map['otpConfirmed'] == true,
      testOtp: map['testOtp'] as String?,
      providerCompletedAt: _readFirestoreDate(map['providerCompletedAt']),
      otpPendingAt: _readFirestoreDate(map['otpPendingAt']),
      customerOtpConfirmedAt: _readFirestoreDate(map['customerOtpConfirmedAt']),
      completedAt: _readFirestoreDate(map['completedAt']),
    );
  }

  static List<JobWorkflowMediaEntry> _parseList(dynamic raw) {
    if (raw is! List) return const [];
    return raw
        .whereType<Map>()
        .map((item) => JobWorkflowMediaEntry.fromMap(Map<String, dynamic>.from(item)))
        .where((entry) => entry.url.isNotEmpty)
        .toList();
  }

  List<JobWorkflowMediaEntry> mediaForStep(String step) {
    switch (step) {
      case 'after':
        return afterMedia;
      case 'during':
        return duringMedia;
      case 'before':
      default:
        return beforeMedia;
    }
  }
}
