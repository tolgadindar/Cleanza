import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';

/// Local media picked in the wizard, uploaded on job submit.
class PendingJobMedia {
  PendingJobMedia({
    required this.id,
    required this.name,
    required this.isVideo,
    this.xFile,
    this.bytes,
  }) : assert(xFile != null || bytes != null);

  final String id;
  final String name;
  final bool isVideo;
  final XFile? xFile;
  final Uint8List? bytes;

  Future<Uint8List> readBytes() async {
    if (bytes != null) return bytes!;
    return xFile!.readAsBytes();
  }
}

class JobMediaRecord {
  const JobMediaRecord({
    required this.type,
    required this.url,
    required this.storagePath,
    required this.fileName,
  });

  final String type;
  final String url;
  final String storagePath;
  final String fileName;

  Map<String, dynamic> toFirestoreMap() => {
        'type': type,
        'url': url,
        'storagePath': storagePath,
        'fileName': fileName,
      };

  factory JobMediaRecord.fromMap(Map<String, dynamic> map) {
    return JobMediaRecord(
      type: map['type'] as String? ?? 'image',
      url: map['url'] as String? ?? '',
      storagePath: map['storagePath'] as String? ?? '',
      fileName: map['fileName'] as String? ?? '',
    );
  }
}
