import 'dart:typed_data';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../services/firestore_service.dart';
import '../auth/controller/firestore_provider.dart';
import 'portfolio_item.dart';

final portfolioServiceProvider = Provider<PortfolioService>(
  (ref) => PortfolioService(ref.watch(firestoreServiceProvider)),
);

/// Work samples of the signed-in usta. Photos travel as bytes, because a
/// picked file has no path in a browser.
class PortfolioService {
  PortfolioService(this._firestore);
  final FirestoreService _firestore;

  Future<Uint8List?> pickPhoto() async {
    final file = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    return file?.readAsBytes();
  }

  Future<void> add({
    required Uint8List photo,
    Uint8List? before,
    required String title,
    required String description,
  }) async {
    final uid = FirebaseAuth.instance.currentUser!.uid;
    final stamp = DateTime.now().millisecondsSinceEpoch;
    Future<String> upload(String name, Uint8List bytes) async {
      final ref = FirebaseStorage.instance.ref('users/$uid/portfolio/$name.jpg');
      await ref.putData(bytes, SettableMetadata(contentType: 'image/jpeg'));
      return ref.getDownloadURL();
    }

    final urls = await Future.wait([
      upload('$stamp', photo),
      if (before != null) upload('${stamp}_oncesi', before),
    ]);
    await _firestore.addPortfolioItem(
      providerId: uid,
      imageUrl: urls.first,
      beforeImageUrl: before == null ? null : urls.last,
      title: title,
      description: description.isEmpty ? null : description,
    );
  }

  Future<void> delete(PortfolioItem item) async {
    await _firestore.deletePortfolioItem(item.id);
    for (final url in [item.imageUrl, item.beforeImageUrl]) {
      if (url == null) continue;
      try {
        await FirebaseStorage.instance.refFromURL(url).delete();
      } catch (_) {
        // The entry is gone from the profile; a leftover file is harmless.
      }
    }
  }
}
