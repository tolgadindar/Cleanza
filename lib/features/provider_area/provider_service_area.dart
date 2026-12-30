import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firestore/firestore_timestamp.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/safe_dropdown.dart';
import '../../utils/turkish_cities.dart';

/// Province and districts of an approved usta. The server decides
/// (functions/src/marketplace/provider_service_area.ts): districts of the same
/// province change at once, another province waits for the team.
const maxServiceDistricts = 5;

/// An open request for another province.
class ServiceAreaRequest {
  const ServiceAreaRequest({required this.city, required this.districts});

  final String city;
  final List<String> districts;

  static ServiceAreaRequest? fromMap(Object? raw) => raw is Map
      ? ServiceAreaRequest(
          city: '${raw['city']}',
          districts: [for (final d in raw['districts'] as List) '$d'],
        )
      : null;
}

class ServiceAreaRequestRow {
  ServiceAreaRequestRow.fromMap(Map<dynamic, dynamic> raw)
    : providerId = '${raw['providerId']}',
      name = '${raw['name']}',
      phoneNumber = '${raw['phoneNumber'] ?? ''}',
      currentCity = '${raw['currentCity'] ?? ''}',
      request = ServiceAreaRequest.fromMap(raw)!,
      requestedAt = firestoreTimestampToDate(raw['requestedAtMs']);

  final String providerId;
  final String name;
  final String phoneNumber;
  final String currentCity;
  final ServiceAreaRequest request;
  final DateTime? requestedAt;
}

final providerServiceAreaServiceProvider = Provider(
  (_) => ProviderServiceAreaService(),
);

class ProviderServiceAreaService {
  Future<Map<dynamic, dynamic>> _call(
    String name,
    Map<String, dynamic> data,
  ) async =>
      (await FirebaseFunctions.instance.httpsCallable(name).call<Object?>(data))
              .data
          as Map;

  Future<ServiceAreaRequest?> openRequest() async => ServiceAreaRequest.fromMap(
    (await _call('providerServiceArea', {'action': 'get'}))['request'],
  );

  /// [saved] is false when the change waits for the team.
  Future<({bool saved, ServiceAreaRequest? request})> save(
    String city,
    List<String> districts,
  ) async {
    final answer = await _call('providerServiceArea', {
      'action': 'save',
      'city': city,
      'districts': districts,
    });
    return (
      saved: answer['status'] == 'saved',
      request: ServiceAreaRequest.fromMap(answer['request']),
    );
  }

  Future<void> withdraw() => _call('providerServiceArea', {'action': 'cancel'});

  // Staff (providers.approve).

  Future<List<ServiceAreaRequestRow>> openRequests() async {
    final answer = await _call('reviewProviderServiceArea', {'action': 'list'});
    return [
      for (final row in answer['requests'] as List)
        ServiceAreaRequestRow.fromMap(row as Map),
    ];
  }

  Future<ServiceAreaRequest?> requestOf(String providerId) async =>
      ServiceAreaRequest.fromMap(
        (await _call('reviewProviderServiceArea', {
          'action': 'get',
          'providerId': providerId,
        }))['request'],
      );

  /// Sends what is on screen, so a request changed meanwhile is not approved.
  Future<void> approve(String providerId, ServiceAreaRequest request) =>
      _call('reviewProviderServiceArea', {
        'action': 'approve',
        'providerId': providerId,
        'city': request.city,
        'districts': request.districts,
      });

  Future<void> reject(String providerId, String reason) =>
      _call('reviewProviderServiceArea', {
        'action': 'reject',
        'providerId': providerId,
        'reason': reason,
      });

  Future<void> setArea(
    String providerId,
    String city,
    List<String> districts,
    String reason,
  ) => _call('reviewProviderServiceArea', {
    'action': 'set',
    'providerId': providerId,
    'city': city,
    'districts': districts,
    'reason': reason,
  });
}

/// Saved districts as today's list spells them; one of another province is left out.
Set<String> knownDistricts(String? city, Iterable<String>? saved) => {
  for (final district in saved ?? const <String>[])
    ?TurkishCities.normalizeDistrict(city, district),
};

/// Province list and district chips; used by the usta and by the CRM.
class ServiceAreaPicker extends StatelessWidget {
  const ServiceAreaPicker({
    super.key,
    required this.city,
    required this.districts,
    required this.savedCity,
    required this.onChanged,
  });

  final String? city;
  final Set<String> districts;

  /// The province on the account: stays in the list even when it is not one
  /// ustas can sign up in.
  final String? savedCity;
  final void Function(String city, Set<String> districts) onChanged;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SafeDropdownButtonFormField(
          name: 'provider-work-areas-service-city',
          value: city,
          normalizeAsCity: true,
          decoration: const InputDecoration(labelText: 'Hizmet ili'),
          items: TurkishCities.providerCityChoices(savedCity),
          onChanged: (value) {
            if (value == null || value == city) return;
            // Districts belong to the old province.
            onChanged(value, {});
          },
        ),
        const SizedBox(height: 12),
        Text(
          'Hizmet verebileceğin en fazla $maxServiceDistricts ilçeyi seç.',
          style: TextStyle(
            color: colorScheme.onSurface.withValues(alpha: 0.75),
            fontSize: 13,
          ),
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final district in TurkishCities.districtsForCity(city))
              _chip(colorScheme, district),
          ],
        ),
      ],
    );
  }

  Widget _chip(ColorScheme colorScheme, String district) {
    final selected = districts.contains(district);
    final atLimit = districts.length >= maxServiceDistricts && !selected;
    return ChoiceChip(
      label: Text(district),
      selected: selected,
      onSelected: atLimit
          ? null
          : (value) => onChanged(
              city!,
              value ? {...districts, district} : ({...districts}..remove(district)),
            ),
      selectedColor: AppTheme.accentMustard,
      disabledColor: AppTheme.surfaceOlive.withValues(alpha: 0.6),
      labelStyle: TextStyle(
        color: atLimit
            ? AppTheme.secondaryGrey
            : (selected ? AppTheme.backgroundOlive : colorScheme.onSurface),
        fontWeight: FontWeight.w600,
      ),
      backgroundColor: AppTheme.surfaceOlive,
      side: BorderSide(
        color: selected
            ? AppTheme.accentMustard
            : AppTheme.secondaryGrey.withValues(alpha: atLimit ? 0.2 : 0.4),
      ),
    );
  }
}
