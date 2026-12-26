import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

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

  Future<PhoneRequest> open(String token) async {
    final result = await _functions.httpsCallable('customerRequestLink').call({
      'token': token,
    });
    return PhoneRequest.fromMap(result.data as Map<Object?, Object?>);
  }

  /// Ties the published job to the link; the server then sends the tracking
  /// SMS. Never throws: the job stands either way, and the server's cron finds
  /// it on its own if this never arrives.
  Future<void> attach({
    required String token,
    required String jobId,
    FirmInvoice? invoice,
  }) async {
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        await _functions.httpsCallable('customerRequestLink').call({
          'token': token,
          'action': 'attach',
          'jobId': jobId,
          if (invoice != null) 'invoice': invoice.toMap(),
        });
        await forgetToken();
        return;
      } catch (e) {
        debugPrint('[PhoneRequest] attach failed: $e');
        await Future<void>.delayed(Duration(seconds: 2 * (attempt + 1)));
      }
    }
  }
}
