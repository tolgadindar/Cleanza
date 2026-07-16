import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/emergency_provider_matcher.dart';
import 'package:cleanza/models/user_model.dart';

UserModel _provider({
  required String uid,
  required String category,
  String serviceCity = 'İzmir',
  List<String> districts = const ['Konak'],
  bool emergency = true,
  bool canReceiveJobs = true,
  String providerStatus = 'approved',
}) {
  return UserModel(
    uid: uid,
    email: '$uid@test.com',
    userType: 'provider',
    isProvider: true,
    providerStatus: providerStatus,
    isProviderApproved: true,
    canReceiveJobs: canReceiveJobs,
    canSubmitOffers: true,
    serviceCategories: [category],
    primaryCategory: category,
    serviceCity: serviceCity,
    serviceDistricts: districts,
    canReceiveEmergencyJobs: emergency,
    canHandleEmergency: emergency,
    providerTier: emergency ? ProviderTier.emergency : ProviderTier.approved,
    createdAt: DateTime(2024),
  );
}

void main() {
  group('EmergencyProviderMatcher', () {
    test('includes category-matching providers in area', () {
      final targets = EmergencyProviderMatcher.selectEmergencyTargets(
        [
          _provider(uid: 'p1', category: 'Elektrik'),
          _provider(uid: 'p2', category: 'Tesisat'),
        ],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(targets.any((target) => target.provider.uid == 'p1'), isTrue);
      expect(targets.firstWhere((t) => t.provider.uid == 'p1').categoryMatch, isTrue);
    });

    test('includes non-category providers in same area for emergency', () {
      final targets = EmergencyProviderMatcher.selectEmergencyTargets(
        [
          _provider(uid: 'p1', category: 'Elektrik'),
          _provider(uid: 'p2', category: 'Tesisat'),
        ],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(targets.length, 2);
      expect(targets.any((target) => target.provider.uid == 'p2'), isTrue);
      expect(targets.firstWhere((t) => t.provider.uid == 'p2').categoryMatch, isFalse);
    });

    test('prioritizes category-matching providers first', () {
      final targets = EmergencyProviderMatcher.selectEmergencyTargets(
        [
          _provider(uid: 'other', category: 'Tesisat'),
          _provider(uid: 'match', category: 'Elektrik'),
        ],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(targets.first.provider.uid, 'match');
      expect(targets.first.categoryMatch, isTrue);
    });

    test('prioritizes emergency-capable providers within category matches', () {
      final targets = EmergencyProviderMatcher.selectEmergencyTargets(
        [
          _provider(uid: 'normal', category: 'Elektrik', emergency: false),
          _provider(uid: 'emergency', category: 'Elektrik', emergency: true),
        ],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(targets.first.provider.uid, 'emergency');
    });

    test('excludes suspended providers', () {
      final targets = EmergencyProviderMatcher.selectEmergencyTargets(
        [
          _provider(uid: 'suspended', category: 'Elektrik', providerStatus: 'suspended'),
        ],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(targets, isEmpty);
    });

    test('falls back to eligible providers when location mismatches', () {
      final targets = EmergencyProviderMatcher.selectEmergencyTargets(
        [_provider(uid: 'p1', category: 'Elektrik', districts: ['Bornova'])],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(targets.length, 1);
      expect(targets.first.provider.uid, 'p1');
    });

    test('falls back to all approved active emergency providers when area is empty', () {
      final targets = EmergencyProviderMatcher.selectEmergencyTargets(
        [
          _provider(uid: 'area', category: 'Tesisat', districts: ['Bornova']),
          _provider(uid: 'remote', category: 'Elektrik', districts: ['Ankara']),
        ],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(targets.length, 2);
      expect(targets.any((target) => target.provider.uid == 'area'), isTrue);
      expect(targets.any((target) => target.provider.uid == 'remote'), isTrue);
    });
  });
}
