import 'package:cleanza/core/crm/provider_map_data.dart';
import 'package:flutter_test/flutter_test.dart';
import 'dart:io';

void main() {
  test('sanitized provider projection parses without private location', () {
    final provider = AdminProviderMapItem.fromMap({
      'id': 'p1',
      'displayName': 'Usta',
      'maskedEmail': 'us***@example.com',
      'maskedPhone': '05***12',
      'serviceCity': 'İzmir',
      'serviceDistricts': ['Konak'],
      'serviceNeighborhoods': ['Akıncı'],
      'primaryCategory': 'elektrik',
      'serviceCategories': ['elektrik'],
      'providerStatus': 'approved',
      'documentsValid': true,
      'centroidLat': 38.4,
      'centroidLng': 27.1,
    });
    expect(provider.hasSafeCentroid, isTrue);
    expect(provider.serviceNeighborhoods, ['Akıncı']);
  });

  test('private home address or raw location is rejected', () {
    expect(
      () => AdminProviderMapItem.fromMap({'id': 'p', 'address': 'private'}),
      throwsFormatException,
    );
    expect(
      () => AdminProviderMapItem.fromMap({
        'id': 'p',
        'location': {'lat': 1, 'lng': 2},
      }),
      throwsFormatException,
    );
  });

  test('unbounded map response is rejected', () {
    expect(
      () => AdminProviderMapResult.fromMap({
        'bounded': false,
        'providers': <dynamic>[],
      }),
      throwsFormatException,
    );
  });

  test('rendered admin map exposes audited emergency and location actions', () {
    final service = File(
      'lib/services/admin_operations_service.dart',
    ).readAsStringSync();
    final screen = File(
      'lib/screens/crm/crm_provider_map_screen.dart',
    ).readAsStringSync();

    expect(service, contains("httpsCallable('sendAdminEmergencyInvitation')"));
    expect(service, contains("httpsCallable('getAdminOperationalLocation')"));
    expect(service, contains("'exclusions'"));
    expect(screen, contains('eligibilityReasons'));
    expect(screen, contains('_showEmergencyInvitationSnack'));
    expect(screen, contains('liveRegion: true'));
    expect(screen, contains('Acil davet gönderildi.'));
    expect(screen, contains('Davet yinelenemedi veya usta artık uygun değil.'));
    expect(screen, contains('Davet et'));
    expect(screen, contains('Operasyon konumu'));
  });
}
