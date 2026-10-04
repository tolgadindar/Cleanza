import 'package:flutter/foundation.dart';
import 'package:idb_shim/idb_browser.dart';

import 'job_draft_media_store.dart';

/// Web-only: persists picked job-media bytes in IndexedDB so a page refresh
/// doesn't lose photos/videos the customer already selected (blob: URLs and
/// in-memory Uint8List are both gone after a reload — this is the only
/// durable option on web; see job_draft_storage_service.dart for why plain
/// localStorage/base64 is deliberately NOT used for this).
class JobDraftMediaStore {
  JobDraftMediaStore._();

  static const _dbName = 'cleanza_job_draft_media';
  static const _storeName = 'media';
  static Database? _db;

  static Future<Database> _open() async {
    final existing = _db;
    if (existing != null) return existing;
    final factory = getIdbFactory();
    if (factory == null) {
      throw StateError('IndexedDB not available in this browser context.');
    }
    final db = await factory.open(
      _dbName,
      version: 1,
      onUpgradeNeeded: (event) {
        final database = event.database;
        if (!database.objectStoreNames.contains(_storeName)) {
          database.createObjectStore(_storeName, keyPath: 'id');
        }
      },
    );
    _db = db;
    return db;
  }

  static Future<void> save(String id, Uint8List bytes) async {
    try {
      final db = await _open();
      final txn = db.transaction(_storeName, idbModeReadWrite);
      await txn.objectStore(_storeName).put({'id': id, 'bytes': bytes});
      await txn.completed;
    } catch (e) {
      debugPrint('[JobDraftMediaStore] save failed for $id: $e');
    }
  }

  static Future<List<StoredDraftMedia>> readAll(List<String> ids) async {
    if (ids.isEmpty) return const [];
    try {
      final db = await _open();
      final txn = db.transaction(_storeName, idbModeReadOnly);
      final store = txn.objectStore(_storeName);
      final results = <StoredDraftMedia>[];
      for (final id in ids) {
        final record = await store.getObject(id) as Map?;
        final bytes = record?['bytes'];
        if (bytes is Uint8List) {
          results.add(StoredDraftMedia(id: id, bytes: bytes));
        } else if (bytes is List<int>) {
          results.add(StoredDraftMedia(id: id, bytes: Uint8List.fromList(bytes)));
        }
      }
      await txn.completed;
      return results;
    } catch (e) {
      debugPrint('[JobDraftMediaStore] readAll failed: $e');
      return const [];
    }
  }

  static Future<void> clear() async {
    try {
      final db = await _open();
      final txn = db.transaction(_storeName, idbModeReadWrite);
      await txn.objectStore(_storeName).clear();
      await txn.completed;
    } catch (e) {
      debugPrint('[JobDraftMediaStore] clear failed: $e');
    }
  }
}
