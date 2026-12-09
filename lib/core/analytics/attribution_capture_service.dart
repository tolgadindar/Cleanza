import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../legal/release/cookie_preferences_service.dart';
import '../routing/app_host_context.dart';

/// First-touch UTM/click-id attribution capture (2026-09-28) — reads the
/// landing URL's query string once per browser (web-only; mobile installs
/// use a different attribution mechanism, out of scope per the current
/// cleanza.com.tr=customer / cleanza-app-35ca2.web.app=usta domain split)
/// and persists it so it survives page refreshes, the auth-gate sheet, and
/// the whole guest→signup→job-published funnel — see
/// JobDraftStorageService for the same durability pattern applied to the
/// wizard's own fields.
///
/// First-touch, not last-touch: once a value is stored it is never
/// overwritten by a later, param-less page view (a refresh mid-flow must
/// not erase the ad click that brought the customer here). Only a NEW
/// landing that itself carries recognized params replaces the stored one.
class AttributionCaptureService {
  AttributionCaptureService._();

  static const _prefsKey = 'cleanza_attribution_v1';
  static const _trackedParams = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'gclid',
    'fbclid',
  ];

  static bool _capturedThisSession = false;

  /// Reads `Uri.base`'s query string and stores it if it carries any
  /// recognized param and nothing is stored yet (or the stored value is
  /// itself being replaced by a fresh campaign click — see class doc).
  /// Safe to call on every route build; only does real work once.
  static Future<void> captureFromCurrentUrl() async {
    if (!kIsWeb || _capturedThisSession) return;
    final funnel = AppHostContext.isProviderOnlyHost ? 'provider' : 'customer';
    final stored = await captureForUri(Uri.base, funnel: funnel);
    // Only "consumed" once consent allowed the attempt — before the cookie
    // decision this must stay retryable (syncConsent re-calls it on accept).
    if (stored != null) _capturedThisSession = true;
  }

  /// Consent-gated core of [captureFromCurrentUrl] (also the unit-test seam).
  /// Returns null when consent is missing (nothing is written), otherwise
  /// whether a record was written. UTM and click ids are device storage, so
  /// they need the same explicit opt-in as the analytics cookies (Hukuk,
  /// 2026-12-04). Before consent the form-submission path uses
  /// [utmFromUri] instead, which stores nothing.
  @visibleForTesting
  static Future<bool?> captureForUri(Uri uri, {required String funnel}) async {
    final consent = await CookiePreferencesService.load();
    if (!(consent.hasDecided && consent.analyticsEnabled)) return null;

    final found = _trackedFrom(uri);
    if (found.isEmpty) return false; // Nothing to capture from this landing.

    try {
      final prefs = await SharedPreferences.getInstance();
      final record = {
        ...found,
        'funnel': funnel,
        'capturedAt': DateTime.now().toIso8601String(),
        'landingPath': uri.path,
      };
      await prefs.setString(_prefsKey, jsonEncode(record));
      debugPrint('[AttributionCaptureService] captured funnel=$funnel keys=${found.keys}');
      return true;
    } catch (e) {
      debugPrint('[AttributionCaptureService] capture failed: $e');
      return false;
    }
  }

  static Map<String, String> _trackedFrom(Uri uri) {
    final query = uri.queryParameters;
    return {
      for (final key in _trackedParams)
        if ((query[key] ?? '').trim().isNotEmpty) key: query[key]!.trim(),
    };
  }

  /// utm_* of [uri] only — no gclid/fbclid, nothing stored. Used to attach
  /// campaign labels to a form the visitor actively submits, without consent
  /// to device storage (the value goes only to our own database).
  static Map<String, String>? utmFromUri(Uri uri, {required String funnel}) {
    final utm = {
      for (final e in _trackedFrom(uri).entries)
        if (e.key.startsWith('utm_')) e.key: e.value,
    };
    if (utm.isEmpty) return null;
    return {...utm, 'funnel': funnel};
  }

  /// Removes the stored record (consent withdrawn/absent). Web only — the
  /// Android install-referrer record is a separate, flagged item.
  static Future<void> clearStored() async {
    if (!kIsWeb) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      if (prefs.containsKey(_prefsKey)) await prefs.remove(_prefsKey);
    } catch (e) {
      debugPrint('[AttributionCaptureService] clear failed: $e');
    }
  }

  /// Stores attribution that did not come from the page URL — the Android
  /// Play install referrer (see InstallReferrerService). Same record shape and
  /// the same first-touch rule as the web capture: an existing record is kept.
  static Future<void> storeExternal(
    Map<String, String> params, {
    required String funnel,
    required String landingPath,
  }) async {
    if (params.isEmpty) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      final existing = prefs.getString(_prefsKey);
      if (existing != null && existing.isNotEmpty) return;
      await prefs.setString(
        _prefsKey,
        jsonEncode({
          ...params,
          'funnel': funnel,
          'capturedAt': DateTime.now().toIso8601String(),
          'landingPath': landingPath,
        }),
      );
    } catch (e) {
      debugPrint('[AttributionCaptureService] storeExternal failed: $e');
    }
  }

  /// The stored attribution record, or null if none was ever captured.
  /// Used when creating a job/account so the click can be joined to the
  /// eventual conversion. Web URL captures and Android install-referrer
  /// captures share the same store.
  static Future<Map<String, String>?> read() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_prefsKey);
      if (raw == null || raw.isEmpty) {
        // No stored record (no consent / nothing captured): the visitor's own
        // form submission may still carry the landing URL's utm_* labels.
        if (!kIsWeb) return null;
        return utmFromUri(
          Uri.base,
          funnel: AppHostContext.isProviderOnlyHost ? 'provider' : 'customer',
        );
      }
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      return decoded.map((k, v) => MapEntry(k, v.toString()));
    } catch (e) {
      debugPrint('[AttributionCaptureService] read failed: $e');
      return null;
    }
  }
}
