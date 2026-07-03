import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';
import 'dart:io';
import '../core/firebase/firestore_bootstrap.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../models/message_model.dart';
import '../models/review_model.dart';
import '../models/staff_model.dart';

class AdminAccessCheckResult {
  const AdminAccessCheckResult({
    this.uid,
    this.email,
    required this.adminDocPath,
    required this.docExists,
    this.docData,
    this.rawIsActive,
    required this.isAdmin,
    this.firebaseProjectId,
    this.firebaseAppId,
    this.firebaseAuthDomain,
    this.firestoreErrorCode,
    this.firestoreErrorMessage,
    this.firestoreError,
  });

  final String? uid;
  final String? email;
  final String adminDocPath;
  final bool docExists;
  final Map<String, dynamic>? docData;
  final dynamic rawIsActive;
  final bool isAdmin;
  final String? firebaseProjectId;
  final String? firebaseAppId;
  final String? firebaseAuthDomain;
  final String? firestoreErrorCode;
  final String? firestoreErrorMessage;
  final String? firestoreError;

  bool get isPermissionDenied => firestoreErrorCode == 'permission-denied';
}

class FirestoreService {
  final FirebaseFirestore _firestore;
  final FirebaseStorage _storage;

  FirestoreService({
    FirebaseFirestore? firestore,
    FirebaseStorage? storage,
  })  : _firestore = firestore ?? FirestoreBootstrap.productionFirestore,
        _storage = storage ?? FirebaseStorage.instance;
  static const int _listingLifetimeDays = 15;

  Timestamp _listingCutoffTimestamp() {
    final cutoff = DateTime.now().subtract(const Duration(days: _listingLifetimeDays));
    return Timestamp.fromDate(cutoff);
  }


  Future<String> createJob(JobCard job) async {
    try {
      final docRef = await _firestore.collection('jobs').add(job.toMap());
      await docRef.update({'id': docRef.id});
      return docRef.id;
    } catch (e) {
      throw Exception('İş oluşturulamadı: $e');
    }
  }

  Future<String> createJobAsAdmin({
    required JobCard job,
    required String adminId,
    String? impersonatedProviderId,
  }) async {
    try {
      final payload = {
        ...job.toMap(),
        'createdByAdminId': adminId,
        if (impersonatedProviderId != null) 'impersonatedProviderId': impersonatedProviderId,
      };
      final docRef = await _firestore.collection('jobs').add(payload);
      await docRef.update({'id': docRef.id});
      return docRef.id;
    } catch (e) {
      throw Exception('Admin iş oluşturulamadı: $e');
    }
  }

  Future<JobCard?> getJobById(String jobId) async {
    try {
      final doc = await _firestore.collection('jobs').doc(jobId).get();
      if (doc.exists) {
        return JobCard.fromMap({'id': doc.id, ...doc.data()!});
      }
      return null;
    } catch (e) {
      throw Exception('İş bilgisi alınamadı: $e');
    }
  }

  Stream<List<JobCard>> getCustomerJobs(String customerId) {
    return _firestore
        .collection('jobs')
        .where('customerId', isEqualTo: customerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return JobCard.fromMap({'id': doc.id, ...doc.data()});
          }).toList();
        });
  }

  Stream<List<JobCard>> getPendingJobs() {
    final cutoff = _listingCutoffTimestamp();
    return _firestore
        .collection('jobs')
        .where('status', isEqualTo: 'pending')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return JobCard.fromMap({'id': doc.id, ...doc.data()});
          }).toList();
        });
  }

  Stream<List<JobCard>> getJobsByCategory(String category) {
    final cutoff = _listingCutoffTimestamp();
    return _firestore
        .collection('jobs')
        .where('category', isEqualTo: category)
        .where('status', isEqualTo: 'pending')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return JobCard.fromMap({'id': doc.id, ...doc.data()});
          }).toList();
        });
  }

  Stream<List<JobCard>> getUrgentJobs() {
    final cutoff = _listingCutoffTimestamp();
    return _firestore
        .collection('jobs')
        .where('priority', isEqualTo: 'urgent')
        .where('status', isEqualTo: 'pending')
        .where('createdAt', isGreaterThanOrEqualTo: cutoff)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return JobCard.fromMap({'id': doc.id, ...doc.data()});
          }).toList();
        });
  }

  Stream<List<JobCard>> getProviderJobs(String providerId) {
    return _firestore
        .collection('jobs')
        .where('providerId', isEqualTo: providerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return JobCard.fromMap({'id': doc.id, ...doc.data()});
          }).toList();
        });
  }

  Future<void> updateJob(JobCard job) async {
    try {
      await _firestore
          .collection('jobs')
          .doc(job.id)
          .update(job.copyWith(updatedAt: DateTime.now()).toMap());
    } catch (e) {
      throw Exception('İş güncellenemedi: $e');
    }
  }

  Future<void> deleteJob(String jobId) async {
    try {
      await _firestore.collection('jobs').doc(jobId).delete();
    } catch (e) {
      throw Exception('İş silinemedi: $e');
    }
  }

  Future<void> assignProviderToJob(String jobId, String providerId) async {
    try {
      await _firestore.collection('jobs').doc(jobId).update({
        'providerId': providerId,
        'status': 'active',
        'updatedAt': DateTime.now(),
      });
    } catch (e) {
      throw Exception('Usta ataması yapılamadı: $e');
    }
  }

  Future<void> updateJobStatus(String jobId, JobStatus status) async {
    try {
      await _firestore.collection('jobs').doc(jobId).update({
        'status': status.toString().split('.').last,
        'updatedAt': DateTime.now(),
        if (status == JobStatus.completed) 'completedDate': DateTime.now(),
      });
    } catch (e) {
      throw Exception('İş durumu güncellenemedi: $e');
    }
  }

  Future<void> markPaymentReceived(String jobId) async {
    try {
      await _firestore.collection('jobs').doc(jobId).update({
        'paymentStatus': PaymentStatus.odemeAlindi.toString().split('.').last,
        'status': JobStatus.inProgress.toString().split('.').last,
        'paymentStage': PaymentStage.cleanzaEscrow.toString().split('.').last,
        'updatedAt': DateTime.now(),
      });
    } catch (e) {
      throw Exception('Ödeme bilgisi güncellenemedi: $e');
    }
  }

  Future<void> updatePaymentStage({
    required String jobId,
    required PaymentStage stage,
    JobStatus? status,
    PaymentStatus? paymentStatus,
  }) async {
    try {
      await _firestore.collection('jobs').doc(jobId).update({
        'paymentStage': stage.toString().split('.').last,
        if (status != null) 'status': status.toString().split('.').last,
        if (paymentStatus != null)
          'paymentStatus': paymentStatus.toString().split('.').last,
        'updatedAt': DateTime.now(),
        if (status == JobStatus.completed) 'completedDate': DateTime.now(),
      });
    } catch (e) {
      throw Exception('Ödeme aşaması güncellenemedi: $e');
    }
  }

  Future<void> markWorkFinished(String jobId) async {
    await updatePaymentStage(
      jobId: jobId,
      stage: PaymentStage.releaseable,
      status: JobStatus.completed,
      paymentStatus: PaymentStatus.odemeAlindi,
    );
  }

  Future<void> requestPhysicalDiscovery({
    required String jobId,
    required String customerId,
    required String providerId,
    required double price,
  }) async {
    final batch = _firestore.batch();
    final jobRef = _firestore.collection('jobs').doc(jobId);
    batch.update(jobRef, {
      'physicalDiscoveryRequested': true,
      'physicalDiscoveryPrice': price,
      'updatedAt': DateTime.now(),
    });

    final notifRef = _firestore.collection('notifications').doc();
    batch.set(notifRef, {
      'userId': customerId,
      'title': 'Fiziki keşif önerisi',
      'body': 'Usta bu iş için ${price.toStringAsFixed(0)} TL bedelle fiziki keşif öneriyor.',
      'jobId': jobId,
      'providerId': providerId,
      'type': 'physical_discovery',
      'discoveryPrice': price,
      'isRead': false,
      'createdAt': FieldValue.serverTimestamp(),
    });

    await batch.commit();
  }

  Future<void> releasePayment(String jobId) async {
    try {
      await FirebaseFunctions.instance.httpsCallable('approvePayment').call({
        'jobId': jobId,
      });
    } catch (e) {
      throw Exception('Ödeme serbest bırakılamadı: $e');
    }
  }

  Future<void> openDispute(String jobId) async {
    await updatePaymentStage(
      jobId: jobId,
      stage: PaymentStage.dispute,
      status: JobStatus.active,
      paymentStatus: PaymentStatus.odemeAlindi,
    );
  }


  Future<void> updateUser(UserModel user) async {
    try {
      await _firestore
          .collection('users')
          .doc(user.uid)
          .update(user.copyWith(updatedAt: DateTime.now()).toMap());
    } catch (e) {
      throw Exception('Kullanıcı güncellenemedi: $e');
    }
  }

  Future<UserModel?> getUser(String uid) async {
    try {
      final doc = await _firestore.collection('users').doc(uid).get();
      if (doc.exists) {
        return UserModel.fromMap(doc.data()!);
      }
      return null;
    } catch (e) {
      throw Exception('Kullanıcı bilgisi alınamadı: $e');
    }
  }

  Stream<UserModel?> getUserStream(String uid) {
    return _firestore.collection('users').doc(uid).snapshots().map((doc) {
      if (doc.exists) {
        return UserModel.fromMap(doc.data()!);
      }
      return null;
    });
  }

  Stream<List<UserModel>> getPendingProviderApplications() {
    return _firestore
        .collection('users')
        .where('providerStatus', isEqualTo: 'pending_review')
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => UserModel.fromMap(doc.data()))
              .where((provider) => provider.isPendingProviderApplication)
              .toList()
            ..sort((a, b) {
              final aTime = a.updatedAt ?? a.createdAt;
              final bTime = b.updatedAt ?? b.createdAt;
              return bTime.compareTo(aTime);
            });
        });
  }

  Future<StaffModel?> getStaff(String uid) async {
    final staffDocPath = 'staff/$uid';
    try {
      final DocumentSnapshot<Map<String, dynamic>> doc = await _firestore
          .collection('staff')
          .doc(uid)
          .get(const GetOptions(source: Source.server));

      print(
        '[StaffRouting][getStaff] $staffDocPath isFromCache=${doc.metadata.isFromCache} exists=${doc.exists}',
      );

      if (!doc.exists || doc.data() == null) {
        print('[StaffRouting][getStaff] staff doc not found on server: $staffDocPath');
        return null;
      }

      final staff = StaffModel.fromMap(uid, doc.data()!);
      print(
        '[StaffRouting][getStaff] staff doc loaded: $staffDocPath isActive=${staff.isActive}',
      );
      return staff;
    } on FirebaseException catch (e) {
      print(
        '[StaffRouting][getStaff] Firestore error on $staffDocPath: ${e.code} ${e.message}',
      );
      return null;
    }
  }

  Stream<StaffModel?> watchStaff(String uid) {
    return _firestore.collection('staff').doc(uid).snapshots().map((doc) {
      if (!doc.exists || doc.data() == null) return null;
      return StaffModel.fromMap(uid, doc.data()!);
    });
  }

  Future<bool> isActiveStaff(String uid) async {
    final staff = await getStaff(uid);
    return staff?.canAccessCrm == true;
  }

  Future<bool> canStaffReviewProviders(String staffUid) async {
    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null || authUser.uid != staffUid) return false;

    final staff = await getStaff(staffUid);
    if (staff == null || !staff.isActive) return false;

    final role = staff.role.trim().toLowerCase();
    if (role != 'admin' && role != 'owner' && role != 'agent') return false;

    return staff.permissions.canReviewProviders;
  }

  Future<AdminAccessCheckResult> checkAdminAccess() async {
    final authUser = await _waitForAuthenticatedUser();
    final uid = authUser?.uid;
    final email = authUser?.email;
    final staffDocPath = uid == null ? 'staff/<no-auth-uid>' : 'staff/$uid';

    debugPrint('AdminAuthCheck current auth uid: $uid');
    debugPrint('AdminAuthCheck current auth email: $email');
    debugPrint('StaffAuthCheck staff doc path: $staffDocPath');

    if (authUser == null || uid == null) {
      debugPrint('StaffAuthCheck resolved isStaff: false (auth not ready or signed out)');
      return AdminAccessCheckResult(
        adminDocPath: staffDocPath,
        docExists: false,
        isAdmin: false,
      );
    }

    try {
      await authUser.getIdToken(true);

      DocumentSnapshot<Map<String, dynamic>> doc = await _firestore
          .collection('staff')
          .doc(uid)
          .get(const GetOptions(source: Source.server));

      final staffDocExists = doc.exists;
      final staffDocData = doc.data();
      StaffModel? staff;

      if (staffDocData != null) {
        staff = StaffModel.fromMap(uid, staffDocData);
      }

      debugPrint('StaffAuthCheck snapshot.metadata.isFromCache: ${doc.metadata.isFromCache}');

      final isStaff = staff?.canAccessCrm == true;
      final options = Firebase.app().options;

      debugPrint('StaffAuthCheck staff doc exists: $staffDocExists');
      debugPrint('StaffAuthCheck resolved canAccessCrm: $isStaff');

      return AdminAccessCheckResult(
        uid: uid,
        email: email,
        adminDocPath: staffDocPath,
        docExists: staffDocExists,
        docData: staffDocData,
        rawIsActive: staffDocData?['isActive'],
        isAdmin: isStaff,
        firebaseProjectId: options.projectId,
        firebaseAppId: options.appId,
        firebaseAuthDomain: options.authDomain,
      );
    } on FirebaseException catch (e) {
      final message = '${e.code}: ${e.message}';
      final options = Firebase.app().options;
      debugPrint('StaffAuthCheck Firestore error: $message');
      return AdminAccessCheckResult(
        uid: uid,
        email: email,
        adminDocPath: staffDocPath,
        docExists: false,
        isAdmin: false,
        firebaseProjectId: options.projectId,
        firebaseAppId: options.appId,
        firebaseAuthDomain: options.authDomain,
        firestoreErrorCode: e.code,
        firestoreErrorMessage: e.message,
        firestoreError: message,
      );
    } catch (e) {
      final message = e.toString();
      final options = Firebase.app().options;
      debugPrint('StaffAuthCheck error: $message');
      return AdminAccessCheckResult(
        uid: uid,
        email: email,
        adminDocPath: staffDocPath,
        docExists: false,
        isAdmin: false,
        firebaseProjectId: options.projectId,
        firebaseAppId: options.appId,
        firebaseAuthDomain: options.authDomain,
        firestoreErrorMessage: message,
        firestoreError: message,
      );
    }
  }

  Future<bool> resolveAdminAccess(String uid) async {
    return isActiveStaff(uid);
  }

  Future<bool> isActiveAdmin(String staffUid) async {
    return canStaffReviewProviders(staffUid);
  }

  Stream<bool> watchActiveAdmin(String uid) {
    return watchStaff(uid).map((staff) => staff?.canAccessCrm == true);
  }

  Future<User?> _waitForAuthenticatedUser({
    Duration timeout = const Duration(seconds: 15),
  }) async {
    final immediate = FirebaseAuth.instance.currentUser;
    if (immediate != null) return immediate;

    try {
      return await FirebaseAuth.instance
          .authStateChanges()
          .firstWhere((user) => user != null)
          .timeout(timeout);
    } catch (_) {
      return FirebaseAuth.instance.currentUser;
    }
  }

  String _resolveProviderReviewStaffUid(String staffUid) {
    final trimmed = staffUid.trim();
    if (trimmed.isNotEmpty) return trimmed;
    return FirebaseAuth.instance.currentUser?.uid ?? '';
  }

  Future<void> updateProviderReviewDecision({
    required String uid,
    required String adminUid,
    required Map<String, dynamic> fields,
  }) async {
    const unauthorizedMessage =
        'Bu işlem yalnızca aktif Cleanza yetkilileri tarafından yapılabilir.';

    final effectiveStaffUid = _resolveProviderReviewStaffUid(adminUid);

    final authorized = await canStaffReviewProviders(effectiveStaffUid);
    if (!authorized) {
      throw Exception(unauthorizedMessage);
    }

    try {
      await _firestore.collection('users').doc(uid).set(
        {
          ...fields,
          'reviewedAt': FieldValue.serverTimestamp(),
          'reviewedBy': effectiveStaffUid,
          'updatedAt': FieldValue.serverTimestamp(),
        },
        SetOptions(merge: true),
      );
    } on FirebaseException catch (e) {
      if (e.code == 'permission-denied') {
        throw Exception(
          'Firestore erişimi reddedildi. staff/$effectiveStaffUid kaydınızın aktif olduğundan ve canReviewProviders izninin açık olduğundan emin olun.',
        );
      }
      throw Exception('Usta inceleme kararı kaydedilemedi: ${e.message}');
    } on Exception catch (e) {
      if (e.toString().contains(unauthorizedMessage)) {
        rethrow;
      }
      throw Exception('Usta inceleme kararı kaydedilemedi: $e');
    }
  }

  Future<void> approveProviderApplication({
    required String uid,
    required String adminUid,
  }) async {
    await updateProviderReviewDecision(
      uid: uid,
      adminUid: _resolveProviderReviewStaffUid(adminUid),
      fields: UserModel.approvedProviderReviewFields(),
    );
  }

  Future<void> rejectProviderApplication({
    required String uid,
    required String adminUid,
    String? rejectionReason,
  }) async {
    await updateProviderReviewDecision(
      uid: uid,
      adminUid: _resolveProviderReviewStaffUid(adminUid),
      fields: {
        ...UserModel.rejectedProviderReviewFields(),
        if (rejectionReason != null && rejectionReason.trim().isNotEmpty)
          'rejectionReason': rejectionReason.trim(),
      },
    );
  }

  Future<void> suspendProviderApplication({
    required String uid,
    required String adminUid,
    String? suspensionReason,
  }) async {
    await updateProviderReviewDecision(
      uid: uid,
      adminUid: _resolveProviderReviewStaffUid(adminUid),
      fields: {
        ...UserModel.suspendedProviderReviewFields(),
        if (suspensionReason != null && suspensionReason.trim().isNotEmpty)
          'suspensionReason': suspensionReason.trim(),
      },
    );
  }

  Stream<List<UserModel>> getAllProviders() {
    return _firestore
        .collection('users')
        .where('providerStatus', isEqualTo: 'approved')
        .where('isProviderApproved', isEqualTo: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => UserModel.fromMap(doc.data()))
              .where((provider) => provider.isApprovedProvider)
              .toList();
        });
  }

  Stream<List<UserModel>> getProvidersByCategory(String category) {
    return _firestore
        .collection('users')
        .where('providerStatus', isEqualTo: 'approved')
        .where('isProviderApproved', isEqualTo: true)
        .where('serviceCategories', arrayContains: category)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => UserModel.fromMap(doc.data()))
              .where((provider) => provider.isApprovedProvider)
              .toList();
        });
  }

  Future<List<UserModel>> getNearbyProviders(
    String? city,
    String? district,
  ) async {
    try {
      Query query = _firestore
          .collection('users')
          .where('providerStatus', isEqualTo: 'approved')
          .where('isProviderApproved', isEqualTo: true);

      final snapshot = await query.get();
      final providers = snapshot.docs
          .map((doc) {
            final data = doc.data();
            if (data != null) {
              return UserModel.fromMap(data as Map<String, dynamic>);
            }
            return null;
          })
          .whereType<UserModel>()
          .where((provider) => provider.isApprovedProvider)
          .toList();

      if (city != null && city.isNotEmpty) {
        return providers.where((provider) {
          return provider.servesJobLocation(city: city, district: district);
        }).toList();
      }

      return providers;
    } catch (e) {
      throw Exception('Yakındaki ustalar alınamadı: $e');
    }
  }

  Future<void> updateProviderRating(String providerId, double newRating) async {
    try {
      final userDoc = await _firestore
          .collection('users')
          .doc(providerId)
          .get();
      if (userDoc.exists) {
        final currentRating = (userDoc.data()?['rating'] ?? 0.0) as double;
        final totalJobs = (userDoc.data()?['totalJobs'] ?? 0) as int;

        final newAverageRating =
            ((currentRating * totalJobs) + newRating) / (totalJobs + 1);

        await _firestore.collection('users').doc(providerId).update({
          'rating': newAverageRating,
          'totalJobs': totalJobs + 1,
          'updatedAt': DateTime.now(),
        });
      }
    } catch (e) {
      throw Exception('Usta puanı güncellenemedi: $e');
    }
  }


  Stream<List<Map<String, dynamic>>> getAllCategories() {
    return _firestore
        .collection('serviceTypes')
        .where('active', isEqualTo: true)
        .snapshots()
        .map((snapshot) {
          final categories = snapshot.docs.map((doc) {
            final data = doc.data();
            return <String, dynamic>{'id': doc.id, ...data};
          }).toList();

          categories.sort((a, b) => (a['name'] as String? ?? '').compareTo(b['name'] as String? ?? ''));

          if (categories.isEmpty) {
            return _getDefaultCategories();
          }

          return categories;
        })
        .handleError((error) {
          debugPrint('Kategori yükleme hatası, fallback kullanılıyor: $error');
          return _getDefaultCategories();
        });
  }

  List<Map<String, dynamic>> _getDefaultCategories() {
    return [
      {'id': 'temizlik', 'name': 'Temizlik', 'active': true, 'icon': 'cleaning_services_outlined'},
      {'id': 'tesisat', 'name': 'Su Tesisatı', 'active': true, 'icon': 'plumbing_outlined'},
      {'id': 'elektrik', 'name': 'Elektrik', 'active': true, 'icon': 'bolt_outlined'},
      {'id': 'boya', 'name': 'Boya/Badana', 'active': true, 'icon': 'format_paint_outlined'},
      {'id': 'montaj', 'name': 'Montaj', 'active': true, 'icon': 'handyman_outlined'},
      {'id': 'tadilat', 'name': 'Tadilat', 'active': true, 'icon': 'construction_outlined'},
      {'id': 'beyaz_esya', 'name': 'Beyaz Eşya', 'active': true, 'icon': 'kitchen_outlined'},
      {'id': 'klima', 'name': 'Kombi ve Klima', 'active': true, 'icon': 'ac_unit_outlined'},
      {'id': 'peyzaj', 'name': 'Peyzaj', 'active': true, 'icon': 'grass_outlined'},
      {'id': 'door_window', 'name': 'Kapı / Pencere', 'active': true, 'icon': 'window_outlined'},
    ];
  }


  Stream<List<Map<String, dynamic>>> getServiceTypes() {
    return getAllCategories();
  }

  Future<void> seedServiceTypes() async {
    final snapshot = await _firestore.collection('serviceTypes').limit(1).get();
    if (snapshot.docs.isNotEmpty) return;

    final categories = [
      "Temizlik", "Su Tesisatı", "Elektrik", "Boya/Badana", "Montaj",
      "Tadilat", "Beyaz Eşya", "Kombi ve Klima", "Peyzaj", "Kapı / Pencere"
    ];

    final subSkills = {
      "Temizlik": ["Ev temizliği", "Ofis temizliği", "İnşaat sonrası", "Halı/Koltuk yıkama"],
      "Su Tesisatı": ["Su kaçağı", "Tıkanıklık", "Kombi/Petek", "Doğalgaz tesisat"],
      "Elektrik": ["Kısa devre", "Sigorta/kaçak", "Aydınlatma", "Topraklama"],
      "Boya/Badana": ["Düz boya", "Alçı/Sıva", "Duvar kağıdı", "Saten"],
      "Montaj": ["Dolap/Kapı", "TV ünitesi", "Avize/Lamba", "Beyaz eşya"],
      "Tadilat": ["Banyo/WC", "Mutfak", "Zemin/Döşeme", "Çatı"],
      "Beyaz Eşya": ["Çamaşır", "Bulaşık", "Buzdolabı", "Fırın/Setüstü"],
      "Kombi ve Klima": ["Montaj", "Sökme/Takma", "Gaz dolumu", "Bakım/Temizlik"],
      "Peyzaj": ["Çim biçme", "Budama", "Sulama sistemi", "Bahçe düzenleme"],
      "Kapı / Pencere": ["Onarım", "Değişim", "Montaj", "Aksesuar"],
    };

    final batch = _firestore.batch();

    for (var cat in categories) {
      final docRef = _firestore.collection('serviceTypes').doc();
      final skills = subSkills[cat] ?? [];

      final data = {
        'name': cat,
        'active': true,
        'unitPrice': 0,
        'extraPerRoom': 0,
        'layers': [
          {
            'name': 'Genel',
            'details': skills
          }
        ],
        'updatedAt': FieldValue.serverTimestamp(),
      };

      batch.set(docRef, data);
    }

    await batch.commit();
    debugPrint("DEBUG: ServiceTypes seeded successfully.");
  }

  Future<Map<String, dynamic>?> getDiscoveryForm(String categoryId) async {
    try {
      final doc = await _firestore.collection('discovery_forms').doc(categoryId).get();
      if (doc.exists) {
        return doc.data();
      }
      return null;
    } catch (e) {
      return null;
    }
  }


  Stream<List<Map<String, dynamic>>> getLegalDocs({String? category}) {
    Query<Map<String, dynamic>> query = _firestore.collection('legal_docs');
    if (category != null) {
      query = query.where('category', isEqualTo: category);
    }
    return query.snapshots().map((snapshot) {
      return snapshot.docs.map((d) {
        final Map<String, dynamic> data = d.data();
        return <String, dynamic>{'id': d.id, ...data};
      }).toList();
    });
  }


  Future<void> submitOffer({
    required String jobId,
    required String providerId,
    required double price,
    String? note,
  }) async {
    try {
      await _firestore.collection('offers').add({
        'jobId': jobId,
        'providerId': providerId,
        'price': price,
        'note': note,
        'status': 'pending',
        'createdAt': DateTime.now(),
      });
    } catch (e) {
      throw Exception('Teklif gönderilemedi: $e');
    }
  }

  Stream<List<Map<String, dynamic>>> getJobOffers(String jobId) {
    return _firestore
        .collection('offers')
        .where('jobId', isEqualTo: jobId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => {'id': doc.id, ...doc.data()})
              .toList();
        });
  }

  Stream<List<Map<String, dynamic>>> getProviderOffers(String providerId) {
    return _firestore
        .collection('offers')
        .where('providerId', isEqualTo: providerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => {'id': doc.id, ...doc.data()})
              .toList();
        });
  }

  Future<void> acceptOffer({
    required String offerId,
    required String jobId,
    required String providerId,
  }) async {
    final WriteBatch batch = _firestore.batch();
    try {
      final offersSnapshot = await _firestore
          .collection('offers')
          .where('jobId', isEqualTo: jobId)
          .get();

      for (final doc in offersSnapshot.docs) {
        if (doc.id == offerId) {
          batch.update(doc.reference, {
            'status': 'accepted',
            'updatedAt': DateTime.now(),
          });
        } else {
          batch.update(doc.reference, {
            'status': 'rejected',
            'updatedAt': DateTime.now(),
          });
        }
      }

      batch.update(_firestore.collection('jobs').doc(jobId), {
        'providerId': providerId,
        'status': 'active',
        'paymentStage': PaymentStage.cleanzaEscrow.toString().split('.').last,
        'paymentStatus': PaymentStatus.odemeAlinmadi.toString().split('.').last,
        'updatedAt': DateTime.now(),
      });

      await batch.commit();
    } catch (e) {
      throw Exception('Teklif kabul edilemedi: $e');
    }
  }


  Future<void> sendMessage({
    required String senderId,
    required String receiverId,
    required String text,
    String? jobId,
    String? senderName,
    String? receiverName,
  }) async {
    try {
      final chatId = MessageModel.generateChatId(senderId, receiverId);

      await _firestore.collection('messages').add({
        'chatId': chatId,
        'senderId': senderId,
        'receiverId': receiverId,
        'text': text,
        'timestamp': FieldValue.serverTimestamp(),
        'isRead': false,
        'jobId': jobId,
      });

      final Map<String, dynamic> chatUpdate = {
        'participants': [senderId, receiverId],
        'lastMessage': text,
        'lastMessageTime': FieldValue.serverTimestamp(),
        'lastMessageSenderId': senderId,
        'jobId': jobId,
        'updatedAt': FieldValue.serverTimestamp(),
      };

      if (senderName != null || receiverName != null) {
        chatUpdate['participantNames'] = {
          if (senderName != null) senderId: senderName,
          if (receiverName != null) receiverId: receiverName,
        };
      }

      await _firestore.collection('chats').doc(chatId).set(
        chatUpdate,
        SetOptions(merge: true),
      );
    } catch (e) {
      throw Exception('Mesaj gönderilemedi: $e');
    }
  }


  Future<void> updateJobProviderLocation({
    required String jobId,
    required String providerId,
    required double lat,
    required double lng,
    double? heading,
    double? speed,
  }) async {
    try {
      await _firestore.collection('job_locations').doc(jobId).set({
        'jobId': jobId,
        'providerId': providerId,
        'position': {'lat': lat, 'lng': lng},
        if (heading != null) 'heading': heading,
        if (speed != null) 'speed': speed,
        'updatedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));
    } catch (e) {
      throw Exception('Konum güncellenemedi: $e');
    }
  }

  Stream<Map<String, dynamic>?> watchJobProviderLocation(String jobId) {
    return _firestore.collection('job_locations').doc(jobId).snapshots().map((doc) {
      if (!doc.exists) return null;
      return doc.data();
    });
  }

  Stream<List<MessageModel>> getChatMessages(String chatId) {
    return _firestore
        .collection('messages')
        .where('chatId', isEqualTo: chatId)
        .orderBy('timestamp', descending: false)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return MessageModel.fromMap(doc.data(), doc.id);
          }).toList();
        });
  }

  Stream<List<Map<String, dynamic>>> getUserChats(String userId) {
    return _firestore
        .collection('chats')
        .where('participants', arrayContains: userId)
        .orderBy('lastMessageTime', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            final data = doc.data();
            final participants = (data['participants'] as List<dynamic>? ?? [])
                .cast<String>();
            final otherUserId = participants.firstWhere(
              (p) => p != userId,
              orElse: () => '',
            );

            final participantNames = data['participantNames'] as Map<String, dynamic>? ?? {};
            final otherUserName = participantNames[otherUserId] as String? ?? '';

            return {
              'id': doc.id,
              'otherUserId': otherUserId,
              'otherUserName': otherUserName,
              ...data,
            };
          }).toList();
        });
  }

  Future<void> markMessagesAsRead(String userId1, String userId2) async {
    try {
      final chatId = MessageModel.generateChatId(userId1, userId2);
      final currentUserId = userId1;

      final messages = await _firestore
          .collection('messages')
          .where('chatId', isEqualTo: chatId)
          .where('receiverId', isEqualTo: currentUserId)
          .where('isRead', isEqualTo: false)
          .get();

      final batch = _firestore.batch();
      for (var doc in messages.docs) {
        batch.update(doc.reference, {'isRead': true});
      }
      await batch.commit();
    } catch (e) {
      throw Exception('Mesajlar okundu olarak işaretlenemedi: $e');
    }
  }

  Stream<int> getUnreadMessageCount(String userId) {
    return _firestore
        .collection('messages')
        .where('receiverId', isEqualTo: userId)
        .where('isRead', isEqualTo: false)
        .snapshots()
        .map((snapshot) => snapshot.docs.length);
  }


  Future<void> createReview(ReviewModel review) async {
    try {
      await _firestore.collection('reviews').add(review.toMap());
    } catch (e) {
      throw Exception('Yorum oluşturulamadı: $e');
    }
  }

  Stream<List<ReviewModel>> getProviderReviews(String providerId) {
    return _firestore
        .collection('reviews')
        .where('providerId', isEqualTo: providerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return ReviewModel.fromMap(doc.data(), doc.id);
          }).toList();
        });
  }

  Stream<List<ReviewModel>> getJobReviews(String jobId) {
    return _firestore
        .collection('reviews')
        .where('jobId', isEqualTo: jobId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs.map((doc) {
            return ReviewModel.fromMap(doc.data(), doc.id);
          }).toList();
        });
  }

  Future<double> getProviderAverageRating(String providerId) async {
    try {
      final reviews = await _firestore
          .collection('reviews')
          .where('providerId', isEqualTo: providerId)
          .get();

      if (reviews.docs.isEmpty) {
        return 0.0;
      }

      double totalRating = 0;
      for (var doc in reviews.docs) {
        totalRating += (doc.data()['rating'] as num?)?.toDouble() ?? 0.0;
      }

      return totalRating / reviews.docs.length;
    } catch (e) {
      throw Exception('Ortalama puan hesaplanamadı: $e');
    }
  }


  Stream<List<Map<String, dynamic>>> getProviderPortfolio(String providerId) {
    return _firestore
        .collection('portfolios')
        .where('providerId', isEqualTo: providerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) => snapshot.docs.map((doc) {
              final data = doc.data();
              return {
                'id': doc.id,
                ...data,
              };
            }).toList());
  }

  Future<String> addPortfolioItem({
    required String providerId,
    required String imageUrl,
    required String title,
    String? description,
    String? category,
  }) async {
    try {
      final docRef = await _firestore.collection('portfolios').add({
        'providerId': providerId,
        'imageUrl': imageUrl,
        'title': title,
        'description': description,
        'category': category,
        'createdAt': FieldValue.serverTimestamp(),
      });
      return docRef.id;
    } catch (e) {
      throw Exception('Portfolyo eklenemedi: $e');
    }
  }

  Future<void> deletePortfolioItem(String itemId) async {
    try {
      await _firestore.collection('portfolios').doc(itemId).delete();
    } catch (e) {
      throw Exception('Portfolyo silinemedi: $e');
    }
  }


  Future<String> createWithdrawalRequest({
    required String providerId,
    required double amount,
    required String iban,
  }) async {
    try {
      final docRef = await _firestore.collection('withdrawal_requests').add({
        'providerId': providerId,
        'amount': amount,
        'iban': iban,
        'status': 'pending',
        'createdAt': FieldValue.serverTimestamp(),
        'processedAt': null,
        'adminNote': null,
      });
      return docRef.id;
    } catch (e) {
      throw Exception('Çekim talebi oluşturulamadı: $e');
    }
  }

  Stream<List<Map<String, dynamic>>> getProviderWithdrawalRequests(String providerId) {
    return _firestore
        .collection('withdrawal_requests')
        .where('providerId', isEqualTo: providerId)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((snapshot) => snapshot.docs.map((doc) {
              final data = doc.data();
              return {
                'id': doc.id,
                ...data,
              };
            }).toList());
  }

  Future<double> getProviderWithdrawableBalance(String providerId) async {
    try {
      final completedJobs = await _firestore
          .collection('jobs')
          .where('providerId', isEqualTo: providerId)
          .where('paymentStage', isEqualTo: 'released')
          .get();

      double totalEarnings = 0;
      for (var doc in completedJobs.docs) {
        final agreedPrice = (doc.data()['agreedPrice'] as num?)?.toDouble() ?? 0;
        totalEarnings += agreedPrice;
      }

      final approvedWithdrawals = await _firestore
          .collection('withdrawal_requests')
          .where('providerId', isEqualTo: providerId)
          .where('status', isEqualTo: 'approved')
          .get();

      double totalWithdrawn = 0;
      for (var doc in approvedWithdrawals.docs) {
        final amount = (doc.data()['amount'] as num?)?.toDouble() ?? 0;
        totalWithdrawn += amount;
      }

      return totalEarnings - totalWithdrawn;
    } catch (e) {
      throw Exception('Bakiye hesaplanamadı: $e');
    }
  }

  Future<int> getProviderCompletedJobsCount(String providerId) async {
    try {
      final snapshot = await _firestore
          .collection('jobs')
          .where('providerId', isEqualTo: providerId)
          .where('paymentStage', isEqualTo: 'released')
          .count()
          .get();
      return snapshot.count ?? 0;
    } catch (e) {
      return 0;
    }
  }


  Future<String> uploadImage({
    required File file,
    required String path,
    Function(double)? onProgress,
  }) async {
    try {
      final ref = _storage.ref().child(path);
      final uploadTask = ref.putFile(file);

      if (onProgress != null) {
        uploadTask.snapshotEvents.listen((event) {
          final progress = event.bytesTransferred / event.totalBytes;
          onProgress(progress);
        });
      }

      final snapshot = await uploadTask;
      return await snapshot.ref.getDownloadURL();
    } catch (e) {
      throw Exception('Resim yüklenemedi: $e');
    }
  }

  Future<List<String>> uploadJobImages({
    required List<File> files,
    required String jobId,
    Function(int current, int total, double progress)? onOverallProgress,
  }) async {
    List<String> urls = [];
    for (int i = 0; i < files.length; i++) {
      final fileName = 'job_${jobId}_${i}_${DateTime.now().millisecondsSinceEpoch}.jpg';
      final url = await uploadImage(
        file: files[i],
        path: 'jobs/$jobId/$fileName',
        onProgress: (progress) {
          if (onOverallProgress != null) {
            onOverallProgress(i + 1, files.length, progress);
          }
        },
      );
      urls.add(url);
    }
    return urls;
  }
}
