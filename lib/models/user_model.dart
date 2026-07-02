import 'address_model.dart';

/// Provider onay kademeleri ve Türkçe etiketler.
class ProviderTier {
  static const String applicant = 'applicant';
  static const String approved = 'approved';
  static const String verified = 'verified';
  static const String discovery = 'discovery';
  static const String emergency = 'emergency';

  static const Map<String, String> labels = {
    applicant: 'Yeni Başvuru',
    approved: 'Onaylı Usta',
    verified: 'Rozetli Usta',
    discovery: 'Keşif Ustası',
    emergency: 'Acil Müdahale Ustası',
  };

  static String labelFor(String? tier) {
    if (tier == null) return labels[applicant]!;
    return labels[tier] ?? labels[applicant]!;
  }
}

class UserModel {
  final String uid;
  final String email;
  final String? phoneNumber;
  final String? displayName;
  final String? photoUrl;
  final String userType; // Aktif oturum rolü; geriye dönük uyumluluk için korunur
  final List<String>? roles; // Örn: ['customer', 'provider']
  final bool? isCustomer;
  final bool? isProvider;
  final DateTime createdAt;
  final DateTime? updatedAt;

  // Provider-specific fields (sadece provider ise dolu olur)
  final String? profession;
  final String? bio;
  final double? rating;
  final int? totalJobs;
  final List<String>? serviceCategories;
  final List<String>? subSkills; // alt uzmanlıklar
  final List<String>? serviceAreas; // il/ilçe listesi (legacy)
  final String? serviceCity;
  final List<String>? serviceDistricts;
  final List<String>? serviceNeighborhoods;
  final bool? acceptsEmergencyJobs;
  final bool? acceptsDiscoveryJobs;
  final bool? acceptsScheduledJobs;
  final String? tier; // kademe: kademeUsta, rozetliUsta, kesifAcilEkip
  final double? minJobPrice;
  final int? performanceScore; // 0-100
  final int? avgResponseMinutes; // ortalama dönüş süresi
  final String? workHours; // çalışma saatleri
  final String? address;
  final Map<String, double>? location; // {lat: 38.4192, lng: 27.1287}
  final String? iban; // IBAN bilgisi (para çekme için)
  final bool? isTaxPayer; // Vergi mükellefi mi?
  final String? taxNumber; // Vergi numarası
  final String? taxOffice; // Vergi dairesi
  final String? companyName; // Şirket ünvanı (vergi mükellefi ise)
  final String? identityNumber; // TCKN (vergi mükellefi değilse)

  // Customer-specific fields (sadece customer ise dolu olur)
  final String? city;
  final String? district;
  final List<String>? favoriteProviders; // Favori ustaların UID listesi
  final List<AddressModel>? savedAddresses; // Kayıtlı adresler

  // Provider onboarding / approval
  final String? providerStatus; // pending_review, approved, rejected
  final bool? isProviderApproved;
  final String? providerTier;
  final bool? canBid;
  final bool? canDoDiscovery;
  final bool? canReceiveEmergencyJobs;
  final bool? canReceiveScheduledJobs;
  final String? primaryCategory;
  final int? experienceYears;
  final bool? documentsRequired;
  final bool? interviewCompleted;
  final Map<String, dynamic>? providerDocuments;
  final Map<String, dynamic>? providerVerification;

  UserModel({
    required this.uid,
    required this.email,
    this.phoneNumber,
    this.displayName,
    this.photoUrl,
    required this.userType,
    this.roles,
    this.isCustomer,
    this.isProvider,
    required this.createdAt,
    this.updatedAt,
    this.profession,
    this.bio,
    this.rating,
    this.totalJobs,
    this.serviceCategories,
    this.subSkills,
    this.serviceAreas,
    this.serviceCity,
    this.serviceDistricts,
    this.serviceNeighborhoods,
    this.acceptsEmergencyJobs,
    this.acceptsDiscoveryJobs,
    this.acceptsScheduledJobs,
    this.tier,
    this.minJobPrice,
    this.performanceScore,
    this.avgResponseMinutes,
    this.workHours,
    this.address,
    this.location,
    this.iban,
    this.isTaxPayer,
    this.taxNumber,
    this.taxOffice,
    this.companyName,
    this.identityNumber,
    this.city,
    this.district,
    this.favoriteProviders,
    this.savedAddresses,
    this.providerStatus,
    this.isProviderApproved,
    this.providerTier,
    this.canBid,
    this.canDoDiscovery,
    this.canReceiveEmergencyJobs,
    this.canReceiveScheduledJobs,
    this.primaryCategory,
    this.experienceYears,
    this.documentsRequired,
    this.interviewCompleted,
    this.providerDocuments,
    this.providerVerification,
  });

  bool hasRole(String role) {
    if (roles != null && roles!.contains(role)) return true;
    if (role == 'customer' && isCustomer == true) return true;
    if (role == 'provider' && isProvider == true) return true;
    return userType == role;
  }

  bool get isApprovedProvider {
    if (isProviderApproved == true || providerStatus == 'approved') return true;
    if (providerStatus == 'pending_review') return false;
    if (isProviderApproved == false) return false;
    // Legacy providers without explicit approval fields
    return (serviceCategories?.isNotEmpty ?? false) && interviewCompleted != false;
  }

  String get resolvedProviderTier {
    if (providerTier != null && providerTier!.isNotEmpty) return providerTier!;
    if (providerStatus == 'pending_review' || isProviderApproved == false) {
      return ProviderTier.applicant;
    }
    if (isApprovedProvider) return ProviderTier.approved;
    return ProviderTier.applicant;
  }

  String get providerTierLabel => ProviderTier.labelFor(resolvedProviderTier);

  bool get resolvedCanBid {
    if (canBid != null) return canBid!;
    switch (resolvedProviderTier) {
      case ProviderTier.approved:
      case ProviderTier.verified:
        return isApprovedProvider;
      default:
        return false;
    }
  }

  bool get resolvedCanReceiveScheduledJobs {
    if (canReceiveScheduledJobs != null) return canReceiveScheduledJobs!;
    switch (resolvedProviderTier) {
      case ProviderTier.approved:
      case ProviderTier.verified:
        return isApprovedProvider;
      default:
        return false;
    }
  }

  bool get resolvedCanDoDiscovery {
    if (canDoDiscovery != null) return canDoDiscovery!;
    return resolvedProviderTier == ProviderTier.discovery && isApprovedProvider;
  }

  bool get resolvedCanReceiveEmergencyJobs {
    if (canReceiveEmergencyJobs != null) return canReceiveEmergencyJobs!;
    return resolvedProviderTier == ProviderTier.emergency && isApprovedProvider;
  }

  /// Yeni başvuru / ön inceleme varsayılan izinleri.
  static Map<String, dynamic> applicantPermissionDefaults() {
    return {
      'providerStatus': 'pending_review',
      'providerTier': ProviderTier.applicant,
      'isProviderApproved': false,
      'canBid': false,
      'canDoDiscovery': false,
      'canReceiveEmergencyJobs': false,
      'canReceiveScheduledJobs': false,
    };
  }

  bool get needsProviderInterview {
    if (interviewCompleted == true) return false;
    return serviceCategories == null || serviceCategories!.isEmpty;
  }

  bool servesJobLocation({String? city, String? district}) {
    if (serviceCity != null && city != null && city.isNotEmpty) {
      if (serviceCity!.toLowerCase().trim() != city.toLowerCase().trim()) {
        return false;
      }
    }
    if (serviceDistricts != null && serviceDistricts!.isNotEmpty) {
      if (district == null || district.isEmpty) return false;
      return serviceDistricts!.any(
        (d) => d.toLowerCase().trim() == district.toLowerCase().trim(),
      );
    }
    if (serviceAreas != null && serviceAreas!.isNotEmpty) {
      final cityOk = city == null ||
          city.isEmpty ||
          serviceAreas!.any((area) => area.toLowerCase().contains(city.toLowerCase()));
      final districtOk = district == null ||
          district.isEmpty ||
          serviceAreas!.any((area) => area.toLowerCase().contains(district.toLowerCase()));
      return cityOk && districtOk;
    }
    return true;
  }

  // Firestore'dan veri okurken kullanılır (fromMap)
  factory UserModel.fromMap(Map<String, dynamic> map) {
    final userType = map['userType'] ?? 'customer';
    final roles = map['roles'] != null
        ? List<String>.from(map['roles'])
        : null;

    return UserModel(
      uid: map['uid'] ?? '',
      email: map['email'] ?? '',
      phoneNumber: map['phoneNumber'],
      displayName: map['displayName'],
      photoUrl: map['photoUrl'],
      userType: userType,
      roles: roles,
      isCustomer: map['isCustomer'] as bool? ??
          roles?.contains('customer') ??
          userType == 'customer',
      isProvider: map['isProvider'] as bool? ??
          roles?.contains('provider') ??
          userType == 'provider',
      createdAt: map['createdAt']?.toDate() ?? DateTime.now(),
      updatedAt: map['updatedAt']?.toDate(),
      profession: map['profession'],
      bio: map['bio'],
      rating: map['rating']?.toDouble(),
      totalJobs: map['totalJobs']?.toInt(),
      serviceCategories: map['serviceCategories'] != null
          ? List<String>.from(map['serviceCategories'])
          : null,
      subSkills: map['subSkills'] != null ? List<String>.from(map['subSkills']) : null,
      serviceAreas: map['serviceAreas'] != null ? List<String>.from(map['serviceAreas']) : null,
      serviceCity: map['serviceCity'] as String?,
      serviceDistricts: map['serviceDistricts'] != null
          ? List<String>.from(map['serviceDistricts'])
          : null,
      serviceNeighborhoods: map['serviceNeighborhoods'] != null
          ? List<String>.from(map['serviceNeighborhoods'])
          : null,
      acceptsEmergencyJobs: map['acceptsEmergencyJobs'] as bool?,
      acceptsDiscoveryJobs: map['acceptsDiscoveryJobs'] as bool?,
      acceptsScheduledJobs: map['acceptsScheduledJobs'] as bool?,
      tier: map['tier'],
      minJobPrice: map['minJobPrice']?.toDouble(),
      performanceScore: map['performanceScore']?.toInt(),
      avgResponseMinutes: map['avgResponseMinutes']?.toInt(),
      workHours: map['workHours'],
      address: map['address'],
      location: map['location'] != null
          ? {
              'lat': (map['location'] as Map)['lat']?.toDouble(),
              'lng': (map['location'] as Map)['lng']?.toDouble(),
            }
          : null,
      iban: map['iban'],
      isTaxPayer: map['isTaxPayer'],
      taxNumber: map['taxNumber'],
      taxOffice: map['taxOffice'],
      companyName: map['companyName'],
      identityNumber: map['identityNumber'],
      city: map['city'],
      district: map['district'],
      favoriteProviders: map['favoriteProviders'] != null
          ? List<String>.from(map['favoriteProviders'])
          : null,
      savedAddresses: map['savedAddresses'] != null
          ? (map['savedAddresses'] as List).map((x) => AddressModel.fromMap(x)).toList()
          : null,
      providerStatus: map['providerStatus'] as String?,
      isProviderApproved: map['isProviderApproved'] as bool?,
      providerTier: map['providerTier'] as String?,
      canBid: map['canBid'] as bool?,
      canDoDiscovery: map['canDoDiscovery'] as bool?,
      canReceiveEmergencyJobs: map['canReceiveEmergencyJobs'] as bool?,
      canReceiveScheduledJobs: map['canReceiveScheduledJobs'] as bool?,
      primaryCategory: map['primaryCategory'] as String? ?? map['profession'] as String?,
      experienceYears: map['experienceYears']?.toInt(),
      documentsRequired: map['documentsRequired'] as bool?,
      interviewCompleted: map['interviewCompleted'] as bool?,
      providerDocuments: map['providerDocuments'] != null
          ? Map<String, dynamic>.from(map['providerDocuments'] as Map)
          : null,
      providerVerification: map['providerVerification'] != null
          ? Map<String, dynamic>.from(map['providerVerification'] as Map)
          : null,
    );
  }

  // Firestore'a veri yazarken kullanılır (toMap)
  Map<String, dynamic> toMap() {
    return {
      'uid': uid,
      'email': email,
      'phoneNumber': phoneNumber,
      'displayName': displayName,
      'photoUrl': photoUrl,
      'userType': userType,
      if (roles != null) 'roles': roles,
      if (isCustomer != null) 'isCustomer': isCustomer,
      if (isProvider != null) 'isProvider': isProvider,
      'createdAt': createdAt,
      'updatedAt': updatedAt ?? DateTime.now(),
      'profession': profession,
      'bio': bio,
      'rating': rating,
      'totalJobs': totalJobs,
      'serviceCategories': serviceCategories,
      'subSkills': subSkills,
      'serviceAreas': serviceAreas,
      if (serviceCity != null) 'serviceCity': serviceCity,
      if (serviceDistricts != null) 'serviceDistricts': serviceDistricts,
      if (serviceNeighborhoods != null) 'serviceNeighborhoods': serviceNeighborhoods,
      if (acceptsEmergencyJobs != null) 'acceptsEmergencyJobs': acceptsEmergencyJobs,
      if (acceptsDiscoveryJobs != null) 'acceptsDiscoveryJobs': acceptsDiscoveryJobs,
      if (acceptsScheduledJobs != null) 'acceptsScheduledJobs': acceptsScheduledJobs,
      'tier': tier,
      'minJobPrice': minJobPrice,
      'performanceScore': performanceScore,
      'avgResponseMinutes': avgResponseMinutes,
      'workHours': workHours,
      'address': address,
      'location': location,
      'iban': iban,
      'isTaxPayer': isTaxPayer,
      'taxNumber': taxNumber,
      'taxOffice': taxOffice,
      'companyName': companyName,
      'identityNumber': identityNumber,
      'city': city,
      'district': district,
      'favoriteProviders': favoriteProviders,
      'savedAddresses': savedAddresses?.map((x) => x.toMap()).toList(),
      if (providerStatus != null) 'providerStatus': providerStatus,
      if (isProviderApproved != null) 'isProviderApproved': isProviderApproved,
      if (providerTier != null) 'providerTier': providerTier,
      if (canBid != null) 'canBid': canBid,
      if (canDoDiscovery != null) 'canDoDiscovery': canDoDiscovery,
      if (canReceiveEmergencyJobs != null) 'canReceiveEmergencyJobs': canReceiveEmergencyJobs,
      if (canReceiveScheduledJobs != null) 'canReceiveScheduledJobs': canReceiveScheduledJobs,
      if (primaryCategory != null) 'primaryCategory': primaryCategory,
      if (experienceYears != null) 'experienceYears': experienceYears,
      if (documentsRequired != null) 'documentsRequired': documentsRequired,
      if (interviewCompleted != null) 'interviewCompleted': interviewCompleted,
      if (providerDocuments != null) 'providerDocuments': providerDocuments,
      if (providerVerification != null) 'providerVerification': providerVerification,
    };
  }

  // CopyWith metodu (güncellemeler için)
  UserModel copyWith({
    String? uid,
    String? email,
    String? phoneNumber,
    String? displayName,
    String? photoUrl,
    String? userType,
    List<String>? roles,
    bool? isCustomer,
    bool? isProvider,
    DateTime? createdAt,
    DateTime? updatedAt,
    String? profession,
    String? bio,
    double? rating,
    int? totalJobs,
    List<String>? serviceCategories,
    List<String>? subSkills,
    List<String>? serviceAreas,
    String? serviceCity,
    List<String>? serviceDistricts,
    List<String>? serviceNeighborhoods,
    bool? acceptsEmergencyJobs,
    bool? acceptsDiscoveryJobs,
    bool? acceptsScheduledJobs,
    String? tier,
    double? minJobPrice,
    int? performanceScore,
    int? avgResponseMinutes,
    String? workHours,
    String? address,
    Map<String, double>? location,
    String? iban,
    bool? isTaxPayer,
    String? taxNumber,
    String? taxOffice,
    String? companyName,
    String? identityNumber,
    String? city,
    String? district,
    List<String>? favoriteProviders,
    List<AddressModel>? savedAddresses,
    String? providerStatus,
    bool? isProviderApproved,
    String? providerTier,
    bool? canBid,
    bool? canDoDiscovery,
    bool? canReceiveEmergencyJobs,
    bool? canReceiveScheduledJobs,
    String? primaryCategory,
    int? experienceYears,
    bool? documentsRequired,
    bool? interviewCompleted,
    Map<String, dynamic>? providerDocuments,
    Map<String, dynamic>? providerVerification,
  }) {
    return UserModel(
      uid: uid ?? this.uid,
      email: email ?? this.email,
      phoneNumber: phoneNumber ?? this.phoneNumber,
      displayName: displayName ?? this.displayName,
      photoUrl: photoUrl ?? this.photoUrl,
      userType: userType ?? this.userType,
      roles: roles ?? this.roles,
      isCustomer: isCustomer ?? this.isCustomer,
      isProvider: isProvider ?? this.isProvider,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      profession: profession ?? this.profession,
      bio: bio ?? this.bio,
      rating: rating ?? this.rating,
      totalJobs: totalJobs ?? this.totalJobs,
      serviceCategories: serviceCategories ?? this.serviceCategories,
      subSkills: subSkills ?? this.subSkills,
      serviceAreas: serviceAreas ?? this.serviceAreas,
      serviceCity: serviceCity ?? this.serviceCity,
      serviceDistricts: serviceDistricts ?? this.serviceDistricts,
      serviceNeighborhoods: serviceNeighborhoods ?? this.serviceNeighborhoods,
      acceptsEmergencyJobs: acceptsEmergencyJobs ?? this.acceptsEmergencyJobs,
      acceptsDiscoveryJobs: acceptsDiscoveryJobs ?? this.acceptsDiscoveryJobs,
      acceptsScheduledJobs: acceptsScheduledJobs ?? this.acceptsScheduledJobs,
      tier: tier ?? this.tier,
      minJobPrice: minJobPrice ?? this.minJobPrice,
      performanceScore: performanceScore ?? this.performanceScore,
      avgResponseMinutes: avgResponseMinutes ?? this.avgResponseMinutes,
      workHours: workHours ?? this.workHours,
      address: address ?? this.address,
      location: location ?? this.location,
      iban: iban ?? this.iban,
      isTaxPayer: isTaxPayer ?? this.isTaxPayer,
      taxNumber: taxNumber ?? this.taxNumber,
      taxOffice: taxOffice ?? this.taxOffice,
      companyName: companyName ?? this.companyName,
      identityNumber: identityNumber ?? this.identityNumber,
      city: city ?? this.city,
      district: district ?? this.district,
      favoriteProviders: favoriteProviders ?? this.favoriteProviders,
      savedAddresses: savedAddresses ?? this.savedAddresses,
      providerStatus: providerStatus ?? this.providerStatus,
      isProviderApproved: isProviderApproved ?? this.isProviderApproved,
      providerTier: providerTier ?? this.providerTier,
      canBid: canBid ?? this.canBid,
      canDoDiscovery: canDoDiscovery ?? this.canDoDiscovery,
      canReceiveEmergencyJobs: canReceiveEmergencyJobs ?? this.canReceiveEmergencyJobs,
      canReceiveScheduledJobs: canReceiveScheduledJobs ?? this.canReceiveScheduledJobs,
      primaryCategory: primaryCategory ?? this.primaryCategory,
      experienceYears: experienceYears ?? this.experienceYears,
      documentsRequired: documentsRequired ?? this.documentsRequired,
      interviewCompleted: interviewCompleted ?? this.interviewCompleted,
      providerDocuments: providerDocuments ?? this.providerDocuments,
      providerVerification: providerVerification ?? this.providerVerification,
    );
  }
}

