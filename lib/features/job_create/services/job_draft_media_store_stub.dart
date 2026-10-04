import 'dart:typed_data';

import 'job_draft_media_store.dart';

/// Non-web (Android/iOS/desktop) no-op — media draft persistence is
/// currently web-only (see job_draft_media_store_web.dart doc comment for
/// why: mobile processes rarely die mid-form the way a browser tab reloads,
/// so `pendingMedia` staying in memory for the widget's lifetime is enough
/// for now). Text/selection fields still persist on every platform via
/// job_draft_storage_service.dart.
class JobDraftMediaStore {
  JobDraftMediaStore._();

  static Future<void> save(String id, Uint8List bytes) async {}

  static Future<List<StoredDraftMedia>> readAll(List<String> ids) async =>
      const [];

  static Future<void> clear() async {}
}
