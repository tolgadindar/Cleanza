import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/emergency_provider_matcher.dart';
import 'package:cleanza/models/user_model.dart';

UserModel _provider({
  required String uid,
  required String category,
  String serviceCity = 'İzmir',
  List<String> districts = const ['Konak'],
  bool emergency = false,
}) {
  return UserModel(
    uid: uid,
    email: '$uid@test.com',
    userType: 'provider',
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    serviceCategories: [category],
    primaryCategory: category,
    serviceCity: serviceCity,
    serviceDistricts: districts,
    canReceiveEmergencyJobs: emergency,
    providerTier: emergency ? ProviderTier.emergency : ProviderTier.approved,
    createdAt: DateTime(2024),
  );
}

void main() {
  group('EmergencyProviderMatcher', () {
    test('matches category and location', () {
      final matched = EmergencyProviderMatcher.filterMatchingProviders(
        [
          _provider(uid: 'p1', category: 'Elektrik'),
          _provider(uid: 'p2', category: 'Tesisat'),
        ],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(matched.length, 1);
      expect(matched.first.uid, 'p1');
    });

    test('prioritizes emergency-capable providers first', () {
      final matched = EmergencyProviderMatcher.filterMatchingProviders(
        [
          _provider(uid: 'normal', category: 'Elektrik'),
          _provider(uid: 'emergency', category: 'Elektrik', emergency: true),
        ],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(matched.first.uid, 'emergency');
    });

    test('returns empty when category mismatches', () {
      final matched = EmergencyProviderMatcher.filterMatchingProviders(
        [_provider(uid: 'p1', category: 'Tesisat')],
        category: 'Elektrik',
        city: 'İzmir',
        district: 'Konak',
      );

      expect(matched, isEmpty);
    });
  });
}
