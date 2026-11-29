import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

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
    _capturedThisSession = true;

    final query = Uri.base.queryParameters;
    final found = <String, String>{
      for (final key in _trackedParams)
        if ((query[key] ?? '').trim().isNotEmpty) key: query[key]!.trim(),
    };
    if (found.isEmpty) return; // Nothing to capture from this landing.

    try {
      final prefs = await SharedPreferences.getInstance();
      final funnel = AppHostContext.isProviderOnlyHost ? 'provider' : 'customer';
      final record = {
        ...found,
        'funnel': funnel,
        'capturedAt': DateTime.now().toIso8601String(),
        'landingPath': Uri.base.path,
      };
      await prefs.setString(_prefsKey, jsonEncode(record));
      debugPrint('[AttributionCaptureService] captured funnel=$funnel keys=${found.keys}');
    } catch (e) {
      debugPrint('[AttributionCaptureService] capture failed: $e');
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
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      return decoded.map((k, v) => MapEntry(k, v.toString()));
    } catch (e) {
      debugPrint('[AttributionCaptureService] read failed: $e');
      return null;
    }
  }
}
