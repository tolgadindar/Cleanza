import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/provider_summary_builder.dart';
import 'package:cleanza/models/user_model.dart';

UserModel _provider({
  String? displayName,
  String? primaryCategory,
  int? experienceYears,
  String? serviceCity,
  List<String>? serviceDistricts,
  List<String>? serviceNeighborhoods,
  bool approved = true,
}) {
  return UserModel(
    uid: 'p1',
    email: 'p@test.com',
    userType: 'provider',
    displayName: displayName,
    primaryCategory: primaryCategory,
    experienceYears: experienceYears,
    serviceCity: serviceCity,
    serviceDistricts: serviceDistricts,
    serviceNeighborhoods: serviceNeighborhoods,
    isProvider: true,
    providerStatus: approved ? 'approved' : 'pending_review',
    isProviderApproved: approved,
    createdAt: DateTime(2024),
  );
}

void main() {
  group('ProviderSummaryBuilder', () {
    test('builds full Turkish summary with experience and neighborhood', () {
      final summary = ProviderSummaryBuilder.build(
        _provider(
          displayName: 'Ahmet',
          primaryCategory: 'Elektrik',
          experienceYears: 20,
          serviceCity: 'İzmir',
          serviceDistricts: const ['Konak'],
          serviceNeighborhoods: const ['Murat'],
        ),
      );

      expect(summary, contains('Ahmet Usta'));
      expect(summary, contains('elektrik'));
      expect(summary, contains('20 yıllık'));
      expect(summary, contains('İzmir Konak Murat Mahallesi'));
      expect(summary, contains('hizmet vermektedir'));
      expect(summary, isNot(contains('about')));
    });

    test('falls back when experience is missing', () {
      final summary = ProviderSummaryBuilder.build(
        _provider(
          displayName: 'Ahmet',
          primaryCategory: 'Elektrik',
          serviceCity: 'İzmir',
          serviceDistricts: const ['Konak'],
        ),
      );

      expect(summary, contains('elektrik alanında hizmet veren'));
      expect(summary, contains('İzmir Konak'));
      expect(summary, isNot(contains('yıllık')));
    });

    test('shows city only when district and neighborhood missing', () {
      final summary = ProviderSummaryBuilder.build(
        _provider(
          displayName: 'Mehmet',
          primaryCategory: 'Tesisat',
          serviceCity: 'Ankara',
        ),
      );

      expect(summary, contains('Ankara bölgesinde hizmet vermektedir'));
    });

    test('specialtyTitle uses primary category', () {
      expect(
        ProviderSummaryBuilder.specialtyTitle(
          _provider(primaryCategory: 'Elektrik'),
        ),
        'Elektrik',
      );
    });

    test('locationLine hides neighborhood when missing', () {
      expect(
        ProviderSummaryBuilder.locationLine(
          _provider(serviceCity: 'İzmir', serviceDistricts: const ['Konak']),
        ),
        'İzmir Konak',
      );
    });
  });
}
