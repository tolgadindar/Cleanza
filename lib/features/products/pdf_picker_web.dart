// ignore_for_file: avoid_web_libraries_in_flutter, deprecated_member_use
import 'dart:async';
import 'dart:html' as html;
import 'dart:typed_data';

const canPickPdf = true;

/// Completes with null if nothing was chosen. A cancelled dialog never
/// completes, so callers must not show a spinner while waiting.
Future<Uint8List?> pickPdf({String accept = 'application/pdf'}) {
  final done = Completer<Uint8List?>();
  final input = html.FileUploadInputElement()..accept = accept;
  input.onChange.first.then((_) {
    final files = input.files;
    if (files == null || files.isEmpty) {
      done.complete(null);
      return;
    }
    final reader = html.FileReader();
    reader.onLoadEnd.first.then((_) => done.complete(reader.result as Uint8List?));
    reader.readAsArrayBuffer(files.first);
  });
  input.click();
  return done.future;
}
