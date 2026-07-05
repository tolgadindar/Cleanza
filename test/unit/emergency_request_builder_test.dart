import 'package:firebase_core/firebase_core.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/emergency_request_builder.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/models/user_model.dart';

UserModel _customer({
  String? city,
  String? district,
  String? address,
}) {
  return UserModel(
    uid: 'customer-1',
    email: 'customer@test.com',
    userType: 'customer',
    city: city,
    district: district,
    address: address,
    createdAt: DateTime(2024),
  );
}

void main() {
  group('EmergencyRequestBuilder', () {
    test('builds payload without budget field', () {
      final location = EmergencyRequestBuilder.resolveLocation(
        user: _customer(city: 'İzmir', district: 'Konak'),
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Alsancak',
        fullAddress: 'Atatürk Cad. No:12 Konak İzmir',
      );

      final payload = EmergencyRequestBuilder.buildFirestorePayload(
        jobId: 'job-emergency-1',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        category: 'Elektrik',
        description: 'Acil elektrik arızası var.',
        location: location,
      );

      expect(payload.containsKey('budgetMin'), isFalse);
      expect(payload.containsKey('budgetMax'), isFalse);
      expect(payload.containsKey('budget'), isFalse);
      expect(payload['status'], JobLifecycleStatus.waitingOffers);
      expect(payload['urgency'], 'emergency');
      expect(payload['isEmergency'], true);
      expect(payload['addressLocked'], true);
      expect(payload['fullAddressHidden'], true);
      expect(payload['paymentStatus'], 'odemeAlinmadi');
    });

    test('customerId in payload equals current auth uid when validated', () {
      final payload = EmergencyRequestBuilder.buildFirestorePayload(
        jobId: 'job-emergency-2',
        customerId: 'auth-uid-42',
        customerName: 'Müşteri',
        category: 'Su Tesisatı',
        description: 'Su kaçağı acil müdahale.',
        location: EmergencyRequestBuilder.resolveLocation(
          user: _customer(city: 'İzmir', district: 'Bornova'),
        ),
      );

      expect(payload['customerId'], 'auth-uid-42');
    });

    test('permission-denied maps to Turkish user message', () {
      final message = EmergencyRequestBuilder.userMessageForError(
        FirebaseException(
          plugin: 'cloud_firestore',
          code: 'permission-denied',
          message: 'Missing or insufficient permissions.',
        ),
      );

      expect(
        message,
        'Talep oluşturulamadı. Lütfen tekrar deneyin.',
      );
    });

    test('resolveLocation uses profile city and district', () {
      final location = EmergencyRequestBuilder.resolveLocation(
        user: _customer(city: 'Ankara', district: 'Çankaya', address: 'Adres'),
        city: 'Ankara',
        district: 'Çankaya',
        neighborhood: 'Kocatepe',
        fullAddress: 'Adres detay',
      );

      expect(location.city, 'Ankara');
      expect(location.district, 'Çankaya');
      expect(location.neighborhood, 'Kocatepe');
      expect(location.privateLocation, 'Adres detay');
    });

    test('resolveLocation falls back when map unavailable', () {
      final location = EmergencyRequestBuilder.resolveLocation(
        user: _customer(city: 'İzmir', district: 'Konak'),
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Alsancak',
        fullAddress: 'Atatürk Cad. No:12',
      );

      expect(location.coordinates, isNull);
      expect(location.publicLocationText, contains('Alsancak'));
    });

    test('validateCreateInput rejects short description', () {
      final error = EmergencyRequestBuilder.validateCreateInput(
        uid: 'uid-1',
        category: 'Elektrik',
        description: 'kısa',
        location: EmergencyRequestBuilder.resolveLocation(
          user: _customer(city: 'İzmir', district: 'Konak'),
        ),
      );

      expect(error, isNotNull);
    });

    test('validateCreateInput rejects non-emergency category', () {
      final error = EmergencyRequestBuilder.validateCreateInput(
        uid: 'uid-1',
        category: 'Boya Badana',
        description: 'Acil boya ihtiyacı var.',
        location: EmergencyRequestBuilder.resolveLocation(
          user: _customer(city: 'İzmir', district: 'Konak'),
        ),
      );

      expect(error, isNotNull);
      expect(error, contains('acil iş'));
    });

    test('validateCreateInput accepts emergency category', () {
      final error = EmergencyRequestBuilder.validateCreateInput(
        uid: 'uid-1',
        category: 'Elektrik',
        description: 'Acil elektrik arızası var.',
        location: EmergencyRequestBuilder.resolveLocation(
          user: _customer(city: 'İzmir', district: 'Konak'),
          city: 'İzmir',
          district: 'Konak',
          neighborhood: 'Alsancak',
          fullAddress: 'Atatürk Cad. No:12',
        ),
      );

      expect(error, isNull);
    });

    test('notification payload includes emergency fields', () {
      final payload = EmergencyRequestBuilder.buildNotificationPayload(
        jobId: 'job-1',
        customerId: 'customer-1',
        category: 'Elektrik',
        providerId: 'provider-1',
        city: 'İzmir',
        district: 'Konak',
        categoryMatch: true,
        relevanceScore: 12,
        description: 'Acil arıza',
      );

      expect(payload['type'], 'emergency_request');
      expect(payload['read'], false);
      expect(payload['title'], 'Acil iş talebi');
      expect(payload['message'], 'Bölgenizde acil bir iş talebi var.');
      expect(payload['isEmergency'], true);
      expect(payload['categoryMatch'], true);
      expect(payload['jobId'], 'job-1');
    });
    test('builds payload with media on initial create', () {
      final location = EmergencyRequestBuilder.resolveLocation(
        user: _customer(city: 'İzmir', district: 'Konak'),
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Alsancak',
        fullAddress: 'Atatürk Cad. No:12 Konak İzmir',
      );

      final payload = EmergencyRequestBuilder.buildFirestorePayload(
        jobId: 'job-emergency-media',
        customerId: 'customer-1',
        customerName: 'Müşteri',
        category: 'Elektrik',
        description: 'Acil elektrik arızası var.',
        location: location,
        media: const [
          {'url': 'https://example.com/photo.jpg', 'type': 'image'},
        ],
      );

      expect(payload['media'], isNotEmpty);
      expect(payload['hasMedia'], isTrue);
      expect(payload['mediaCount'], 1);
    });

    test('resolveLocation does not crash without coordinates', () {
      final location = EmergencyRequestBuilder.resolveLocation(user: null);
      expect(location.city, 'Belirtilmedi');
      expect(location.publicLocationText, isNotEmpty);
    });
  });
}
