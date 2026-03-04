import 'dart:io';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';
import 'package:flutter/foundation.dart';

/// Firebase Storage Service
/// Resim yükleme ve yönetimi için kullanılır
class StorageService {
  final FirebaseStorage _storage = FirebaseStorage.instance;
  final ImagePicker _picker = ImagePicker();
  final Uuid _uuid = const Uuid();

  /// Galeriden resim seç
  Future<File?> pickImageFromGallery() async {
    try {
      final XFile? image = await _picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 1920,
        maxHeight: 1920,
        imageQuality: 85,
      );
      
      if (image != null) {
        return File(image.path);
      }
      return null;
    } catch (e) {
      debugPrint('Galeri seçme hatası: $e');
      return null;
    }
  }

  /// Kameradan resim çek
  Future<File?> pickImageFromCamera() async {
    try {
      final XFile? image = await _picker.pickImage(
        source: ImageSource.camera,
        maxWidth: 1920,
        maxHeight: 1920,
        imageQuality: 85,
      );
      
      if (image != null) {
        return File(image.path);
      }
      return null;
    } catch (e) {
      debugPrint('Kamera hatası: $e');
      return null;
    }
  }

  /// Resim seçme dialog (galeri veya kamera)
  Future<File?> pickImage({bool showCamera = true}) async {
    // Dialog için context gerekiyor, bu yüzden bu metod UI'da kullanılacak
    // Alternatif olarak, doğrudan pickImageFromGallery veya pickImageFromCamera kullanılabilir
    return await pickImageFromGallery();
  }

  /// İş ilanı fotoğrafı yükle
  Future<String?> uploadJobImage(File imageFile, String jobId) async {
    try {
      final String fileName = '${_uuid.v4()}.jpg';
      final Reference ref = _storage
          .ref()
          .child('jobs')
          .child(jobId)
          .child(fileName);

      final UploadTask uploadTask = ref.putFile(
        imageFile,
        SettableMetadata(
          contentType: 'image/jpeg',
          customMetadata: {
            'uploadedBy': jobId,
          },
        ),
      );

      final TaskSnapshot snapshot = await uploadTask;
      final String downloadUrl = await snapshot.ref.getDownloadURL();
      
      return downloadUrl;
    } catch (e) {
      debugPrint('Resim yükleme hatası: $e');
      return null;
    }
  }

  /// Profil fotoğrafı yükle
  Future<String?> uploadProfileImage(File imageFile, String userId) async {
    try {
      final String fileName = 'profile_$userId.jpg';
      final Reference ref = _storage
          .ref()
          .child('profiles')
          .child(userId)
          .child(fileName);

      // Eski profil fotoğrafını sil (opsiyonel)
      try {
        await ref.delete();
      } catch (e) {
        // Eski fotoğraf yoksa hata vermesin
      }

      final UploadTask uploadTask = ref.putFile(
        imageFile,
        SettableMetadata(
          contentType: 'image/jpeg',
          customMetadata: {
            'uploadedBy': userId,
          },
        ),
      );

      final TaskSnapshot snapshot = await uploadTask;
      final String downloadUrl = await snapshot.ref.getDownloadURL();
      
      return downloadUrl;
    } catch (e) {
      debugPrint('Profil fotoğrafı yükleme hatası: $e');
      return null;
    }
  }

  /// Resim sil
  Future<bool> deleteImage(String imageUrl) async {
    try {
      final Reference ref = _storage.refFromURL(imageUrl);
      await ref.delete();
      return true;
    } catch (e) {
      debugPrint('Resim silme hatası: $e');
      return false;
    }
  }

  /// Resim URL'sinden referans al
  Reference getReferenceFromUrl(String url) {
    return _storage.refFromURL(url);
  }
}

