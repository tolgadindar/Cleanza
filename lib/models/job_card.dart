import 'package:cloud_firestore/cloud_firestore.dart';

enum JobStatus {
  pending, // Beklemede (müşteri oluşturdu, teklif bekliyor)
  active, // Aktif (usta seçildi, iş başladı)
  inProgress, // Devam ediyor
  completed, // Tamamlandı
  cancelled, // İptal edildi
}

enum JobPriority { normal, urgent }

enum JobType {
  ariza, // arıza tespit / acil durum
  onarim,
  montaj,
  yenileme,
  proje,
  kesif, // fiziki keşif gerektiren işler
}

enum JobUrgency {
  hemen,
  bugun,
  saat24_48,
  planli,
}

enum MaterialStatus { malzemeli, malzemesiz }

enum EquipmentNeed { gerekli, gereksiz }

enum PaymentStatus { odemeAlinmadi, odemeAlindi, isTamamlandi }

enum PaymentStage {
  cleanzaEscrow, // ödeme Cleanza'da bekliyor
  inProgress, // iş devam ediyor
  releaseable, // iş bitti, serbest bırakılabilir
  released, // usta’ya aktarıldı
  dispute, // itiraz / keşif süreci
}

class JobCard {
  final String id;
  final String customerId; // İşi oluşturan müşteri ID
  final String? providerId; // İşi alan usta ID (henüz seçilmediyse null)
  final String title;
  final String description;
  final String category; // "Su Tesisatı", "Elektrik", vb.
  final String? subCategory;
  final JobStatus status;
  final JobPriority priority;
  final JobType jobType;
  final JobUrgency urgency;
  final MaterialStatus materialStatus;
  final EquipmentNeed equipmentNeed;
  final PaymentStatus paymentStatus;
  final PaymentStage paymentStage;
  final List<String> riskTags; // örn: altKataSu, yanikKokusu, kirmaGerekir, elektrikCarpmaRiski
  final String location; // "Karşıyaka, İzmir"
  final String? city;
  final String? district;
  final String? neighborhood;
  final Map<String, double>? coordinates; // {lat: 38.4192, lng: 27.1287}
  final double? budgetMin;
  final double? budgetMax;
  final double? agreedPrice; // Usta ve müşteri anlaştığında
  final bool physicalDiscoveryRequested;
  final double? physicalDiscoveryPrice;
  final String? createdByAdminId; // admin override ise
  final String? impersonatedProviderId; // admin, usta adına işlem yaptıysa
  final bool isProject;
  final int? requiredCrew;
  final DateTime createdAt;
  final DateTime? updatedAt;
  final DateTime? scheduledDate; // Planlanan tarih
  final DateTime? completedDate; // Tamamlanma tarihi
  final List<String>? imageUrls; // İş ile ilgili fotoğraflar
  final String? customerNote; // Müşteri notu
  final String? providerNote; // Usta notu
  final double? rating; // İş tamamlandıktan sonra verilen puan
  final Map<String, dynamic>? discoveryData; // Keşif formundan gelen yapılandırılmış veri

  JobCard({
    required this.id,
    required this.customerId,
    this.providerId,
    required this.title,
    required this.description,
    required this.category,
    this.subCategory,
    this.status = JobStatus.pending,
    this.priority = JobPriority.normal,
    this.jobType = JobType.ariza,
    this.urgency = JobUrgency.planli,
    this.materialStatus = MaterialStatus.malzemesiz,
    this.equipmentNeed = EquipmentNeed.gereksiz,
    this.paymentStatus = PaymentStatus.odemeAlinmadi,
    this.paymentStage = PaymentStage.cleanzaEscrow,
    this.riskTags = const [],
    required this.location,
    this.city,
    this.district,
    this.neighborhood,
    this.coordinates,
    this.budgetMin,
    this.budgetMax,
    this.agreedPrice,
    this.physicalDiscoveryRequested = false,
    this.physicalDiscoveryPrice,
    this.createdByAdminId,
    this.impersonatedProviderId,
    this.isProject = false,
    this.requiredCrew,
    required this.createdAt,
    this.updatedAt,
    this.scheduledDate,
    this.completedDate,
    this.imageUrls,
    this.customerNote,
    this.providerNote,
    this.rating,
    this.discoveryData,
  });

  // Firestore'dan veri okurken kullanılır
  factory JobCard.fromMap(Map<String, dynamic> map) {
    return JobCard(
      id: map['id'] ?? '',
      customerId: map['customerId'] ?? '',
      providerId: map['providerId'],
      title: map['title'] ?? '',
      description: map['description'] ?? '',
      category: map['category'] ?? '',
      subCategory: map['subCategory'],
      status: JobStatus.values.firstWhere(
        (e) => e.toString() == 'JobStatus.${map['status']}',
        orElse: () => JobStatus.pending,
      ),
      priority: JobPriority.values.firstWhere(
        (e) => e.toString() == 'JobPriority.${map['priority']}',
        orElse: () => JobPriority.normal,
      ),
      jobType: JobType.values.firstWhere(
        (e) => e.toString() == 'JobType.${map['jobType']}',
        orElse: () => JobType.ariza,
      ),
      urgency: JobUrgency.values.firstWhere(
        (e) => e.toString() == 'JobUrgency.${map['urgency']}',
        orElse: () => JobUrgency.planli,
      ),
      materialStatus: MaterialStatus.values.firstWhere(
        (e) => e.toString() == 'MaterialStatus.${map['materialStatus']}',
        orElse: () => MaterialStatus.malzemesiz,
      ),
      equipmentNeed: EquipmentNeed.values.firstWhere(
        (e) => e.toString() == 'EquipmentNeed.${map['equipmentNeed']}',
        orElse: () => EquipmentNeed.gereksiz,
      ),
      paymentStage: PaymentStage.values.firstWhere(
        (e) => e.toString() == 'PaymentStage.${map['paymentStage']}',
        orElse: () => PaymentStage.cleanzaEscrow,
      ),
      paymentStatus: PaymentStatus.values.firstWhere(
        (e) => e.toString() == 'PaymentStatus.${map['paymentStatus']}',
        orElse: () => PaymentStatus.odemeAlinmadi,
      ),
      riskTags: map['riskTags'] != null ? List<String>.from(map['riskTags']) : <String>[],
      location: map['location'] ?? '',
      city: map['city'],
      district: map['district'],
      neighborhood: map['neighborhood'],
      coordinates: map['coordinates'] != null
          ? {
              'lat': (map['coordinates'] as Map)['lat']?.toDouble(),
              'lng': (map['coordinates'] as Map)['lng']?.toDouble(),
            }
          : null,
      budgetMin: map['budgetMin']?.toDouble(),
      budgetMax: map['budgetMax']?.toDouble(),
      agreedPrice: map['agreedPrice']?.toDouble(),
      physicalDiscoveryRequested: map['physicalDiscoveryRequested'] as bool? ?? false,
      physicalDiscoveryPrice: map['physicalDiscoveryPrice']?.toDouble(),
      createdByAdminId: map['createdByAdminId'],
      impersonatedProviderId: map['impersonatedProviderId'],
      isProject: map['isProject'] as bool? ?? false,
      requiredCrew: (map['requiredCrew'] as num?)?.toInt(),
      createdAt: map['createdAt']?.toDate() ?? DateTime.now(),
      updatedAt: map['updatedAt']?.toDate(),
      scheduledDate: map['scheduledDate']?.toDate(),
      completedDate: map['completedDate']?.toDate(),
      imageUrls: map['imageUrls'] != null
          ? List<String>.from(map['imageUrls'])
          : null,
      customerNote: map['customerNote'],
      providerNote: map['providerNote'],
      rating: map['rating']?.toDouble(),
      discoveryData: map['discoveryData'],
    );
  }

  // Firestore'a veri yazarken kullanılır
  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'customerId': customerId,
      'providerId': providerId,
      'title': title,
      'description': description,
      'category': category,
      'subCategory': subCategory,
      'status': status.toString().split('.').last, // "pending", "active", vb.
      'priority': priority.toString().split('.').last,
      'jobType': jobType.toString().split('.').last,
      'urgency': urgency.toString().split('.').last,
      'materialStatus': materialStatus.toString().split('.').last,
      'equipmentNeed': equipmentNeed.toString().split('.').last,
      'paymentStatus': paymentStatus.toString().split('.').last,
      'paymentStage': paymentStage.toString().split('.').last,
      'riskTags': riskTags,
      'location': location,
      'city': city,
      'district': district,
      'neighborhood': neighborhood,
      'coordinates': coordinates,
      'budgetMin': budgetMin,
      'budgetMax': budgetMax,
      'agreedPrice': agreedPrice,
      'physicalDiscoveryRequested': physicalDiscoveryRequested,
      'physicalDiscoveryPrice': physicalDiscoveryPrice,
      'createdByAdminId': createdByAdminId,
      'impersonatedProviderId': impersonatedProviderId,
      'isProject': isProject,
      'requiredCrew': requiredCrew,
      'createdAt': createdAt,
      'updatedAt': updatedAt ?? DateTime.now(),
      'scheduledDate': scheduledDate,
      'completedDate': completedDate,
      'imageUrls': imageUrls,
      'customerNote': customerNote,
      'providerNote': providerNote,
      'rating': rating,
      'discoveryData': discoveryData,
    };
  }

  // CopyWith metodu
  JobCard copyWith({
    String? id,
    String? customerId,
    String? providerId,
    String? title,
    String? description,
    String? category,
    String? subCategory,
    JobStatus? status,
    JobPriority? priority,
    JobType? jobType,
    JobUrgency? urgency,
    MaterialStatus? materialStatus,
    EquipmentNeed? equipmentNeed,
    PaymentStatus? paymentStatus,
    PaymentStage? paymentStage,
    List<String>? riskTags,
    String? location,
    String? city,
    String? district,
    String? neighborhood,
    Map<String, double>? coordinates,
    double? budgetMin,
    double? budgetMax,
    double? agreedPrice,
    bool? physicalDiscoveryRequested,
    double? physicalDiscoveryPrice,
    String? createdByAdminId,
    String? impersonatedProviderId,
    bool? isProject,
    int? requiredCrew,
    DateTime? createdAt,
    DateTime? updatedAt,
    DateTime? scheduledDate,
    DateTime? completedDate,
    List<String>? imageUrls,
    String? customerNote,
    String? providerNote,
    double? rating,
    Map<String, dynamic>? discoveryData,
  }) {
    return JobCard(
      id: id ?? this.id,
      customerId: customerId ?? this.customerId,
      providerId: providerId ?? this.providerId,
      title: title ?? this.title,
      description: description ?? this.description,
      category: category ?? this.category,
      subCategory: subCategory ?? this.subCategory,
      status: status ?? this.status,
      priority: priority ?? this.priority,
      jobType: jobType ?? this.jobType,
      urgency: urgency ?? this.urgency,
      materialStatus: materialStatus ?? this.materialStatus,
      equipmentNeed: equipmentNeed ?? this.equipmentNeed,
      paymentStatus: paymentStatus ?? this.paymentStatus,
      paymentStage: paymentStage ?? this.paymentStage,
      riskTags: riskTags ?? this.riskTags,
      location: location ?? this.location,
      city: city ?? this.city,
      district: district ?? this.district,
      neighborhood: neighborhood ?? this.neighborhood,
      coordinates: coordinates ?? this.coordinates,
      budgetMin: budgetMin ?? this.budgetMin,
      budgetMax: budgetMax ?? this.budgetMax,
      agreedPrice: agreedPrice ?? this.agreedPrice,
      physicalDiscoveryRequested: physicalDiscoveryRequested ?? this.physicalDiscoveryRequested,
      physicalDiscoveryPrice: physicalDiscoveryPrice ?? this.physicalDiscoveryPrice,
      createdByAdminId: createdByAdminId ?? this.createdByAdminId,
      impersonatedProviderId: impersonatedProviderId ?? this.impersonatedProviderId,
      isProject: isProject ?? this.isProject,
      requiredCrew: requiredCrew ?? this.requiredCrew,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      scheduledDate: scheduledDate ?? this.scheduledDate,
      completedDate: completedDate ?? this.completedDate,
      imageUrls: imageUrls ?? this.imageUrls,
      customerNote: customerNote ?? this.customerNote,
      providerNote: providerNote ?? this.providerNote,
      rating: rating ?? this.rating,
      discoveryData: discoveryData ?? this.discoveryData,
    );
  }

  // Helper metodlar
  String get budgetText {
    if (agreedPrice != null) {
      return '₺${agreedPrice!.toStringAsFixed(0)}';
    }
    if (budgetMin != null && budgetMax != null) {
      return '₺${budgetMin!.toStringAsFixed(0)} - ₺${budgetMax!.toStringAsFixed(0)}';
    }
    if (budgetMin != null) {
      return '₺${budgetMin!.toStringAsFixed(0)}+';
    }
    return 'Teklif Bekliyor';
  }

  bool get isUrgent => priority == JobPriority.urgent;
  bool get isPending => status == JobStatus.pending;
  bool get isActive => status == JobStatus.active || status == JobStatus.inProgress;
  bool get isCompleted => status == JobStatus.completed;
}
