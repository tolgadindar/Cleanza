import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';
import 'dart:io';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../models/message_model.dart';
import '../models/review_model.dart';

class FirestoreService {
  final FirebaseFirestore _firestore;
  final FirebaseStorage _storage;

  FirestoreService({
    FirebaseFirestore? firestore,
    FirebaseStorage? storage,
  })  : _firestore = firestore ?? FirebaseFirestore.instance,
        _storage = storage ?? FirebaseStorage.instance;
  static const int _listingLifetimeDays = 15;

  Timestamp _listingCutoffTimestamp() {
    final cutoff = DateTime.now().subtract(const Duration(days: _listingLifetimeDays));
    return Timestamp.fromDate(cutoff);
  }

  // ==================== JOB (İŞ) İŞLEMLERİ ====================

  // Yeni iş oluştur
  Future<String> createJob(JobCard job) async {
    try {
      final docRef = await _firestore.collection('jobs').add(job.toMap());
      // ID'yi güncelle
      await docRef.update({'id': docRef.id});
      return docRef.id;
    } catch (e) {
      throw Exception('İş oluşturulamadı: $e');
    }
  }

  /// Admin/Call-Center override ile iş oluştur (admin adına)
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

  // İş detayını getir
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

  // Tüm işleri getir (müşteri için - kendi işleri)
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

  // Bekleyen işleri getir (usta için - henüz teklif verilmemiş)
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

  // Kategoriye göre işleri getir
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

  // Acil işleri getir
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

  // Usta'nın aldığı işleri getir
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

  // İş güncelle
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

  // İş sil
  Future<void> deleteJob(String jobId) async {
    try {
      await _firestore.collection('jobs').doc(jobId).delete();
    } catch (e) {
      throw Exception('İş silinemedi: $e');
    }
  }

  // Usta işe teklif verdiğinde (providerId ekle, status güncelle)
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

  // İş durumunu güncelle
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

  // Ödeme alındığında durum ve ödeme statüsünü güncelle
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

  // Ödeme aşamasını güncelle (örn: inProgress, releaseable, released, dispute)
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

  // Usta işi tamamladığında müşterinin onayına aç
  Future<void> markWorkFinished(String jobId) async {
    await updatePaymentStage(
      jobId: jobId,
      stage: PaymentStage.releaseable,
      status: JobStatus.completed,
      paymentStatus: PaymentStatus.odemeAlindi,
    );
  }

  // Fiziki keşif talebi (usta tarafından)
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

  // Müşteri ödemeyi serbest bıraktığında
  Future<void> releasePayment(String jobId) async {
    try {
      await FirebaseFunctions.instance.httpsCallable('approvePayment').call({
        'jobId': jobId,
      });
      // Not: Durum güncellemelerini Cloud Function yapar, ama local cache için invalidate gerekebilir.
      // Ekranda stream dinlediği için otomatik güncellenir.
    } catch (e) {
      throw Exception('Ödeme serbest bırakılamadı: $e');
    }
  }

  // Müşteri itiraz ettiğinde / fiziki keşif talebi
  Future<void> openDispute(String jobId) async {
    await updatePaymentStage(
      jobId: jobId,
      stage: PaymentStage.dispute,
      status: JobStatus.active,
      paymentStatus: PaymentStatus.odemeAlindi,
    );
  }

  // ==================== USER (KULLANICI) İŞLEMLERİ ====================

  // Kullanıcı bilgilerini güncelle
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

  // Kullanıcı bilgilerini getir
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

  // Kullanıcı bilgilerini dinle (real-time)
  Stream<UserModel?> getUserStream(String uid) {
    return _firestore.collection('users').doc(uid).snapshots().map((doc) {
      if (doc.exists) {
        return UserModel.fromMap(doc.data()!);
      }
      return null;
    });
  }

  // Tüm ustaları getir
  Stream<List<UserModel>> getAllProviders() {
    return _firestore
        .collection('users')
        .where('userType', isEqualTo: 'provider')
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => UserModel.fromMap(doc.data()))
              .toList();
        });
  }

  // Kategoriye göre ustaları getir
  Stream<List<UserModel>> getProvidersByCategory(String category) {
    return _firestore
        .collection('users')
        .where('userType', isEqualTo: 'provider')
        .where('serviceCategories', arrayContains: category)
        .snapshots()
        .map((snapshot) {
          return snapshot.docs
              .map((doc) => UserModel.fromMap(doc.data()))
              .toList();
        });
  }

  // Yakındaki ustaları getir (basit implementasyon - il/ilçe bazlı)
  Future<List<UserModel>> getNearbyProviders(
    String? city,
    String? district,
  ) async {
    try {
      Query query = _firestore
          .collection('users')
          .where('userType', isEqualTo: 'provider');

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
          .toList();

      // Şehir/ilçe bazlı filtreleme
      if (city != null && city.isNotEmpty) {
        return providers.where((provider) {
          // serviceAreas içinde city var mı kontrol et
          if (provider.serviceAreas != null &&
              provider.serviceAreas!.isNotEmpty) {
            return provider.serviceAreas!.any(
              (area) =>
                  area.toLowerCase().contains(city.toLowerCase()) ||
                  (district != null &&
                      area.toLowerCase().contains(district.toLowerCase())),
            );
          }
          return true; // serviceAreas yoksa tüm ustaları göster
        }).toList();
      }

      return providers;
    } catch (e) {
      throw Exception('Yakındaki ustalar alınamadı: $e');
    }
  }

  // Usta puanını güncelle
  Future<void> updateProviderRating(String providerId, double newRating) async {
    try {
      final userDoc = await _firestore
          .collection('users')
          .doc(providerId)
          .get();
      if (userDoc.exists) {
        final currentRating = (userDoc.data()?['rating'] ?? 0.0) as double;
        final totalJobs = (userDoc.data()?['totalJobs'] ?? 0) as int;

        // Ortalama puanı hesapla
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

  // ==================== CATEGORIES (KATEGORİLER) İŞLEMLERİ ====================

  // Tüm kategorileri getir (Admin paneli ile ortak 'serviceTypes' koleksiyonundan)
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
          
          // İsme göre sırala
          categories.sort((a, b) => (a['name'] as String? ?? '').compareTo(b['name'] as String? ?? ''));
          
          // Firestore boşsa fallback hardcoded kategoriler döndür
          if (categories.isEmpty) {
            return _getDefaultCategories();
          }
          
          return categories;
        })
        .handleError((error) {
          // Hata durumunda da fallback kategoriler döndür
          debugPrint('Kategori yükleme hatası, fallback kullanılıyor: $error');
          return _getDefaultCategories();
        });
  }

  // Fallback kategoriler (Firestore boş olduğunda kullanılır)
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


  // Hizmet türleri (kategori > iş türü > detay) - admin panelinden yönetilir
  // getAllCategories ile aynı işi yapıyor artık, ama admin tarafındaki isimlendirmeyle uyumlu kalsın diye bırakabiliriz
  Stream<List<Map<String, dynamic>>> getServiceTypes() {
    return getAllCategories();
  }

  // Veritabanını mevcut hardcoded verilerle besle (Eğer boşsa)
  Future<void> seedServiceTypes() async {
    final snapshot = await _firestore.collection('serviceTypes').limit(1).get();
    if (snapshot.docs.isNotEmpty) return; // Zaten veri var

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
      
      // Admin panel formatına uygun structure
      final data = {
        'name': cat,
        'active': true,
        'unitPrice': 0, // Varsayılan
        'extraPerRoom': 0, // Varsayılan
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

  // Keşif Formunu Getir (Dynamic Discovery Form)
  Future<Map<String, dynamic>?> getDiscoveryForm(String categoryId) async {
    try {
      final doc = await _firestore.collection('discovery_forms').doc(categoryId).get();
      if (doc.exists) {
        return doc.data();
      }
      return null;
    } catch (e) {
      // Hata durumunda null dönülebilir veya loglanabilir
      return null;
    }
  }

  // ==================== LEGAL DOCS (SÖZLEŞME/FAQ) ====================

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

  // ==================== OFFER (TEKLİF) İŞLEMLERİ ====================
  // (İsteğe bağlı - daha sonra ayrı bir model/service olarak da eklenebilir)

  // Usta işe teklif verir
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
        'status': 'pending', // pending, accepted, rejected
        'createdAt': DateTime.now(),
      });
    } catch (e) {
      throw Exception('Teklif gönderilemedi: $e');
    }
  }

  // Bir iş için teklifleri getir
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

  // Usta'nın verdiği teklifleri getir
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

  // Teklif kabul et: seçilen teklif accepted, iş aktif ve providerId atanır, diğer teklifler rejected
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

      // İşi güncelle: provider ataması ve status aktif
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

  // ==================== MESSAGES (MESAJLAŞMA) İŞLEMLERİ ====================

  // Mesaj gönder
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

      // Chat metadata güncelle (son mesaj bilgisi için)
      // participantNames map'i ile her kullanıcının ismini sakla
      final Map<String, dynamic> chatUpdate = {
        'participants': [senderId, receiverId],
        'lastMessage': text,
        'lastMessageTime': FieldValue.serverTimestamp(),
        'lastMessageSenderId': senderId,
        'jobId': jobId,
        'updatedAt': FieldValue.serverTimestamp(),
      };

      // Kullanıcı isimlerini kaydet (varsa)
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

  // ==================== JOB LOCATION (USTA KONUMU) ====================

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

  // Bir sohbetin mesajlarını getir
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

  // Kullanıcının tüm sohbetlerini getir (chat listesi için)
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
            
            // participantNames map'inden diğer kullanıcının ismini al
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

  // Mesajları okundu olarak işaretle
  Future<void> markMessagesAsRead(String userId1, String userId2) async {
    try {
      final chatId = MessageModel.generateChatId(userId1, userId2);
      final currentUserId = userId1; // Şu anki kullanıcı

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

  // Okunmamış mesaj sayısını getir
  Stream<int> getUnreadMessageCount(String userId) {
    return _firestore
        .collection('messages')
        .where('receiverId', isEqualTo: userId)
        .where('isRead', isEqualTo: false)
        .snapshots()
        .map((snapshot) => snapshot.docs.length);
  }

  // ==================== REVIEWS (YORUMLAR) İŞLEMLERİ ====================

  // Yorum oluştur
  Future<void> createReview(ReviewModel review) async {
    try {
      await _firestore.collection('reviews').add(review.toMap());
    } catch (e) {
      throw Exception('Yorum oluşturulamadı: $e');
    }
  }

  // Usta için yorumları getir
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

  // İş için yorumları getir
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

  // Usta için ortalama puan hesapla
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

  // ==================== PORTFOLIO ====================
  
  /// Usta portfolyosunu getir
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

  /// Portfolyo öğesi ekle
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

  /// Portfolyo öğesi sil
  Future<void> deletePortfolioItem(String itemId) async {
    try {
      await _firestore.collection('portfolios').doc(itemId).delete();
    } catch (e) {
      throw Exception('Portfolyo silinemedi: $e');
    }
  }

  // ==================== WITHDRAWAL REQUESTS ====================

  /// Para çekim talebi oluştur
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

  /// Ustanın çekim taleplerini getir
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

  /// Ustanın toplam çekilebilir bakiyesini hesapla (tamamlanmış işlerden)
  Future<double> getProviderWithdrawableBalance(String providerId) async {
    try {
      // Tamamlanmış işlerden toplam kazanç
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

      // Onaylanan çekim taleplerinin toplamını düş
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

  /// Ustanın tamamlanan iş sayısını getir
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

  // ==================== STORAGE (DOSYA/RESİM) İŞLEMLERİ ====================

  /// Tek bir resim yükle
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

  /// Bir iş için birden fazla resim yükle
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
