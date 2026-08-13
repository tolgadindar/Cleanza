# DUPLICATE_MEDIA_RESULT

## Root cause
**Logging duplication, not upload duplication.**

`JobMediaUploadService._uploadLog` emitted the same `[JobMediaUpload] start` line via both `debugPrint` and `print` on web/debug builds. One upload sequence appeared as two identical console lines for the same `jobId`.

## Fixes
1. `_uploadLog` now uses `debugPrint` only.
2. Wizard `_activeSubmitOperationId` blocks duplicate submit taps before async work.
3. Existing `_createdJobId` / `_createdResult` idempotency guard retained.

## Tests
`test/unit/duplicate_media_upload_test.dart` — **PASS**
