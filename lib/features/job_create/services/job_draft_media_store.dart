import 'dart:typed_data';

export 'job_draft_media_store_stub.dart'
    if (dart.library.js_interop) 'job_draft_media_store_web.dart';

/// One picked-media file's bytes as stored in the draft media store, keyed
/// by the `PendingJobMedia.id` that was current when it was saved.
class StoredDraftMedia {
  const StoredDraftMedia({required this.id, required this.bytes});

  final String id;
  final Uint8List bytes;
}
