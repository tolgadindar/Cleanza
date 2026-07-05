import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../core/marketplace/emergency_provider_target.dart';
import '../core/marketplace/emergency_provider_matcher.dart';
import '../core/marketplace/emergency_request_builder.dart';
import '../features/job_create/models/job_media_models.dart';
import '../features/job_create/services/job_media_limits.dart';
import '../features/job_create/services/job_media_upload_service.dart';
import '../models/user_model.dart';
import 'firestore_service.dart';

class EmergencyNotificationResult {
  const EmergencyNotificationResult({
    required this.successCount,
    required this.failureCount,
  });

  final int successCount;
  final int failureCount;

  bool get hasFailures => failureCount > 0;
}

class EmergencyRequestResult {
  const EmergencyRequestResult({
    required this.jobId,
    required this.targets,
    required this.notificationResult,
  });

  final String jobId;
  final List<EmergencyProviderTarget> targets;
  final EmergencyNotificationResult notificationResult;
}

class EmergencyRequestService {
  EmergencyRequestService(this._firestoreService);

  final FirestoreService _firestoreService;

  Future<EmergencyRequestResult> submitEmergencyRequest({
    required UserModel user,
    required String category,
    required String description,
    String? city,
    String? district,
    String? neighborhood,
    String? fullAddress,
    double? latitude,
    double? longitude,
    String? fallbackAddress,
    String? extraNotes,
    List<PendingJobMedia> pendingMedia = const [],
  }) async {
    final authUser = FirebaseAuth.instance.currentUser;
    final uid = authUser?.uid;

    final location = EmergencyRequestBuilder.resolveLocation(
      user: user,
      latitude: latitude,
      longitude: longitude,
      fallbackAddress: fallbackAddress,
      city: city,
      district: district,
      neighborhood: neighborhood,
      fullAddress: fullAddress,
    );

    EmergencyCreateLogger.start(
      authUid: uid,
      authEmail: authUser?.email,
      selectedCategory: category,
      selectedServiceType: category,
      description: description,
      location: location,
    );

    final validationError = EmergencyRequestBuilder.validateCreateInput(
      uid: uid,
      category: category,
      description: description,
      location: location,
    );
    if (validationError != null) {
      final error = EmergencyRequestValidationException(validationError);
      EmergencyCreateLogger.failure(error);
      throw error;
    }

    final jobId = _firestoreService.generateJobDocumentId();

    List<Map<String, dynamic>> uploadedMedia = const [];
    if (pendingMedia.isNotEmpty) {
      final mediaValidation = await JobMediaLimits.validateFiles(pendingMedia);
      if (!mediaValidation.isValid) {
        throw EmergencyRequestValidationException(mediaValidation.message);
      }
      try {
        final uploadService = JobMediaUploadService();
        uploadedMedia = await uploadService.uploadAll(
          customerId: uid!,
          jobId: jobId,
          files: pendingMedia,
        );
      } catch (error, stack) {
        EmergencyCreateLogger.failure(error, stack);
        rethrow;
      }
    }

    final payload = EmergencyRequestBuilder.buildFirestorePayload(
      jobId: jobId,
      customerId: uid!,
      customerName: _resolveCustomerName(user),
      category: category,
      description: description,
      location: location,
      extraNotes: extraNotes,
      media: uploadedMedia,
    );
    EmergencyCreateLogger.payload(payload);

    try {
      final createdJobId = await _firestoreService.createEmergencyJob(payload);
      EmergencyCreateLogger.createJobResult(createdJobId);
    } catch (error, stack) {
      EmergencyCreateLogger.failure(error, stack);
      rethrow;
    }

    List<EmergencyProviderTarget> targets = const [];
    try {
      targets = await _loadEmergencyTargets(
        category: category,
        city: location.city,
        district: location.district,
      );
      EmergencyCreateLogger.notificationTargetCount(targets.length);
    } catch (error, stack) {
      EmergencyCreateLogger.failure(error, stack);
      debugPrint('[EmergencyCreate] providerTargetLoadFailed jobId=$jobId');
    }

    final notificationResult = await _fanOutNotifications(
      jobId: jobId,
      customerId: uid,
      category: category,
      description: description,
      city: location.city,
      district: location.district,
      targets: targets,
    );

    return EmergencyRequestResult(
      jobId: jobId,
      targets: targets,
      notificationResult: notificationResult,
    );
  }

  Future<List<EmergencyProviderTarget>> _loadEmergencyTargets({
    required String category,
    required String city,
    required String district,
  }) async {
    final nearby = await _firestoreService.getEmergencyEligibleProviders(
      city: city,
      district: district,
    );
    return EmergencyProviderMatcher.selectEmergencyTargets(
      nearby,
      category: category,
      city: city,
      district: district,
    );
  }

  Future<EmergencyNotificationResult> _fanOutNotifications({
    required String jobId,
    required String customerId,
    required String category,
    required String description,
    required String city,
    required String district,
    required List<EmergencyProviderTarget> targets,
  }) async {
    if (targets.isEmpty) {
      EmergencyCreateLogger.notificationTargetCount(0);
      EmergencyCreateLogger.notificationWriteResult(
        successCount: 0,
        failureCount: 0,
      );
      debugPrint('[EmergencyCreate] notificationSkipped reason=no_targets jobId=$jobId');
      return const EmergencyNotificationResult(successCount: 0, failureCount: 0);
    }

    var successCount = 0;
    var failureCount = 0;

    for (final target in targets) {
      final notificationPayload = EmergencyRequestBuilder.buildNotificationPayload(
        jobId: jobId,
        customerId: customerId,
        category: category,
        providerId: target.provider.uid,
        city: city,
        district: district,
        categoryMatch: target.categoryMatch,
        relevanceScore: target.relevanceScore,
        description: description,
      );

      try {
        await FirebaseFirestore.instance
            .collection(EmergencyCreateLogger.notificationsCollection)
            .add(notificationPayload);
        successCount++;
      } on FirebaseException catch (e) {
        failureCount++;
        debugPrint(
          '[EmergencyCreate] notificationWriteFailed provider=${target.provider.uid} code=${e.code} message=${e.message}',
        );
      } catch (e) {
        failureCount++;
        debugPrint(
          '[EmergencyCreate] notificationWriteFailed provider=${target.provider.uid} error=$e',
        );
      }
    }

    EmergencyCreateLogger.notificationWriteResult(
      successCount: successCount,
      failureCount: failureCount,
    );

    return EmergencyNotificationResult(
      successCount: successCount,
      failureCount: failureCount,
    );
  }

  String _resolveCustomerName(UserModel user) {
    final displayName = FirebaseAuth.instance.currentUser?.displayName?.trim();
    if (displayName != null && displayName.isNotEmpty) return displayName;
    if (user.displayName?.trim().isNotEmpty == true) return user.displayName!.trim();
    return 'Müşteri';
  }
}
