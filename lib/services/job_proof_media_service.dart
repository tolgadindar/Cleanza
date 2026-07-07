import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';

enum JobProofMediaStage {
  beforeStart('before_start'),
  afterCompletion('after_completion'),
  complaint('complaint'),
  document('document');

  const JobProofMediaStage(this.value);
  final String value;
}

class JobProofMediaRecord {
  const JobProofMediaRecord({
    required this.id,
    required this.mediaType,
    required this.downloadUrl,
    required this.storagePath,
    required this.stage,
  });

  final String id;
  final String mediaType;
  final String downloadUrl;
  final String storagePath;
  final String stage;
}

class JobProofMediaService {
  JobProofMediaService({
    FirebaseFirestore? firestore,
    FirebaseStorage? storage,
    FirebaseAuth? auth,
    ImagePicker? picker,
  })  : _firestore = firestore ?? FirebaseFirestore.instance,
        _storage = storage ?? FirebaseStorage.instance,
        _auth = auth ?? FirebaseAuth.instance,
        _picker = picker ?? ImagePicker();

  final FirebaseFirestore _firestore;
  final FirebaseStorage _storage;
  final FirebaseAuth _auth;
  final ImagePicker _picker;
  final Uuid _uuid = const Uuid();

  CollectionReference<Map<String, dynamic>> _proofCollection(String jobId) {
    return _firestore.collection('jobs').doc(jobId).collection('proof_media');
  }

  Stream<List<JobProofMediaRecord>> watchStage(String jobId, JobProofMediaStage stage) {
    return _proofCollection(jobId)
        .where('stage', isEqualTo: stage.value)
        .snapshots()
        .map((snapshot) => snapshot.docs.map(_mapRecord).toList());
  }

  JobProofMediaRecord _mapRecord(QueryDocumentSnapshot<Map<String, dynamic>> doc) {
    final data = doc.data();
    return JobProofMediaRecord(
      id: doc.id,
      mediaType: data['mediaType'] as String? ?? 'photo',
      downloadUrl: data['downloadUrl'] as String? ?? '',
      storagePath: data['storagePath'] as String? ?? '',
      stage: data['stage'] as String? ?? '',
    );
  }

  Future<JobProofMediaRecord?> capturePhoto({
    required String jobId,
    required JobProofMediaStage stage,
    String? offerId,
    String userRole = 'provider',
  }) async {
    debugPrint('MEDIA_CAPTURE_STARTED jobId=$jobId stage=${stage.value} type=photo');
    final file = await _picker.pickImage(source: ImageSource.camera, imageQuality: 85);
    if (file == null) return null;
    final bytes = await file.readAsBytes();
    return uploadBytes(
      jobId: jobId,
      stage: stage,
      bytes: bytes,
      fileName: file.name,
      isVideo: false,
      offerId: offerId,
      userRole: userRole,
    );
  }

  Future<JobProofMediaRecord?> captureVideo({
    required String jobId,
    required JobProofMediaStage stage,
    String? offerId,
    String userRole = 'provider',
  }) async {
    debugPrint('MEDIA_CAPTURE_STARTED jobId=$jobId stage=${stage.value} type=video');
    final file = await _picker.pickVideo(source: ImageSource.camera);
    if (file == null) return null;
    final bytes = await file.readAsBytes();
    return uploadBytes(
      jobId: jobId,
      stage: stage,
      bytes: bytes,
      fileName: file.name,
      isVideo: true,
      offerId: offerId,
      userRole: userRole,
    );
  }

  Future<JobProofMediaRecord?> pickFromGallery({
    required String jobId,
    required JobProofMediaStage stage,
    bool allowVideo = false,
    String? offerId,
    String userRole = 'provider',
  }) async {
    debugPrint('MEDIA_CAPTURE_STARTED jobId=$jobId stage=${stage.value} type=gallery');
    if (allowVideo) {
      final video = await _picker.pickVideo(source: ImageSource.gallery);
      if (video != null) {
        return uploadBytes(
          jobId: jobId,
          stage: stage,
          bytes: await video.readAsBytes(),
          fileName: video.name,
          isVideo: true,
          offerId: offerId,
          userRole: userRole,
        );
      }
    }

    final photo = await _picker.pickImage(source: ImageSource.gallery, imageQuality: 85);
    if (photo == null) return null;
    return uploadBytes(
      jobId: jobId,
      stage: stage,
      bytes: await photo.readAsBytes(),
      fileName: photo.name,
      isVideo: false,
      offerId: offerId,
      userRole: userRole,
    );
  }

  Future<JobProofMediaRecord> uploadBytes({
    required String jobId,
    required JobProofMediaStage stage,
    required Uint8List bytes,
    required String fileName,
    required bool isVideo,
    String? offerId,
    String userRole = 'provider',
  }) async {
    final uid = _auth.currentUser?.uid ?? 'unknown';
    final mediaId = _uuid.v4();
    final extension = isVideo ? 'mp4' : 'jpg';
    final storagePath = 'job_proof_media/$jobId/${stage.value}/$mediaId.$extension';
    final ref = _storage.ref(storagePath);

    try {
      await ref.putData(
        bytes,
        SettableMetadata(contentType: isVideo ? 'video/mp4' : 'image/jpeg'),
      );
      final downloadUrl = await ref.getDownloadURL();
      final docRef = _proofCollection(jobId).doc(mediaId);
      await docRef.set({
        'mediaType': isVideo ? 'video' : 'photo',
        'uploadedBy': uid,
        'userRole': userRole,
        'jobId': jobId,
        if (offerId != null) 'offerId': offerId,
        'stage': stage.value,
        'storagePath': storagePath,
        'downloadUrl': downloadUrl,
        'createdAt': FieldValue.serverTimestamp(),
      });
      debugPrint('MEDIA_UPLOAD_SUCCESS jobId=$jobId stage=${stage.value} mediaId=$mediaId');
      return JobProofMediaRecord(
        id: mediaId,
        mediaType: isVideo ? 'video' : 'photo',
        downloadUrl: downloadUrl,
        storagePath: storagePath,
        stage: stage.value,
      );
    } catch (error) {
      debugPrint('MEDIA_UPLOAD_FAILED jobId=$jobId stage=${stage.value} error=$error');
      rethrow;
    }
  }
}
