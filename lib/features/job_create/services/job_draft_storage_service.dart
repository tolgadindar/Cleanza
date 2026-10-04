import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Persists the in-progress job intake wizard (text/selection fields only —
/// media bytes are handled separately by `job_draft_media_store.dart`) so a
/// page refresh, tab close, or the auth-gate sheet at final submit never
/// discards what the customer already filled in (2026-09-28 — this was the
/// root cause of the "İş talebi oluşturulamadı: Oturum açmanız gerekiyor"
/// dead-end incident earlier this session, now generalized to survive a full
/// page reload, not just an in-memory session recovery).
///
/// Single-slot design: only one wizard can realistically be in progress in a
/// browser tab at a time, so there is exactly one stored draft, keyed by a
/// fixed constant. Restoring is gated by category-name match (see
/// `JobDraftStorageService.read`) so a stale draft for a different category
/// never silently hijacks a fresh wizard.
class JobDraftStorageService {
  JobDraftStorageService._();

  static const _prefsKey = 'cleanza_job_draft_v1';

  /// Drafts older than this are treated as expired and never restored —
  /// keeps stale personal data from living forever (see TEST_DATA_POLICY
  /// spirit: don't accumulate unbounded local PII).
  static const Duration maxAge = Duration(hours: 48);

  static Future<void> save(Map<String, dynamic> draftJson) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefsKey, jsonEncode(draftJson));
    } catch (e) {
      // Autosave is a UX nicety, never a hard requirement — never crash the
      // wizard over a serialization/storage hiccup.
      debugPrint('[JobDraftStorageService] save failed: $e');
    }
  }

  /// Returns the stored draft JSON, or null if none exists, it's expired,
  /// or it doesn't match [categoryName].
  static Future<Map<String, dynamic>?> read({
    required String categoryName,
  }) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_prefsKey);
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw) as Map<String, dynamic>;

      final savedAtRaw = decoded['savedAt'] as String?;
      final savedAt = savedAtRaw != null ? DateTime.tryParse(savedAtRaw) : null;
      if (savedAt == null || DateTime.now().difference(savedAt) > maxAge) {
        await clear();
        return null;
      }

      if (decoded['categoryName'] != categoryName) return null;
      return decoded;
    } catch (e) {
      debugPrint('[JobDraftStorageService] read failed: $e');
      return null;
    }
  }

  /// Whether *any* non-expired draft exists, regardless of category — used
  /// by the landing screen's "kaldığınız yerden devam edin" resume banner.
  static Future<Map<String, dynamic>?> peekAny() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_prefsKey);
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      final savedAtRaw = decoded['savedAt'] as String?;
      final savedAt = savedAtRaw != null ? DateTime.tryParse(savedAtRaw) : null;
      if (savedAt == null || DateTime.now().difference(savedAt) > maxAge) {
        await clear();
        return null;
      }
      return decoded;
    } catch (e) {
      debugPrint('[JobDraftStorageService] peekAny failed: $e');
      return null;
    }
  }

  static Future<void> clear() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_prefsKey);
    } catch (e) {
      debugPrint('[JobDraftStorageService] clear failed: $e');
    }
  }
}
