import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

/// Anonymous live-visitor heartbeat.
///
/// Writes a small, non-identifying presence document every [_heartbeatInterval]
/// so the CRM dashboard can show "kaç kişi şu an sitede/uygulamada" as a real
/// server-verified count rather than a marketing-analytics estimate.
///
/// Deliberately NOT gated behind cookie/analytics consent (see
/// `CookiePreferencesService` / `AnalyticsService`): this collects zero
/// personal data — a random session id that is discarded when the app/tab
/// closes, a coarse platform tag, and a timestamp. It is operational
/// telemetry (how many people are using the service right now), not
/// marketing tracking of an identifiable person.
///
/// Canonical owner of this concept — do not duplicate. Read side lives in
/// `lib/screens/crm/widgets/live_visitors_card.dart`; write access is scoped
/// by the `presence/{sessionId}` block in `firestore.rules`.
class SitePresenceService {
  SitePresenceService._();
  static final SitePresenceService instance = SitePresenceService._();

  static const _heartbeatInterval = Duration(seconds: 40);
  static const staleAfter = Duration(seconds: 90);

  final _sessionId = const Uuid().v4();
  Timer? _timer;

  void start() {
    if (_timer != null) return;
    unawaited(_beat());
    _timer = Timer.periodic(_heartbeatInterval, (_) => unawaited(_beat()));
  }

  void stop() {
    _timer?.cancel();
    _timer = null;
  }

  Future<void> _beat() async {
    try {
      await FirebaseFirestore.instance.collection('presence').doc(_sessionId).set({
        'lastSeen': FieldValue.serverTimestamp(),
        'platform': kIsWeb
            ? 'web'
            : defaultTargetPlatform == TargetPlatform.iOS
            ? 'ios'
            : 'android',
        // Long-term hygiene only (Firestore TTL policy on this field) — the
        // live count query filters on `lastSeen` recency, not this.
        'expiresAt': Timestamp.fromDate(DateTime.now().add(const Duration(days: 1))),
      }, SetOptions(merge: true));
    } catch (e) {
      debugPrint('[SitePresenceService] heartbeat failed: $e');
    }
  }
}
