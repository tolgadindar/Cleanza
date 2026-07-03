import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';

import '../firebase/firestore_bootstrap.dart';

class CrmFirebaseDebugInfo {
  const CrmFirebaseDebugInfo({
    required this.projectId,
    required this.appId,
    required this.authDomain,
    required this.firestoreInstanceProjectId,
    required this.firestoreDatabaseId,
    required this.persistenceEnabled,
    required this.emulatorConfigured,
  });

  final String projectId;
  final String appId;
  final String authDomain;
  final String firestoreInstanceProjectId;
  final String firestoreDatabaseId;
  final bool persistenceEnabled;
  final bool emulatorConfigured;

  factory CrmFirebaseDebugInfo.fromCurrentApp() {
    final options = Firebase.app().options;
    final firestore = FirestoreBootstrap.productionFirestore;
    final firestoreOptions = firestore.app.options;
    return CrmFirebaseDebugInfo(
      projectId: options.projectId ?? 'null',
      appId: options.appId ?? 'null',
      authDomain: options.authDomain ?? 'null',
      firestoreInstanceProjectId: firestoreOptions.projectId ?? 'null',
      firestoreDatabaseId: FirestoreBootstrap.defaultDatabaseId,
      persistenceEnabled: firestore.settings.persistenceEnabled ?? true,
      emulatorConfigured: false,
    );
  }

  void logToConsole({required String source}) {
    print('[CrmFirebaseDebug][$source] Firebase.app().options.projectId: $projectId');
    print('[CrmFirebaseDebug][$source] Firebase.app().options.appId: $appId');
    print('[CrmFirebaseDebug][$source] Firebase.app().options.authDomain: $authDomain');
    print(
      '[CrmFirebaseDebug][$source] FirebaseFirestore.instance.app.options.projectId: $firestoreInstanceProjectId',
    );
    print('[CrmFirebaseDebug][$source] Firestore databaseId: $firestoreDatabaseId');
    print('[CrmFirebaseDebug][$source] persistenceEnabled: $persistenceEnabled');
    print('[CrmFirebaseDebug][$source] emulatorConfigured: $emulatorConfigured');
  }
}
