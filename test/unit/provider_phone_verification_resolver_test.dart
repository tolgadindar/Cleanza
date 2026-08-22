import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/auth/provider_phone_verification_resolver.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/services/firestore_service.dart';
import 'package:mocktail/mocktail.dart';
import 'package:firebase_storage/firebase_storage.dart';

class MockFirebaseStorage extends Mock implements FirebaseStorage {}

void main() {
  group('ProviderPhoneVerificationResolver.evaluate', () {
    test('verified user doc => verified without modal gate', () {
      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'p1',
        userDoc: {'phoneVerified': true, 'phoneNumber': '+905441995035'},
      );

      expect(result.isVerified, isTrue);
      expect(result.phoneE164, '+905441995035');
    });

    test(
      'seeded test account with phoneVerified bypasses reverification gate',
      () {
        final result = ProviderPhoneVerificationResolver.evaluate(
          uid: 'test-customer',
          userDoc: {
            'isTestAccount': true,
            'phoneVerified': true,
            'phoneNumber': '+905550000101',
            'createdFor': 'cleanza_simple_test',
          },
          candidatePhone: '+905550000199',
        );

        expect(result.isVerified, isTrue);
        expect(result.phoneE164, '+905550000101');
        expect(result.shouldSync, isFalse);
      },
    );

    test('test account without phoneVerified uses normal rules', () {
      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'test-customer',
        userDoc: {
          'isTestAccount': true,
          'phoneVerified': false,
          'phoneNumber': '+905550000101',
        },
      );

      expect(result.isVerified, isFalse);
    });

    test('verified provider doc => verified', () {
      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'p1',
        providerDoc: {
          'phoneVerified': true,
          'phoneNumberE164': '+905441995035',
        },
      );

      expect(result.isVerified, isTrue);
    });

    test('phoneVerifiedAt on user doc => verified', () {
      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'p1',
        userDoc: {
          'phoneVerifiedAt': Timestamp.fromDate(DateTime(2024, 1, 1)),
          'phoneNumber': '+905441995035',
        },
      );

      expect(result.isVerified, isTrue);
    });

    test('FirebaseAuth phone exists => verified', () {
      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'p1',
        authPhone: '+905441995035',
      );

      expect(result.isVerified, isTrue);
    });

    test('provider phone matches auth phone => verified', () {
      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'p1',
        authPhone: '+905441995035',
        userDoc: {'phoneNumber': '05441995035'},
      );

      expect(result.isVerified, isTrue);
    });

    test('unverified provider => not verified', () {
      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'p1',
        userDoc: {'phoneNumber': '+905441995035', 'phoneVerified': false},
      );

      expect(result.isVerified, isFalse);
    });

    test('phone number change requires verification again', () {
      expect(
        ProviderPhoneVerificationResolver.requiresReverificationForPhoneChange(
          isCurrentlyVerified: true,
          storedVerifiedPhone: '+905441995035',
          candidatePhone: '05449998877',
        ),
        isTrue,
      );

      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'p1',
        userDoc: {'phoneVerified': true, 'phoneNumber': '+905441995035'},
        candidatePhone: '+905449998877',
      );

      expect(result.isVerified, isFalse);
    });

    test(
      'stale FirebaseAuth phoneNumber from pre-Netgsm era must not force reverification (regression: live OfferSubmit infinite OTP loop)',
      () {
        // Reproduces the exact production log: userDocVerified=true,
        // providerDocVerified=true, but a leftover authPhone from before the
        // Netgsm OTP migration differed from the Firestore-verified number,
        // so _pickVerifiedPhone picked the stale authPhone and the
        // "phone changed" guard incorrectly wiped verified back to false —
        // trapping a correctly-verified provider in an endless OTP modal.
        final result = ProviderPhoneVerificationResolver.evaluate(
          uid: 'p1',
          authPhone: '+905441082913', // stale, pre-Netgsm FirebaseAuth phone
          userDoc: {
            'phoneVerified': true,
            'phoneNumberE164': '+905383280639', // Netgsm-verified number
          },
          providerDoc: {
            'phoneVerified': true,
            'phoneNumberE164': '+905383280639',
          },
          candidatePhone: '+905383280639',
        );

        expect(result.isVerified, isTrue);
        expect(result.phoneE164, '+905383280639');
      },
    );

    test('same phone after verification => stays verified', () {
      final result = ProviderPhoneVerificationResolver.evaluate(
        uid: 'p1',
        userDoc: {'phoneVerified': true, 'phoneNumber': '+905441995035'},
        candidatePhone: '05441995035',
      );

      expect(result.isVerified, isTrue);
    });
  });

  group('ProviderPhoneVerificationResolver sync', () {
    late FakeFirebaseFirestore fakeFirestore;
    late FirestoreService firestoreService;

    setUp(() {
      fakeFirestore = FakeFirebaseFirestore();
      firestoreService = FirestoreService(
        firestore: fakeFirestore,
        storage: MockFirebaseStorage(),
      );
    });

    test('after successful verification fields persist to users doc', () async {
      await firestoreService.syncPhoneVerificationFields(
        uid: 'p1',
        phoneNumberE164: '+905441995035',
      );

      final userDoc = await fakeFirestore.collection('users').doc('p1').get();

      expect(userDoc.data()?['phoneVerified'], isTrue);
      expect(userDoc.data()?['phoneNumberE164'], '+905441995035');
    });

    test(
      'client sync never writes backend-managed providers collection',
      () async {
        await fakeFirestore.collection('users').doc('p1').set({
          'uid': 'p1',
          'isProvider': true,
        });

        await firestoreService.syncPhoneVerificationFields(
          uid: 'p1',
          phoneNumberE164: '+905441995035',
        );

        final providerDoc = await fakeFirestore
            .collection('providers')
            .doc('p1')
            .get();

        expect(providerDoc.exists, isFalse);
      },
    );

    test('resolver syncs missing user flags when auth phone exists', () async {
      await fakeFirestore.collection('users').doc('p1').set({
        'uid': 'p1',
        'phoneNumber': '+905441995035',
      });

      final resolver = ProviderPhoneVerificationResolver(firestoreService);
      final verified = await resolver.isPhoneVerified(
        uid: 'p1',
        authPhone: '+905441995035',
      );

      expect(verified, isTrue);

      final userDoc = await fakeFirestore.collection('users').doc('p1').get();
      expect(userDoc.data()?['phoneVerified'], isTrue);
      expect(userDoc.data()?['phoneVerifiedAt'], isNotNull);
    });

    test('second offer after verification stays verified', () async {
      await fakeFirestore.collection('users').doc('p1').set({
        'uid': 'p1',
        'phoneVerified': true,
        'phoneNumber': '+905441995035',
        'phoneVerifiedAt': Timestamp.fromDate(DateTime(2024, 6, 1)),
      });

      final resolver = ProviderPhoneVerificationResolver(firestoreService);

      expect(
        await resolver.isPhoneVerified(uid: 'p1', authPhone: '+905441995035'),
        isTrue,
      );
      expect(
        await resolver.isPhoneVerified(uid: 'p1', authPhone: '+905441995035'),
        isTrue,
      );
    });
  });

  group('offer gate decision', () {
    UserModel verifiedProvider() {
      return UserModel(
        uid: 'p1',
        email: 'p@test.com',
        userType: 'provider',
        phoneNumber: '+905441995035',
        phoneVerified: true,
        phoneVerifiedAt: DateTime(2024),
        createdAt: DateTime(2024),
      );
    }

    test('verified cached user => resolver true (no modal)', () async {
      final fakeFirestore = FakeFirebaseFirestore();
      final firestoreService = FirestoreService(
        firestore: fakeFirestore,
        storage: MockFirebaseStorage(),
      );
      await fakeFirestore
          .collection('users')
          .doc('p1')
          .set(verifiedProvider().toMap());

      final resolver = ProviderPhoneVerificationResolver(firestoreService);
      final verified = await resolver.isPhoneVerified(
        uid: 'p1',
        cachedUser: verifiedProvider(),
      );

      expect(verified, isTrue);
    });
  });
}
