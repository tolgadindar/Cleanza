/// Picks a file, a PDF unless `accept` says otherwise. Web only for now: Android needs a file picker
/// package the app does not ship.
library;

export 'pdf_picker_stub.dart' if (dart.library.html) 'pdf_picker_web.dart';
