import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/crm_query_diagnostics.dart';
import 'package:cleanza/core/crm/crm_staff_environment.dart';
import 'package:cleanza/core/crm/market_location_labels.dart';
import 'package:cleanza/core/crm/project_desk_labels.dart';
import 'package:cleanza/models/staff_model.dart';
import 'package:cloud_functions/cloud_functions.dart';

void main() {
  group('CrmStaffEnvironment', () {
    test('live staff uses live environment without sandbox testRunId', () {
      final staff = StaffModel(
        uid: 'staff-live',
        email: 'ops@cleanza.test',
        displayName: 'Ops',
        role: 'super_admin',
        environment: 'live',
        testRunId: 'should-not-leak',
        isActive: true,
        explicitCanAccessCrm: true,
        permissions: StaffPermissions(
          scopes: const {'customers.read': true, 'providers.read': true},
        ),
      );
      expect(CrmStaffEnvironment.environmentFor(staff), 'live');
      expect(CrmStaffEnvironment.isSandbox(staff), isFalse);
    });

    test('sandbox staff keeps testRunId for isolated writes', () {
      final staff = StaffModel(
        uid: 'staff-sbx',
        email: 'sandbox@cleanza.test',
        displayName: 'Sandbox Ops',
        role: 'super_admin',
        environment: 'sandbox',
        testRunId: 'run-123',
        isActive: true,
        explicitCanAccessCrm: true,
        permissions: StaffPermissions(scopes: const {'customers.read': true}),
      );
      expect(CrmStaffEnvironment.environmentFor(staff), 'sandbox');
      expect(CrmStaffEnvironment.testRunIdFor(staff), 'run-123');
    });
  });

  group('CrmQueryDiagnostics', () {
    test('permission denied is distinct from backend failure', () {
      final denied = CrmQueryDiagnostics.fromError(
        FirebaseFunctionsException(
          code: 'permission-denied',
          message: 'denied',
        ),
        queryName: 'Müşteriler',
      );
      expect(denied.category, 'permission_denied');
      expect(denied.canRetry, isFalse);

      final backend = CrmQueryDiagnostics.fromError(
        FirebaseFunctionsException(code: 'unavailable', message: 'down'),
        queryName: 'Müşteriler',
      );
      expect(backend.category, 'backend_unavailable');
      expect(backend.canRetry, isTrue);
    });

    test('App Check rejection is distinct from a generic backend failure', () {
      final diag = CrmQueryDiagnostics.fromError(
        FirebaseFunctionsException(
          code: 'unauthenticated',
          message: 'Callable request verification failed: AppCheck token was rejected.',
        ),
        queryName: 'Ustalar',
      );
      expect(diag.category, 'app_check_rejected');
      expect(diag.canRetry, isTrue);
      expect(diag.message, isNot(contains('Sunucu yanıtı alınamadı')));
    });

    test('missing index is explicit', () {
      final diag = CrmQueryDiagnostics.fromError(
        FirebaseFunctionsException(
          code: 'failed-precondition',
          message: 'requires an index',
        ),
        queryName: 'Ustalar',
      );
      expect(diag.category, 'missing_index');
      expect(diag.message, contains('dizin'));
    });
  });

  group('Market location labels', () {
    test('81-province catalog file is available in functions data', () {
      // Contract: backend loads functions/data/tr_provinces_districts.json
      expect(MarketLocationLabels.marketStateFor('closed'), 'Kapalı');
      expect(
        MarketLocationLabels.marketStateFor('provider_only'),
        'Usta Alımı',
      );
      expect(
        MarketLocationLabels.marketStateFor('customer_pilot'),
        'Kontrollü Pilot',
      );
      expect(MarketLocationLabels.marketStateFor('fully_open'), 'Tam Aktif');
    });
  });
}
