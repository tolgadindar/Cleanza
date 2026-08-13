import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';

import '../core/media/workflow_media_policy.dart';
import '../models/job_workflow.dart';

enum JobProofMediaStage {
  beforeStart('before_start'),
  afterCompletion('after_completion'),
  during('during'),
  complaint('complaint'),
  document('document');

  const JobProofMediaStage(this.value);
  final String value;

  String get workflowStep => WorkflowMediaPolicy.stepForStage(value);
}

class CapturedMediaDraft {
  const CapturedMediaDraft({
    required this.bytes,
    required this.fileName,
    required this.isVideo,
    required this.capturedAt,
  });

  final Uint8List bytes;
  final String fileName;
  final bool isVideo;
  final DateTime capturedAt;
}

class JobProofMediaRecord {
  const JobProofMediaRecord({
    required this.id,
    required this.mediaType,
    required this.downloadUrl,
    required this.storagePath,
    required this.stage,
    this.entry,
    this.label,
  });

  final String id;
  final String mediaType;
  final String downloadUrl;
  final String storagePath;
  final String stage;
  final JobWorkflowMediaEntry? entry;
  final String? label;
}

class JobProofMediaService {
  JobProofMediaService({
    FirebaseFirestore? firestore,
    FirebaseStorage? storage,
    FirebaseAuth? auth,
    ImagePicker? picker,
  })  : _firestore = firestore ?? FirebaseFirestore.instance,
        _storage = storage ?? _productionStorage(),
        _auth = auth ?? FirebaseAuth.instance,
        _picker = picker ?? ImagePicker();

  final FirebaseFirestore _firestore;
  final FirebaseStorage _storage;
  final FirebaseAuth _auth;
  final ImagePicker _picker;

  static FirebaseStorage _productionStorage() {
    final bucket = Firebase.app().options.storageBucket;
    if (bucket == null || bucket.isEmpty) {
      return FirebaseStorage.instance;
    }
    return FirebaseStorage.instanceFor(app: Firebase.app(), bucket: bucket);
  }

  CollectionReference<Map<String, dynamic>> _proofCollection(String jobId) {
    return _firestore.collection('jobs').doc(jobId).collection('proof_media');
  }

  DocumentReference<Map<String, dynamic>> _jobRef(String jobId) {
    return _firestore.collection('jobs').doc(jobId);
  }

  Stream<List<JobProofMediaRecord>> watchStage(String jobId, JobProofMediaStage stage) {
    final step = stage.workflowStep;
    return _jobRef(jobId).snapshots().map((snapshot) {
      final workflow = JobWorkflowState.fromMap(
        snapshot.data()?['workflow'] as Map<String, dynamic>?,
      );
      return workflow.mediaForStep(step).map((entry) {
        return JobProofMediaRecord(
          id: entry.storagePath,
          mediaType: entry.type,
          downloadUrl: entry.url,
          storagePath: entry.storagePath,
          stage: stage.value,
          entry: entry,
          label: entry.label,
        );
      }).toList();
    });
  }

  Future<CapturedMediaDraft?> pickPhotoFromCamera() async {
    try {
      final file = await _picker.pickImage(source: ImageSource.camera, imageQuality: 85);
      if (file == null) return null;
      return CapturedMediaDraft(
        bytes: await file.readAsBytes(),
        fileName: file.name.isNotEmpty ? file.name : 'photo.jpg',
        isVideo: false,
        capturedAt: DateTime.now(),
      );
    } catch (error) {
      throw WorkflowMediaUploadException(
        userMessage: 'Bu adım için canlı kamera erişimi gerekiyor.',
        debugDetail: error.toString(),
        jobId: 'capture',
        providerId: _auth.currentUser?.uid ?? 'unknown',
        mediaType: 'image',
        step: 'before',
      );
    }
  }

  Future<CapturedMediaDraft?> pickVideoFromCamera() async {
    try {
      final file = await _picker.pickVideo(source: ImageSource.camera);
      if (file == null) return null;
      return CapturedMediaDraft(
        bytes: await file.readAsBytes(),
        fileName: file.name.isNotEmpty ? file.name : 'video.mp4',
        isVideo: true,
        capturedAt: DateTime.now(),
      );
    } catch (error) {
      throw WorkflowMediaUploadException(
        userMessage: 'Bu adım için canlı kamera erişimi gerekiyor.',
        debugDetail: error.toString(),
        jobId: 'capture',
        providerId: _auth.currentUser?.uid ?? 'unknown',
        mediaType: 'video',
        step: 'before',
      );
    }
  }

  Future<JobProofMediaRecord?> capturePhoto({
    required String jobId,
    required JobProofMediaStage stage,
    String? offerId,
    String userRole = 'provider',
    void Function(double progress)? onProgress,
    DateTime? capturedAt,
    String? label,
    List<String> requiredLabels = const [],
  }) async {
    WorkflowMediaPolicy.log(
      'MEDIA_PICK_STARTED jobId=$jobId step=${stage.workflowStep} source=camera_photo',
    );
    try {
      final draft = await pickPhotoFromCamera();
      if (draft == null) {
        WorkflowMediaPolicy.log('MEDIA_PICK_CANCELLED jobId=$jobId');
        return null;
      }
      WorkflowMediaPolicy.log('MEDIA_PICK_SUCCESS jobId=$jobId file=${draft.fileName}');
      return uploadBytes(
        jobId: jobId,
        stage: stage,
        bytes: draft.bytes,
        fileName: draft.fileName,
        isVideo: false,
        offerId: offerId,
        userRole: userRole,
        onProgress: onProgress,
        capturedAt: capturedAt ?? draft.capturedAt,
        label: label,
        requiredLabels: requiredLabels,
      );
    } catch (error) {
      if (error is WorkflowMediaUploadException) rethrow;
      WorkflowMediaPolicy.log('MEDIA_PICK_FAILED jobId=$jobId error=$error');
      throw WorkflowMediaUploadException(
        userMessage: 'Bu adım için canlı kamera erişimi gerekiyor.',
        debugDetail: error.toString(),
        jobId: jobId,
        providerId: _auth.currentUser?.uid ?? 'unknown',
        mediaType: 'image',
        step: stage.workflowStep,
      );
    }
  }

  Future<JobProofMediaRecord?> captureVideo({
    required String jobId,
    required JobProofMediaStage stage,
    String? offerId,
    String userRole = 'provider',
    void Function(double progress)? onProgress,
    DateTime? capturedAt,
    String? label,
    List<String> requiredLabels = const [],
  }) async {
    WorkflowMediaPolicy.log(
      'MEDIA_PICK_STARTED jobId=$jobId step=${stage.workflowStep} source=camera_video',
    );
    try {
      final draft = await pickVideoFromCamera();
      if (draft == null) {
        WorkflowMediaPolicy.log('MEDIA_PICK_CANCELLED jobId=$jobId');
        return null;
      }
      WorkflowMediaPolicy.log('MEDIA_PICK_SUCCESS jobId=$jobId file=${draft.fileName}');
      return uploadBytes(
        jobId: jobId,
        stage: stage,
        bytes: draft.bytes,
        fileName: draft.fileName,
        isVideo: true,
        offerId: offerId,
        userRole: userRole,
        onProgress: onProgress,
        capturedAt: capturedAt ?? draft.capturedAt,
        label: label,
        requiredLabels: requiredLabels,
      );
    } catch (error) {
      if (error is WorkflowMediaUploadException) rethrow;
      WorkflowMediaPolicy.log('MEDIA_PICK_FAILED jobId=$jobId error=$error');
      throw WorkflowMediaUploadException(
        userMessage: 'Bu adım için canlı kamera erişimi gerekiyor.',
        debugDetail: error.toString(),
        jobId: jobId,
        providerId: _auth.currentUser?.uid ?? 'unknown',
        mediaType: 'video',
        step: stage.workflowStep,
      );
    }
  }

  Future<JobProofMediaRecord> uploadCapturedDraft({
    required String jobId,
    required JobProofMediaStage stage,
    required CapturedMediaDraft draft,
    String? offerId,
    String userRole = 'provider',
    void Function(double progress)? onProgress,
    String? label,
    List<String> requiredLabels = const [],
  }) {
    return uploadBytes(
      jobId: jobId,
      stage: stage,
      bytes: draft.bytes,
      fileName: draft.fileName,
      isVideo: draft.isVideo,
      offerId: offerId,
      userRole: userRole,
      onProgress: onProgress,
      capturedAt: draft.capturedAt,
      label: label,
      requiredLabels: requiredLabels,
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
    void Function(double progress)? onProgress,
    DateTime? capturedAt,
    String? label,
    List<String> requiredLabels = const [],
  }) async {
    final uid = _auth.currentUser?.uid;
    if (uid == null || uid.isEmpty) {
      throw WorkflowMediaUploadException(
        userMessage: 'Yükleme başarısız oldu. Lütfen tekrar deneyin.',
        debugDetail: 'auth missing',
        code: 'unauthenticated',
        jobId: jobId,
        providerId: 'unknown',
        mediaType: isVideo ? 'video' : 'image',
        step: stage.workflowStep,
      );
    }

    final step = stage.workflowStep;
    final mediaType = isVideo ? 'video' : 'image';
    final contentType = WorkflowMediaPolicy.detectContentType(
      fileName: fileName,
      isVideo: isVideo,
    )!;

    final validationError = WorkflowMediaPolicy.validateUpload(
      sizeBytes: bytes.length,
      contentType: contentType,
      isVideo: isVideo,
    );
    if (validationError != null) {
      throw WorkflowMediaUploadException(
        userMessage: validationError,
        debugDetail: 'validation failed size=${bytes.length} type=$contentType',
        code: 'validation-failed',
        jobId: jobId,
        providerId: uid,
        mediaType: mediaType,
        step: step,
      );
    }

    final ext = WorkflowMediaPolicy.extensionForContentType(contentType);
    final normalizedName = fileName.contains('.') ? fileName : '$fileName.$ext';
    final storagePath = WorkflowMediaPolicy.buildStoragePath(
      jobId: jobId,
      step: step,
      providerId: uid,
      fileName: normalizedName,
    );

    WorkflowMediaPolicy.log(
      'MEDIA_UPLOAD_STARTED jobId=$jobId providerId=$uid step=$step mediaType=$mediaType',
    );
    WorkflowMediaPolicy.log('MEDIA_UPLOAD_STORAGE_PATH path=$storagePath');

    try {
      await _auth.currentUser?.getIdToken(true);
      final ref = _storage.ref(storagePath);
      final task = ref.putData(
        bytes,
        SettableMetadata(contentType: contentType),
      );
      await for (final snapshot in task.snapshotEvents) {
        final total = snapshot.totalBytes;
        if (total > 0) {
          final progress = snapshot.bytesTransferred / total;
          onProgress?.call(progress);
        }
        if (snapshot.state == TaskState.success) break;
        if (snapshot.state == TaskState.error) {
          throw FirebaseException(
            plugin: 'firebase_storage',
            code: 'upload-failed',
            message: snapshot.state.toString(),
          );
        }
      }

      final downloadUrl = await ref.getDownloadURL();
      WorkflowMediaPolicy.log('MEDIA_UPLOAD_SUCCESS jobId=$jobId path=$storagePath');

      final entry = JobWorkflowMediaEntry(
        url: downloadUrl,
        storagePath: storagePath,
        type: mediaType,
        step: step,
        fileName: normalizedName,
        contentType: contentType,
        sizeBytes: bytes.length,
        uploadedBy: uid,
        uploadedAt: DateTime.now(),
        capturedAt: capturedAt ?? DateTime.now(),
        label: label,
      );

      await _appendWorkflowMedia(
        jobId: jobId,
        stage: stage,
        entry: entry,
        offerId: offerId,
        userRole: userRole,
        requiredLabels: requiredLabels,
      );

      return JobProofMediaRecord(
        id: storagePath,
        mediaType: mediaType,
        downloadUrl: downloadUrl,
        storagePath: storagePath,
        stage: stage.value,
        entry: entry,
      );
    } on FirebaseException catch (error) {
      WorkflowMediaPolicy.log(
        'MEDIA_UPLOAD_FAILED jobId=$jobId code=${error.code} message=${error.message}',
      );
      throw WorkflowMediaUploadException(
        userMessage: 'Yükleme başarısız oldu. Lütfen tekrar deneyin.',
        debugDetail: '${error.code}: ${error.message}',
        code: error.code,
        jobId: jobId,
        providerId: uid,
        mediaType: mediaType,
        step: step,
        storagePath: storagePath,
      );
    } catch (error) {
      WorkflowMediaPolicy.log('MEDIA_UPLOAD_FAILED jobId=$jobId error=$error');
      throw WorkflowMediaUploadException(
        userMessage: 'Yükleme başarısız oldu. Lütfen tekrar deneyin.',
        debugDetail: error.toString(),
        jobId: jobId,
        providerId: uid,
        mediaType: mediaType,
        step: step,
        storagePath: storagePath,
      );
    }
  }

  Future<void> markMockWorkflowComplete({
    required String jobId,
    required JobProofMediaStage stage,
  }) async {
    final uid = _auth.currentUser?.uid ?? 'test-provider';
    final step = stage.workflowStep;
    final entry = JobWorkflowMediaEntry(
      url: 'mock://workflow/$jobId/$step',
      storagePath: 'mock/$jobId/workflow/$step/$uid/mock',
      type: 'image',
      step: step,
      fileName: 'mock.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 0,
      uploadedBy: uid,
      uploadedAt: DateTime.now(),
      isMockMedia: true,
    );
    await _appendWorkflowMedia(jobId: jobId, stage: stage, entry: entry);
  }

  Future<void> _appendWorkflowMedia({
    required String jobId,
    required JobProofMediaStage stage,
    required JobWorkflowMediaEntry entry,
    String? offerId,
    String userRole = 'provider',
    List<String> requiredLabels = const [],
  }) async {
    WorkflowMediaPolicy.log('MEDIA_FIRESTORE_UPDATE_STARTED jobId=$jobId step=${stage.workflowStep}');
    final step = stage.workflowStep;
    final mediaKey = step == 'after'
        ? 'afterMedia'
        : step == 'during'
            ? 'duringMedia'
            : 'beforeMedia';

    try {
      await _firestore.runTransaction((transaction) async {
        final jobRef = _jobRef(jobId);
        final snap = await transaction.get(jobRef);
        final data = snap.data() ?? <String, dynamic>{};
        final workflow = Map<String, dynamic>.from(
          data['workflow'] as Map<String, dynamic>? ?? {},
        );
        final list = List<Map<String, dynamic>>.from(
          workflow[mediaKey] as List<dynamic>? ?? [],
        );
        final entryMap = entry.toMap();
        entryMap['uploadedAt'] = entry.uploadedAt != null
            ? Timestamp.fromDate(entry.uploadedAt!)
            : FieldValue.serverTimestamp();
        if (entry.capturedAt != null) {
          entryMap['capturedAt'] = Timestamp.fromDate(entry.capturedAt!);
        }
        list.add(entryMap);
        workflow[mediaKey] = list;

        // Category checklist categories only count as complete once every
        // required label has a matching entry — a single generic photo is
        // not enough (Kanıt ve kalite sistemi §11).
        final complete = requiredLabels.isEmpty
            ? true
            : requiredLabels.every(
                (required) => list.any((item) => item['label'] == required),
              );
        if (step == 'before') {
          workflow['beforeMediaCompleted'] = complete;
          if (complete) {
            workflow['beforeMediaCompletedAt'] = FieldValue.serverTimestamp();
          }
        } else if (step == 'after') {
          workflow['afterMediaCompleted'] = complete;
          if (complete) {
            workflow['afterMediaCompletedAt'] = FieldValue.serverTimestamp();
          }
        }

        transaction.update(jobRef, {
          'workflow': workflow,
          'updatedAt': FieldValue.serverTimestamp(),
          'lastStatusAt': FieldValue.serverTimestamp(),
        });
      });

      final proofId = entry.storagePath.split('/').last;
      await _proofCollection(jobId).doc(proofId).set({
        'mediaType': entry.type == 'video' ? 'video' : 'photo',
        'uploadedBy': entry.uploadedBy,
        'userRole': userRole,
        'jobId': jobId,
        if (offerId != null) 'offerId': offerId,
        'stage': stage.value,
        'workflowStep': step,
        'storagePath': entry.storagePath,
        'downloadUrl': entry.url,
        'contentType': entry.contentType,
        'sizeBytes': entry.sizeBytes,
        'isMockMedia': entry.isMockMedia,
        if (entry.label != null) 'label': entry.label,
        'createdAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));

      WorkflowMediaPolicy.log('MEDIA_FIRESTORE_UPDATE_SUCCESS jobId=$jobId step=$step');
    } catch (error) {
      WorkflowMediaPolicy.log('MEDIA_FIRESTORE_UPDATE_FAILED jobId=$jobId error=$error');
      rethrow;
    }
  }
}
