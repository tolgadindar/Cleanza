import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/roles/cleanza_roles.dart';
import 'package:cleanza/core/super_test/super_test_persona.dart';
import 'package:cleanza/core/super_test/super_test_persona_registry.dart';

void main() {
  group('CleanzaRoles registry', () {
    test('role definition ids are unique', () {
      final ids = CleanzaRoles.definitions.map((d) => d.id).toList();
      expect(ids.toSet().length, ids.length);
    });

    test('discovery aliases prefer discovery_operator', () {
      expect(
        CleanzaRoles.normalizeProviderRole('provider_discovery'),
        CleanzaRoles.discoveryOperator,
      );
      expect(
        CleanzaRoles.normalizeProviderRole('discovery_operator'),
        CleanzaRoles.discoveryOperator,
      );
      expect(
        CleanzaRoles.isDiscoveryOperatorRole('provider_discovery'),
        isTrue,
      );
      expect(
        CleanzaRoles.isDiscoveryOperatorRole('discovery_operator'),
        isTrue,
      );
    });

    test('team aliases canonicalize to team_leader', () {
      expect(CleanzaRoles.canonicalize('team_owner'), CleanzaRoles.teamLeader);
      expect(
        CleanzaRoles.canonicalize('team_manager'),
        CleanzaRoles.teamLeader,
      );
      expect(CleanzaRoles.canonicalize('team_leader'), CleanzaRoles.teamLeader);
    });

    test('badged and emergency stay split', () {
      expect(
        CleanzaRoles.normalizeProviderRole('provider_badged'),
        CleanzaRoles.providerBadged,
      );
      expect(
        CleanzaRoles.normalizeProviderRole('provider_emergency'),
        CleanzaRoles.providerEmergency,
      );
      expect(
        CleanzaRoles.normalizeProviderRole('provider_badged_emergency'),
        CleanzaRoles.providerBadgedEmergency,
      );
    });

    test('preserved Super Test actor keys include required personas', () {
      final keys = CleanzaRoles.preservedSuperTestActorKeys;
      expect(keys, contains('supertest:customer'));
      expect(keys, contains('supertest:discovery_operator'));
      expect(keys, contains('supertest:team_leader'));
      expect(keys, contains('supertest:team_member'));
      expect(keys, contains('supertest:team_owner'));
      expect(keys, contains('supertest:team_manager'));
      expect(keys, contains('supertest:provider_pest_control'));
      expect(keys, contains('supertest:provider_periodic_specialist'));
    });

    test('definitions serialize deterministically', () {
      final json = CleanzaRoles.definitions.map((d) => d.toJson()).toList();
      expect(json.first['id'], CleanzaRoles.customer);
      expect(
        json.any((e) => e['id'] == CleanzaRoles.discoveryOperator),
        isTrue,
      );
    });
  });

  group('Super Test persona bridge', () {
    test('storage allowlist unchanged', () {
      expect(
        SuperTestPersonaRegistry.allStorageValues,
        containsAll([
          'customer',
          'discovery_operator',
          'team_owner',
          'team_manager',
          'team_leader',
          'team_member',
        ]),
      );
    });

    test('persona actor keys match registry', () {
      for (final persona in SuperTestPersonaRegistry.profileSwitchOrder) {
        expect(persona.actorKey.startsWith('supertest:'), isTrue);
        final def = SuperTestPersonaRegistry.roleDefinition(persona);
        expect(def, isNotNull);
        expect(def!.superTestActorKey, persona.actorKey);
      }
    });

    test('provider_discovery parses as discovery operator', () {
      expect(
        SuperTestPersonaX.tryParse('provider_discovery'),
        SuperTestPersona.discoveryOperator,
      );
    });
  });
}
