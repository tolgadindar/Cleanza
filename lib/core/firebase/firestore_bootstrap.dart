import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

/// Single Firestore bootstrap — settings applied once before any query.
/// Never call terminate() or clearPersistence() here or elsewhere at runtime.
class FirestoreBootstrap {
  FirestoreBootstrap._();

  static const String defaultDatabaseId = '(default)';

  static FirebaseFirestore? _instance;
  static bool _initialized = false;

  static bool get isInitialized => _initialized;

  /// Firestore singleton for the app lifetime. Do not terminate and recreate.
  static FirebaseFirestore get productionFirestore {
    if (!_initialized || _instance == null) {
      throw StateError(
        'FirestoreBootstrap.initialize() must complete in main() before any Firestore use.',
      );
    }
    return _instance!;
  }

  /// Call once from main() after Firebase.initializeApp(), before runApp().
  static Future<void> initialize() async {
    if (_initialized) {
      print('[FirestoreBootstrap] initialize skipped — already configured');
      return;
    }

    final firestore = FirebaseFirestore.instance;

    // Web: memory-only cache at startup. Do not toggle persistence or terminate later.
    if (kIsWeb) {
      firestore.settings = const Settings(persistenceEnabled: false);
    } else {
      firestore.settings = const Settings(
        persistenceEnabled: true,
        cacheSizeBytes: Settings.CACHE_SIZE_UNLIMITED,
      );
    }

    _instance = firestore;
    _initialized = true;

    final options = Firebase.app().options;
    print(
      '[FirestoreBootstrap] Firebase initialized projectId=${options.projectId}',
    );
    print(
      '[FirestoreBootstrap] Firestore settings applied kIsWeb=$kIsWeb persistenceEnabled=${firestore.settings.persistenceEnabled}',
    );
  }

  /// Server-first user reads on web (memory cache only; no IndexedDB persistence).
  static GetOptions get userReadOptions =>
      kIsWeb ? const GetOptions(source: Source.server) : const GetOptions();
}
