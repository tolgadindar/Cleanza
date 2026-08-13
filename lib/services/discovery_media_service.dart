import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter/foundation.dart';

import '../core/discovery/discovery_media_step_logic.dart';
import '../core/media/workflow_media_policy.dart';
import '../core/payment/mock_payment_policy.dart';
import '../services/job_proof_media_service.dart';

/// Keşif medya kaydı.
class DiscoveryMediaItem {
  const DiscoveryMediaItem({
    required this.mediaId,
    required this.jobId,
    required this.operatorId,
    required this.groupId,
    required this.captureType,
    required this.downloadUrl,
    required this.storagePath,
    required this.capturedAt,
    this.isLiveCapture = true,
    this.isMockMedia = false,
    this.note,
    this.relatedFieldId,
    this.category,
  });

  final String mediaId;
  final String jobId;
  final String operatorId;
  final String groupId;
  final String captureType;
  final String downloadUrl;
  final String storagePath;
  final DateTime capturedAt;
  final bool isLiveCapture;
  final bool isMockMedia;
  final String? note;
  final String? relatedFieldId;
  final String? category;

  Map<String, dynamic> toMap() => {
    'mediaId': mediaId,
    'jobId': jobId,
    'discoveryId': jobId,
    'operatorId': operatorId,
    'uploadedByUid': operatorId,
    'stage': 'discovery_$groupId',
    'mediaGroupId': groupId,
    'groupId': groupId,
    'stepId': 'photoVideo',
    'category': category ?? groupId,
    'captureType': captureType,
    'mediaType': captureType,
    'downloadUrl': downloadUrl,
    'storagePath': storagePath,
    'capturedAt': capturedAt.toIso8601String(),
    'createdAt': capturedAt.toIso8601String(),
    'uploadedAt': FieldValue.serverTimestamp(),
    'isLiveCapture': isLiveCapture,
    'isMockMedia': isMockMedia,
    'isTestMedia': isMockMedia,
    'isTestData': isMockMedia,
    if (note != null) 'note': note,
    if (relatedFieldId != null) 'relatedFieldId': relatedFieldId,
    'uploadedBy': operatorId,
  };

  factory DiscoveryMediaItem.fromMap(String id, Map<String, dynamic> map) {
    final rawGroup =
        map['mediaGroupId']?.toString() ??
        map['groupId']?.toString() ??
        map['stage']?.toString().replaceFirst('discovery_', '') ??
        'general_area';
    return DiscoveryMediaItem(
      mediaId: id,
      jobId: map['jobId']?.toString() ?? map['discoveryId']?.toString() ?? '',
      operatorId:
          map['operatorId']?.toString() ??
          map['uploadedByUid']?.toString() ??
          map['uploadedBy']?.toString() ??
          '',
      groupId: DiscoveryMediaStepLogic.normalizeGroupId(rawGroup),
      captureType:
          map['captureType']?.toString() ??
          map['mediaType']?.toString() ??
          'photo',
      downloadUrl: map['downloadUrl']?.toString() ?? '',
      storagePath: map['storagePath']?.toString() ?? '',
      capturedAt:
          DateTime.tryParse(map['capturedAt']?.toString() ?? '') ??
          DateTime.tryParse(map['createdAt']?.toString() ?? '') ??
          DateTime.now(),
      isLiveCapture: map['isLiveCapture'] != false,
      isMockMedia: map['isMockMedia'] == true || map['isTestMedia'] == true,
      note: map['note']?.toString(),
      relatedFieldId: map['relatedFieldId']?.toString(),
      category: map['category']?.toString(),
    );
  }
}

class DiscoveryMediaService {
  DiscoveryMediaService({
    FirebaseFirestore? firestore,
    FirebaseStorage? storage,
    FirebaseAuth? auth,
    JobProofMediaService? proofService,
  }) : _firestore = firestore ?? FirebaseFirestore.instance,
       _storage = storage ?? _productionStorage(),
       _auth = auth ?? FirebaseAuth.instance,
       _proofService = proofService ?? JobProofMediaService();

  final FirebaseFirestore _firestore;
  final FirebaseStorage _storage;
  final FirebaseAuth _auth;
  final JobProofMediaService _proofService;

  static FirebaseStorage _productionStorage() {
    final bucket = Firebase.app().options.storageBucket;
    if (bucket == null || bucket.isEmpty) return FirebaseStorage.instance;
    return FirebaseStorage.instanceFor(app: Firebase.app(), bucket: bucket);
  }

  CollectionReference<Map<String, dynamic>> _proofCollection(String jobId) {
    return _firestore.collection('jobs').doc(jobId).collection('proof_media');
  }

  Stream<List<DiscoveryMediaItem>> watchDiscoveryMedia(String jobId) {
    return _proofCollection(jobId).snapshots().map(
      (snap) => snap.docs
          .where((d) {
            final stage = (d.data()['stage']?.toString() ?? '');
            return stage == 'discovery' || stage.startsWith('discovery_');
          })
          .map((d) => DiscoveryMediaItem.fromMap(d.id, d.data()))
          .toList(),
    );
  }

  Future<List<DiscoveryMediaItem>> fetchDiscoveryMedia(String jobId) async {
    final snap = await _proofCollection(jobId).get();
    return snap.docs
        .where((d) {
          final stage = (d.data()['stage']?.toString() ?? '');
          return stage == 'discovery' || stage.startsWith('discovery_');
        })
        .map((d) => DiscoveryMediaItem.fromMap(d.id, d.data()))
        .toList();
  }

  Future<CapturedMediaDraft?> capturePhoto() =>
      _proofService.pickPhotoFromCamera();

  Future<CapturedMediaDraft?> captureVideo() =>
      _proofService.pickVideoFromCamera();

  Future<DiscoveryMediaItem?> uploadCapture({
    required String jobId,
    required String groupId,
    required CapturedMediaDraft draft,
    String? relatedFieldId,
    String? note,
    void Function(double progress)? onProgress,
  }) async {
    final uid = _auth.currentUser?.uid;
    if (uid == null) throw Exception('Giriş gerekli');

    final isVideo = draft.isVideo;
    final contentType = WorkflowMediaPolicy.detectContentType(
      fileName: draft.fileName,
      isVideo: isVideo,
    )!;
    final ext = WorkflowMediaPolicy.extensionForContentType(contentType);
    final normalizedName = draft.fileName.contains('.')
        ? draft.fileName
        : '${draft.fileName}.$ext';
    final storagePath =
        'jobs/$jobId/discovery/$uid/$groupId/${DateTime.now().millisecondsSinceEpoch}_$normalizedName';

    final ref = _storage.ref(storagePath);
    final task = ref.putData(
      draft.bytes,
      SettableMetadata(contentType: contentType),
    );
    await for (final snapshot in task.snapshotEvents) {
      final total = snapshot.totalBytes;
      if (total > 0) onProgress?.call(snapshot.bytesTransferred / total);
      if (snapshot.state == TaskState.success) break;
    }
    final downloadUrl = await ref.getDownloadURL();

    final mediaRef = _proofCollection(jobId).doc();
    final item = DiscoveryMediaItem(
      mediaId: mediaRef.id,
      jobId: jobId,
      operatorId: uid,
      groupId: groupId,
      captureType: isVideo ? 'video' : 'photo',
      downloadUrl: downloadUrl,
      storagePath: storagePath,
      capturedAt: draft.capturedAt,
      isLiveCapture: true,
      isMockMedia: false,
      note: note,
      relatedFieldId: relatedFieldId,
      category: groupId,
    );
    await mediaRef.set(item.toMap());
    return item;
  }

  Future<DiscoveryMediaItem> createMockMedia({
    required String jobId,
    required String groupId,
    String captureType = 'photo',
    String? note,
    String? mediaId,
    String? stepId,
    String? testRunId,
    String? actorKey,
  }) async {
    if (!MockPaymentPolicy.isLocalhostOrDebug()) {
      throw Exception('Test medyası yalnızca test ortamında kullanılabilir.');
    }
    final uid = _auth.currentUser?.uid ?? 'test-operator';
    final canonical = DiscoveryMediaStepLogic.normalizeGroupId(groupId);
    if (canonical.isEmpty) {
      throw Exception('mediaGroupId zorunludur.');
    }
    final id =
        mediaId ?? 'mock_${canonical}_${DateTime.now().millisecondsSinceEpoch}';
    final item = DiscoveryMediaItem(
      mediaId: id,
      jobId: jobId,
      operatorId: uid,
      groupId: canonical,
      captureType: captureType,
      downloadUrl: 'test://discovery-media/$id',
      storagePath: 'test/discovery/$canonical/$id',
      capturedAt: DateTime.now(),
      isLiveCapture: false,
      isMockMedia: true,
      note: note,
      category: canonical,
    );

    try {
      final mediaRef = _proofCollection(jobId).doc(id);
      await mediaRef.set({
        'mediaId': id,
        'jobId': jobId,
        'discoveryId': jobId,
        'operatorId': uid,
        'uploadedByUid': uid,
        if (actorKey != null) 'uploadedByActorKey': actorKey,
        'mediaGroupId': canonical,
        'groupId': canonical,
        'stepId': stepId ?? 'photoVideo',
        'category': canonical,
        'captureType': captureType,
        'mediaType': captureType,
        'downloadUrl': item.downloadUrl,
        'storagePath': item.storagePath,
        'capturedAt': item.capturedAt.toIso8601String(),
        'uploadedAt': item.capturedAt.toIso8601String(),
        'createdAt': item.capturedAt.toIso8601String(),
        'isLiveCapture': false,
        'isMockMedia': true,
        'isTestMedia': true,
        'isTestData': true,
        if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        'stage': 'discovery_$canonical',
        'uploadedBy': uid,
        if (note != null) 'note': note,
      });
    } catch (e) {
      // UI local state ile devam eder.
      debugPrint('DISCOVERY_MEDIA_SERVICE_LOG_WRITE_FAILED error=$e');
    }
    return item;
  }

  /// UI/draft için FieldValue içermeyen temiz map.
  static Map<String, dynamic> toLocalMap(DiscoveryMediaItem item) {
    final canonical = DiscoveryMediaStepLogic.normalizeGroupId(item.groupId);
    return DiscoveryMediaStepLogic.localMediaItemMap(
      groupId: canonical,
      mediaId: item.mediaId,
      captureType: item.captureType,
      isMockMedia: item.isMockMedia,
      isLiveCapture: item.isLiveCapture,
      discoveryId: item.jobId,
      uploadedByUid: item.operatorId,
    )..addAll({
      'downloadUrl': item.downloadUrl,
      'storagePath': item.storagePath,
      if (item.note != null) 'note': item.note,
      if (item.relatedFieldId != null) 'relatedFieldId': item.relatedFieldId,
    });
  }

  static Map<String, List<Map<String, dynamic>>> groupMedia(
    List<DiscoveryMediaItem> items,
  ) {
    final grouped = <String, List<Map<String, dynamic>>>{};
    for (final item in items) {
      final canonical = DiscoveryMediaStepLogic.normalizeGroupId(item.groupId);
      grouped.putIfAbsent(canonical, () => []).add(toLocalMap(item));
    }
    return grouped;
  }
}
