import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'navigation_route_builder.dart';

/// Launches Google / Yandex navigation safely across web and mobile.
class NavigationLauncher {
  NavigationLauncher._();

  static Future<NavigationLaunchResult> openGoogleMaps({
    double? latitude,
    double? longitude,
    String? address,
  }) {
    return _open(
      provider: 'google',
      uriBuilder: () => NavigationRouteBuilder.googleMapsDirections(
        latitude: latitude,
        longitude: longitude,
        address: address,
      ),
      usedCoordinates: NavigationRouteBuilder.hasCoordinates(
        latitude,
        longitude,
      ),
    );
  }

  static Future<NavigationLaunchResult> openYandex({
    double? latitude,
    double? longitude,
    String? address,
  }) {
    return _open(
      provider: 'yandex',
      uriBuilder: () => NavigationRouteBuilder.yandexMapsRoute(
        latitude: latitude,
        longitude: longitude,
        address: address,
      ),
      usedCoordinates: NavigationRouteBuilder.hasCoordinates(
        latitude,
        longitude,
      ),
    );
  }

  static Future<NavigationLaunchResult> _open({
    required String provider,
    required Uri Function() uriBuilder,
    required bool usedCoordinates,
  }) async {
    try {
      final uri = uriBuilder();
      final mode = kIsWeb
          ? LaunchMode.externalApplication
          : LaunchMode.externalApplication;
      final ok = await launchUrl(
        uri,
        mode: mode,
        webOnlyWindowName: kIsWeb ? '_blank' : null,
      );
      if (!ok) {
        debugPrint(
          '[NavigationLauncher] launch returned false provider=$provider '
          'coords=$usedCoordinates',
        );
        return NavigationLaunchResult.failed(
          userMessage: 'Navigasyon açılamadı. Lütfen tekrar deneyin.',
          usedCoordinates: usedCoordinates,
          provider: provider,
        );
      }
      if (!usedCoordinates) {
        debugPrint(
          '[NavigationLauncher] coordinate precision unavailable; '
          'used address fallback provider=$provider',
        );
      }
      return NavigationLaunchResult.ok(
        usedCoordinates: usedCoordinates,
        provider: provider,
      );
    } on StateError catch (e) {
      debugPrint('[NavigationLauncher] missing destination: $e');
      return NavigationLaunchResult.failed(
        userMessage: 'Navigasyon için adres bilgisi bulunamadı.',
        usedCoordinates: usedCoordinates,
        provider: provider,
      );
    } catch (e, st) {
      debugPrint(
        '[NavigationLauncher] launch failed provider=$provider: $e\n$st',
      );
      return NavigationLaunchResult.failed(
        userMessage: 'Navigasyon açılamadı. Lütfen tekrar deneyin.',
        usedCoordinates: usedCoordinates,
        provider: provider,
      );
    }
  }
}

class NavigationLaunchResult {
  const NavigationLaunchResult._({
    required this.success,
    required this.usedCoordinates,
    required this.provider,
    this.userMessage,
  });

  factory NavigationLaunchResult.ok({
    required bool usedCoordinates,
    required String provider,
  }) => NavigationLaunchResult._(
    success: true,
    usedCoordinates: usedCoordinates,
    provider: provider,
  );

  factory NavigationLaunchResult.failed({
    required String userMessage,
    required bool usedCoordinates,
    required String provider,
  }) => NavigationLaunchResult._(
    success: false,
    usedCoordinates: usedCoordinates,
    provider: provider,
    userMessage: userMessage,
  );

  final bool success;
  final bool usedCoordinates;
  final String provider;
  final String? userMessage;
}
