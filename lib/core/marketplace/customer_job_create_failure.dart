import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

/// Structured failure from [createCustomerJobRequest] callable.
class CustomerJobCreateFailure implements Exception {
  const CustomerJobCreateFailure({
    required this.userMessage,
    required this.methodName,
    required this.functionName,
    required this.region,
    required this.functionCalled,
    this.reasonCode,
    this.firebaseCode,
    this.firebaseMessage,
    this.payloadKeys = const [],
    this.debugDetails,
    this.location,
    this.category,
    this.service,
    this.authUid,
    this.authEmail,
    this.userType,
    this.roles,
  });

  final String userMessage;
  final String methodName;
  final String functionName;
  final String region;
  final bool functionCalled;
  final String? reasonCode;
  final String? firebaseCode;
  final String? firebaseMessage;
  final List<String> payloadKeys;
  final Map<String, dynamic>? debugDetails;
  final Map<String, String?>? location;
  final Map<String, String?>? category;
  final Map<String, String?>? service;
  final String? authUid;
  final String? authEmail;
  final String? userType;
  final List<String>? roles;

  bool get showTechnicalDetails => kDebugMode;

  String displayMessage({bool includeTechnical = false}) {
    if (!includeTechnical && !showTechnicalDetails) return userMessage;
    final buffer = StringBuffer(userMessage);
    buffer.writeln();
    buffer.writeln('— Teknik (test/debug) —');
    buffer.writeln('method=$methodName');
    buffer.writeln('functionCalled=$functionCalled function=$functionName region=$region');
    if (firebaseCode != null) buffer.writeln('firebaseCode=$firebaseCode');
    if (firebaseMessage != null) buffer.writeln('firebaseMessage=$firebaseMessage');
    if (reasonCode != null) buffer.writeln('reasonCode=$reasonCode');
    if (authUid != null) buffer.writeln('uid=$authUid email=$authEmail');
    if (userType != null) buffer.writeln('userType=$userType roles=${roles?.join(",")}');
    if (location != null) {
      buffer.writeln(
        'location city=${location!["city"]} district=${location!["district"]} '
        'neighborhood=${location!["neighborhood"]}',
      );
    }
    if (category != null) {
      buffer.writeln(
        'category id=${category!["categoryId"]} name=${category!["categoryName"]}',
      );
    }
    if (service != null) {
      buffer.writeln(
        'service id=${service!["serviceId"]} name=${service!["serviceName"]}',
      );
    }
    if (payloadKeys.isNotEmpty) {
      buffer.writeln('payloadKeys=${payloadKeys.join(", ")}');
    }
    if (debugDetails != null && debugDetails!.isNotEmpty) {
      buffer.writeln('debug=$debugDetails');
    }
    return buffer.toString().trim();
  }

  @override
  String toString() => displayMessage(includeTechnical: true);

  static CustomerJobCreateFailure fromFunctionsException({
    required FirebaseFunctionsException error,
    required String methodName,
    required String functionName,
    required String region,
    required List<String> payloadKeys,
    Map<String, String?>? location,
    Map<String, String?>? category,
    Map<String, String?>? service,
    String? authUid,
    String? authEmail,
    String? userType,
    List<String>? roles,
  }) {
    Map<String, dynamic>? details;
    final rawDetails = error.details;
    if (rawDetails is Map) {
      details = Map<String, dynamic>.from(rawDetails);
    }

    final reasonCode = details?['reasonCode']?.toString();
    final detailsMessage = details?['message']?.toString().trim();
    final debug = details?['debug'];
    Map<String, dynamic>? debugMap;
    if (debug is Map) {
      debugMap = Map<String, dynamic>.from(debug);
    } else if (details != null) {
      debugMap = Map<String, dynamic>.from(details)..remove('message');
    }

    final normalizedCode = error.code.replaceFirst('functions/', '');
    final userMessage = _resolveUserMessage(
      code: normalizedCode,
      message: detailsMessage?.isNotEmpty == true ? detailsMessage! : (error.message ?? ''),
      reasonCode: reasonCode,
    );

    return CustomerJobCreateFailure(
      userMessage: userMessage,
      methodName: methodName,
      functionName: functionName,
      region: region,
      functionCalled: true,
      reasonCode: reasonCode,
      firebaseCode: normalizedCode,
      firebaseMessage: error.message,
      payloadKeys: payloadKeys,
      debugDetails: debugMap,
      location: location,
      category: category,
      service: service,
      authUid: authUid,
      authEmail: authEmail,
      userType: userType,
      roles: roles,
    );
  }

  static String _resolveUserMessage({
    required String code,
    required String message,
    String? reasonCode,
  }) {
    final trimmed = message.trim();
    if (trimmed.isNotEmpty &&
        (code == 'failed-precondition' || code == 'invalid-argument')) {
      return trimmed;
    }
    if (code == 'unauthenticated') {
      return 'İş talebi oluşturulamadı: Oturum açmanız gerekiyor.';
    }
    if (code == 'not-found') {
      return 'İş talebi oluşturulamadı. Sunucu fonksiyonu bulunamadı (createCustomerJobRequest).';
    }
    if (reasonCode == 'no_provider' || reasonCode == 'no_discovery_provider') {
      return trimmed.isNotEmpty
          ? trimmed
          : 'Bu bölgede bu hizmet için henüz aktif ustamız bulunmamaktadır.';
    }
    return 'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.';
  }
}
