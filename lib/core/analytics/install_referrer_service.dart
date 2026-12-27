import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:play_install_referrer/play_install_referrer.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'attribution_capture_service.dart';

/// Which first screen a Play Store ad click asked for.
enum InstallIntent { none, customer, provider }

/// What the Google Play install referrer said, already parsed.
class InstallReferrerResult {
  const InstallReferrerResult({
    required this.intent,
    required this.params,
    this.handoffToken,
  });

  static const none = InstallReferrerResult(
    intent: InstallIntent.none,
    params: {},
  );

  final InstallIntent intent;

  /// Recognized UTM / click-id params, same keys as the web attribution.
  final Map<String, String> params;

  /// One-time code from web/indir.html that opens the customer's session
  /// (AppHandoffScreen). Never part of [params], so never in analytics.
  final String? handoffToken;
}

/// Android install attribution for ads that go straight to the Play Store
/// (2026-10-05): the ad link carries `&referrer=utm_source%3Dmeta%26...`, Play
/// hands that string back on the first launch, and we use it to
///   1. land the new user on the right screen (customer request / usta
///      application) with nothing in between, and
///   2. keep first-touch UTM attribution like the web funnel does.
///
/// Only the first launch after install can carry a referrer, so the result is
/// resolved once, persisted as "consumed", and held in memory for the session.
class InstallReferrerService {
  InstallReferrerService._();

  static const _consumedKey = 'cleanza_install_referrer_consumed_v1';
  static const _trackedParams = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
  ];

  static InstallIntent _sessionIntent = InstallIntent.none;

  /// The intent for THIS app session (first launch after a campaign install);
  /// [InstallIntent.none] on every later launch.
  static InstallIntent get sessionIntent => _sessionIntent;

  static String? _sessionHandoffToken;
  static String? get sessionHandoffToken => _sessionHandoffToken;
  static void clearHandoffToken() => _sessionHandoffToken = null;

  static final _handoffPattern = RegExp(r'^[A-Za-z0-9_-]{16}$');

  /// Pure parsing, kept separate so it is unit-testable without a device.
  ///
  /// `utm_campaign` / `utm_content` containing "usta" asks for the provider
  /// application, "musteri" (or "müşteri") for the customer request flow.
  /// Anything else is attribution only.
  static InstallReferrerResult parse(String? referrer) {
    final raw = (referrer ?? '').trim();
    if (raw.isEmpty) return InstallReferrerResult.none;
    Map<String, String> query;
    try {
      query = Uri(query: raw).queryParameters;
    } catch (_) {
      return InstallReferrerResult.none;
    }
    final params = <String, String>{
      for (final key in _trackedParams)
        if ((query[key] ?? '').trim().isNotEmpty) key: query[key]!.trim(),
    };
    if (params.isEmpty) return InstallReferrerResult.none;

    final hint = '${params['utm_campaign'] ?? ''} ${params['utm_content'] ?? ''}'
        .toLowerCase();
    final intent = hint.contains('usta')
        ? InstallIntent.provider
        : (hint.contains('musteri') || hint.contains('müşteri'))
        ? InstallIntent.customer
        : InstallIntent.none;
    final code = query['cz'] ?? '';
    return InstallReferrerResult(
      intent: intent,
      params: params,
      handoffToken: _handoffPattern.hasMatch(code) ? code : null,
    );
  }

  /// Call once at startup (Android only). Never throws and never blocks the
  /// first frame for more than [timeout]; the Play service can be missing or
  /// slow on devices without it.
  static Future<void> initialize({
    Duration timeout = const Duration(seconds: 2),
    Future<String?> Function()? fetchReferrer,
  }) async {
    if (fetchReferrer == null &&
        (kIsWeb || defaultTargetPlatform != TargetPlatform.android)) {
      return;
    }
    try {
      final prefs = await SharedPreferences.getInstance();
      if (prefs.getBool(_consumedKey) ?? false) return;
      // Mark first so a crash or a slow service never makes a later launch
      // re-route the user.
      await prefs.setBool(_consumedKey, true);

      final fetch =
          fetchReferrer ??
          () async => (await PlayInstallReferrer.installReferrer).installReferrer;
      final result = parse(await fetch().timeout(timeout));
      _sessionIntent = result.intent;
      _sessionHandoffToken = result.handoffToken;
      if (result.params.isNotEmpty) {
        await AttributionCaptureService.storeExternal(
          result.params,
          funnel: result.intent == InstallIntent.provider
              ? 'provider'
              : 'customer',
          landingPath: 'play_install_referrer',
        );
      }
      debugPrint(
        '[InstallReferrer] intent=${result.intent.name} keys=${result.params.keys}',
      );
    } catch (e) {
      debugPrint('[InstallReferrer] skipped: $e');
    }
  }

  @visibleForTesting
  static void debugSetSessionIntent(InstallIntent intent) =>
      _sessionIntent = intent;
}
