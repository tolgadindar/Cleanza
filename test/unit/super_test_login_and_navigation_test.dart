import 'package:cleanza/core/auth/auth_error_mapper.dart';
import 'package:cleanza/core/maps/navigation_route_builder.dart';
import 'package:cleanza/core/marketplace/address_visibility_policy.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/super_test/super_test_login_diagnostics.dart';
import 'package:cleanza/core/super_test/super_test_persona.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/core/workspace/canonical_workspace.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/widgets/marketplace/authorized_address_navigation_card.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job({
  required String status,
  required PaymentStatus payment,
  String? accepted,
  Map<String, double>? coordinates,
}) {
  return JobCard(
    id: 'job-1',
    customerId: 'cust-1',
    title: 'Test',
    description: 'desc',
    category: 'bahce',
    location: 'Alsancak, Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    fullAddress: 'Alsancak Mah. 1 Sk. No:2',
    addressNote: 'Kapı kodu 12',
    firestoreStatus: status,
    paymentStatus: payment,
    acceptedProviderId: accepted,
    coordinates: coordinates,
    createdAt: DateTime(2026, 1, 1),
  );
}

void main() {
  group('AuthErrorMapper', () {
    test('maps invalid-credential', () {
      expect(
        AuthErrorMapper.mapAuthCode('invalid-credential', null),
        contains('E-posta veya şifre'),
      );
    });

    test('maps user-disabled', () {
      expect(
        AuthErrorMapper.mapAuthCode('user-disabled', null),
        contains('devre dışı'),
      );
    });

    test('maps user-not-found', () {
      expect(
        AuthErrorMapper.mapAuthCode('user-not-found', null),
        contains('bulunamadı'),
      );
    });

    test('unwraps PlatformException auth codes', () {
      final mapped = AuthErrorMapper.map(
        PlatformException(
          code: 'invalid-credential',
          message: 'auth/invalid-credential',
        ),
      );
      expect(mapped, contains('E-posta veya şifre'));
    });

    test('unwraps FirebaseAuthException', () {
      final mapped = AuthErrorMapper.map(
        FirebaseAuthException(code: 'network-request-failed'),
      );
      expect(mapped, contains('Bağlantı'));
    });
  });

  group('SuperTestLoginDiagnostics.personaForPublicEntry', () {
    test('provider entry upgrades stored customer persona', () {
      expect(
        SuperTestLoginDiagnostics.personaForPublicEntry(
          intended: CanonicalWorkspace.provider,
          storedPersonaRaw: 'customer',
        ).storageValue,
        'provider_normal',
      );
    });

    test('provider entry keeps discovery persona', () {
      expect(
        SuperTestLoginDiagnostics.personaForPublicEntry(
          intended: CanonicalWorkspace.provider,
          storedPersonaRaw: 'discovery_operator',
        ).storageValue,
        'discovery_operator',
      );
    });

    test('corporate entry resolves corporate requester', () {
      expect(
        SuperTestLoginDiagnostics.personaForPublicEntry(
          intended: CanonicalWorkspace.corporate,
          storedPersonaRaw: 'provider_normal',
        ).storageValue,
        'corporate_requester',
      );
    });

    test('customer entry resolves customer', () {
      expect(
        SuperTestLoginDiagnostics.personaForPublicEntry(
          intended: CanonicalWorkspace.customer,
          storedPersonaRaw: 'provider_normal',
        ).storageValue,
        'customer',
      );
    });
  });

  group('NavigationRouteBuilder', () {
    test('google maps uses exact coordinates', () {
      final uri = NavigationRouteBuilder.googleMapsDirections(
        latitude: 38.419200,
        longitude: 27.128700,
      );
      expect(uri.host, 'www.google.com');
      expect(uri.path, '/maps/dir/');
      expect(uri.queryParameters['destination'], '38.419200,27.128700');
      expect(uri.queryParameters['travelmode'], 'driving');
    });

    test('yandex uses rtext destination with current-location origin', () {
      final uri = NavigationRouteBuilder.yandexMapsRoute(
        latitude: 38.419200,
        longitude: 27.128700,
      );
      expect(uri.host, 'yandex.com');
      expect(uri.queryParameters['rtext'], '~38.419200,27.128700');
      expect(uri.queryParameters['rtt'], 'auto');
    });

    test('falls back to encoded address when coords missing', () {
      final google = NavigationRouteBuilder.googleMapsDirections(
        address: 'Alsancak Mah. 123 Sk. No:4 İzmir',
      );
      expect(google.queryParameters['destination'], contains('Alsancak'));

      final yandex = NavigationRouteBuilder.yandexMapsRoute(
        address: 'Alsancak Mah. 123 Sk. No:4 İzmir',
      );
      expect(yandex.queryParameters['text'], contains('Alsancak'));
    });

    test('throws when destination missing', () {
      expect(
        () => NavigationRouteBuilder.googleMapsDirections(),
        throwsA(isA<StateError>()),
      );
    });
  });

  group('AddressVisibilityPolicy navigation gate', () {
    test('masks before selection', () {
      final j = _job(
        status: JobStatusValue.waitingOffers,
        payment: PaymentStatus.pending,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(j, viewerUid: 'prov-1'),
        isFalse,
      );
      expect(
        AddressVisibilityPolicy.approximateLocationText(j),
        contains('Alsancak'),
      );
      expect(
        AddressVisibilityPolicy.approximateLocationText(j),
        isNot(contains('1 Sk')),
      );
    });

    test('selected paid provider can see full address and coords policy', () {
      final j = _job(
        status: JobStatusValue.paymentReceived,
        payment: PaymentStatus.mockPaid,
        accepted: 'prov-1',
        coordinates: {'lat': 38.4, 'lng': 27.1},
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(j, viewerUid: 'prov-1'),
        isTrue,
      );
      expect(
        AddressVisibilityPolicy.canViewExactCoordinates(
          j,
          viewerUid: 'prov-1',
        ),
        isTrue,
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(j, viewerUid: 'other'),
        isFalse,
      );
    });

    test('competing provider denied', () {
      final j = _job(
        status: JobStatusValue.paymentReceived,
        payment: PaymentStatus.mockPaid,
        accepted: 'prov-1',
      );
      expect(
        AddressVisibilityPolicy.canViewFullAddress(j, viewerUid: 'prov-2'),
        isFalse,
      );
    });
  });

  group('AuthorizedAddressNavigationCard', () {
    testWidgets('shows Google and Yandex when authorized', (tester) async {
      final job = _job(
        status: JobStatusValue.paymentReceived,
        payment: PaymentStatus.mockPaid,
        accepted: 'prov-1',
        coordinates: {'lat': 38.4, 'lng': 27.1},
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(
            colorScheme: ColorScheme.fromSeed(
              seedColor: AppTheme.accentMustard,
            ),
          ),
          home: Scaffold(
            body: AuthorizedAddressNavigationCard(
              job: job,
              viewerUid: 'prov-1',
              showNavigationActions: true,
            ),
          ),
        ),
      );

      expect(find.text('Google Haritalar'), findsOneWidget);
      expect(find.text('Yandex Navigasyon'), findsOneWidget);
      expect(find.text('Servis Adresi'), findsOneWidget);
    });

    testWidgets('hides nav buttons and full street before selection', (
      tester,
    ) async {
      final job = _job(
        status: JobStatusValue.waitingOffers,
        payment: PaymentStatus.pending,
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: AuthorizedAddressNavigationCard(
              job: job,
              viewerUid: 'prov-1',
              showNavigationActions: true,
            ),
          ),
        ),
      );

      expect(find.text('Google Haritalar'), findsNothing);
      expect(find.text('Yandex Navigasyon'), findsNothing);
      expect(find.text('Servis Adresi'), findsOneWidget);
      expect(
        find.text(AddressVisibilityPolicy.providerLockedAddressText),
        findsOneWidget,
      );
    });
  });
}
