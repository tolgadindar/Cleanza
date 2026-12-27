import 'dart:convert';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'job_draft_media_store.dart';
import 'job_draft_storage_service.dart';

/// What the customer told Elif, ready to fill the request form with.
class PhoneRequest {
  const PhoneRequest({
    required this.used,
    this.service = '',
    this.city = '',
    this.district = '',
    this.neighborhood = '',
    this.problem = '',
    this.when = '',
    this.requestKey = '',
  });

  factory PhoneRequest.fromMap(Map<Object?, Object?> data) {
    String text(String key) => data[key]?.toString().trim() ?? '';
    return PhoneRequest(
      used: text('status') == 'used',
      service: text('service'),
      city: text('city'),
      district: text('district'),
      neighborhood: text('neighborhood'),
      problem: text('problem'),
      when: text('when'),
      requestKey: text('requestKey'),
    );
  }

  /// The link already became a job.
  final bool used;

  /// One of JobIntakeConfig.mainCategoryLabels, or empty.
  final String service;
  final String city;
  final String district;
  final String neighborhood;
  final String problem;
  final String when;

  /// The same for the first link and the reminder of one request.
  final String requestKey;

  /// First text of the form's description field; the customer can edit it.
  String get description => [
    if (problem.isNotEmpty) problem,
    if (when.isNotEmpty) 'Uygun zaman: $when',
  ].join('\n');
}

/// Firm details for the invoice; the server checks them again.
class FirmInvoice {
  const FirmInvoice({
    required this.title,
    required this.taxOffice,
    required this.taxNumber,
  });

  final String title;
  final String taxOffice;
  final String taxNumber;

  /// null when everything is there.
  String? get error {
    if (title.trim().length < 3) return 'Firma unvanını yazın.';
    if (taxOffice.trim().length < 2) return 'Vergi dairesini yazın.';
    if (!isValidTaxNumber(taxNumber.trim())) {
      return 'Vergi numarasını kontrol edin, 10 hane olmalı.';
    }
    return null;
  }

  Map<String, String> toMap() => {
    'title': title.trim(),
    'taxOffice': taxOffice.trim(),
    'taxNumber': taxNumber.trim(),
  };

  /// Same check digit as isValidTaxNumber in customer_request_link_core.ts.
  static bool isValidTaxNumber(String value) {
    if (!RegExp(r'^\d{10}$').hasMatch(value)) return false;
    final digits = value.split('').map(int.parse).toList();
    var sum = 0;
    for (var i = 0; i < 9; i++) {
      final shifted = (digits[i] + 9 - i) % 10;
      if (shifted == 0) continue;
      final rest = (shifted * (1 << (9 - i))) % 9;
      sum += rest == 0 ? 9 : rest;
    }
    return (10 - sum % 10) % 10 == digits[9];
  }
}

/// Client side of the personal SMS link (customer_request_link.ts). web/t.html
/// puts the token into shared preferences, so it never sits in an address.
class PhoneRequestService {
  PhoneRequestService({FirebaseFunctions? functions})
    : _functionsOverride = functions;

  static const tokenKey = 'cleanza_phone_request_token';
  static const pendingKey = 'cleanza_phone_request_pending';
  static const draftOwnerKey = 'cleanza_phone_request_draft_owner';

  final FirebaseFunctions? _functionsOverride;
  FirebaseFunctions get _functions =>
      _functionsOverride ?? FirebaseFunctions.instance;

  Future<String?> readToken() async {
    final prefs = await SharedPreferences.getInstance();
    // The page wrote it after this app may have cached its preferences.
    await prefs.reload();
    return prefs.getString(tokenKey);
  }

  Future<void> forgetToken() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(tokenKey);
  }

  /// The form restores an unfinished draft of the same service. One left from
  /// another request would replace what was said on the phone, so it goes the
  /// first time this request is opened; its own draft stays.
  Future<void> dropOtherDraft(String requestKey) async {
    if (requestKey.isEmpty) return;
    final prefs = await SharedPreferences.getInstance();
    if (prefs.getString(draftOwnerKey) == requestKey) return;
    await JobDraftStorageService.clear();
    await JobDraftMediaStore.clear();
    await prefs.setString(draftOwnerKey, requestKey);
  }

  Future<PhoneRequest> open(String token) async {
    final result = await _functions.httpsCallable('customerRequestLink').call({
      'token': token,
    });
    return PhoneRequest.fromMap(result.data as Map<Object?, Object?>);
  }

  /// Ties the published job to the link; the server then sends the tracking
  /// SMS. Never throws: the job stands either way. Kept on the device until the
  /// server has it, because the firm's invoice details are nowhere else.
  Future<void> attach({
    required String token,
    required String jobId,
    FirmInvoice? invoice,
  }) async {
    final call = {
      'token': token,
      'action': 'attach',
      'jobId': jobId,
      if (invoice != null) 'invoice': invoice.toMap(),
    };
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(pendingKey, jsonEncode(call));
    await _sendAttach(call);
  }

  /// true when this link already became a job on this device. Opening the link
  /// again must not offer the form a second time; it retries the report.
  Future<bool> resumeAttach(String token) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(pendingKey);
    if (raw == null) return false;
    final call = jsonDecode(raw) as Map<String, dynamic>;
    if (call['token'] != token) return false;
    await _sendAttach(call);
    return true;
  }

  Future<void> _sendAttach(Map<String, dynamic> call) async {
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        await sendAttach(call);
        final prefs = await SharedPreferences.getInstance();
        await prefs.remove(pendingKey);
        await forgetToken();
        return;
      } catch (e) {
        debugPrint('[PhoneRequest] attach failed: $e');
        await Future<void>.delayed(retryDelay * (attempt + 1));
      }
    }
  }

  @visibleForTesting
  Duration get retryDelay => const Duration(seconds: 2);

  @visibleForTesting
  Future<void> sendAttach(Map<String, dynamic> call) =>
      _functions.httpsCallable('customerRequestLink').call(call);
}
