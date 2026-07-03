import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

/// Production Firestore on the `(default)` database — never emulator.
class FirestoreBootstrap {
  FirestoreBootstrap._();

  static const String defaultDatabaseId = '(default)';

  static FirebaseFirestore? _productionFirestore;

  /// Use the default Firestore instance (same as Firebase Console default database).
  static FirebaseFirestore get productionFirestore {
    _productionFirestore ??= FirebaseFirestore.instance;
    return _productionFirestore!;
  }

  static Future<void> initialize() async {
    print('[FirestoreBootstrap] useFirestoreEmulator: NOT configured');
    print('[FirestoreBootstrap] connectFirestoreEmulator: NOT configured');
    print('[FirestoreBootstrap] using FirebaseFirestore.instance (default database)');

    final firestore = productionFirestore;

    if (kIsWeb && !kReleaseMode) {
      firestore.settings = const Settings(persistenceEnabled: false);
    } else {
      firestore.settings = const Settings(
        persistenceEnabled: true,
        cacheSizeBytes: Settings.CACHE_SIZE_UNLIMITED,
      );
    }

    final options = Firebase.app().options;
    print('[FirestoreBootstrap] projectId: ${options.projectId}');
    print('[FirestoreBootstrap] persistenceEnabled: ${firestore.settings.persistenceEnabled}');
  }
}
