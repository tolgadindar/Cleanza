import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';

import '../../models/job_card.dart';

/// One usta's answer to "what would you charge?" for a "Cleanza Halletsin" job.
/// Written only by functions/src/marketplace/cleanza_quote_requests.ts.
class CleanzaQuote {
  const CleanzaQuote({
    required this.jobId,
    required this.providerId,
    required this.status,
    this.providerName = '',
    this.jobTitle = '',
    this.jobDescription = '',
    this.jobCity = '',
    this.jobDistrict = '',
    this.isEmergency = false,
    this.price,
    this.customerTotal,
    this.note,
    this.requestedAt,
  });

  factory CleanzaQuote.fromMap(Map<String, dynamic> map) {
    String text(String key) => map[key]?.toString() ?? '';
    return CleanzaQuote(
      jobId: text('jobId'),
      providerId: text('providerId'),
      status: text('status'),
      providerName: text('providerName'),
      jobTitle: text('jobTitle'),
      jobDescription: text('jobDescription'),
      jobCity: text('jobCity'),
      jobDistrict: text('jobDistrict'),
      isEmergency: map['jobIsEmergency'] == true,
      price: (map['price'] as num?)?.toDouble(),
      customerTotal: (map['customerTotal'] as num?)?.toDouble(),
      note: map['note'] as String?,
      requestedAt: (map['requestedAt'] as Timestamp?)?.toDate(),
    );
  }

  /// The server sends this route with the request (PROVIDER_QUOTES_ROUTE).
  static const providerRoute = '/provider_quotes';

  /// Mirrors MAX_OPEN_QUOTE_REQUESTS.
  static const maxOpen = 5;

  final String jobId;
  final String providerId;
  final String status;
  final String providerName;
  final String jobTitle;
  final String jobDescription;
  final String jobCity;
  final String jobDistrict;
  final bool isEmergency;

  /// What the usta wants to receive.
  final double? price;

  /// What the customer would pay for it. Staff only: never on the usta's screen.
  final double? customerTotal;
  final String? note;
  final DateTime? requestedAt;

  bool get isWaiting => status == 'requested';
  bool get isQuoted => status == 'quoted';

  /// In the customer's list as a normal offer.
  bool get isPresented => status == 'presented';

  /// A price can still be sent or changed on the usta's page.
  bool get isOpen => isWaiting || isQuoted;

  /// Counts against [maxOpen].
  bool get isActive => isOpen || isPresented;

  String get location =>
      [jobDistrict, jobCity].where((s) => s.isNotEmpty).join(', ');
}

/// Whether the CRM offers "Ustalardan Fiyat Topla". The server re-checks it.
bool canCollectQuotesForJob(JobCard job) =>
    job.cleanzaManaged &&
    !job.dispatchedToInternalTeam &&
    (job.organizationId ?? '').isEmpty &&
    (job.invitedProviderId ?? '').isEmpty &&
    (job.providerId ?? '').isEmpty &&
    (job.acceptedProviderId ?? '').isEmpty &&
    const {
      'waiting_offers',
      'offer_received',
      'offer_submitted',
      'pending',
      'open',
      'ready_for_offers',
      'discovery_request_open',
    }.contains(job.firestoreStatus);

class CleanzaQuoteService {
  const CleanzaQuoteService();

  /// Replaced in tests.
  static CleanzaQuoteService instance = const CleanzaQuoteService();

  Stream<List<CleanzaQuote>> _watch(String field, String value) =>
      FirebaseFirestore.instance
          .collection('cleanzaQuotes')
          .where(field, isEqualTo: value)
          .snapshots()
          .map((s) => [for (final d in s.docs) CleanzaQuote.fromMap(d.data())]);

  /// The usta's own requests, waiting ones first, then the newest.
  Stream<List<CleanzaQuote>> watchForProvider(String uid) =>
      _watch('providerId', uid).map(sortForProvider);

  /// Staff only: every usta asked for this job, cheapest first.
  Stream<List<CleanzaQuote>> watchForJob(String jobId) =>
      _watch('jobId', jobId).map(sortForStaff);

  Future<Map<String, dynamic>> _call(String name, Map<String, dynamic> data) async {
    final result = await FirebaseFunctions.instanceFor(
      region: 'us-central1',
    ).httpsCallable(name).call<Object?>(data);
    return Map<String, dynamic>.from(result.data as Map? ?? const {});
  }

  /// Messages for the ustas who could not be asked, by uid.
  Future<Map<String, String>> request(String jobId, List<String> providerIds) async {
    final data = await _call('requestCleanzaQuotes', {
      'jobId': jobId,
      'providerIds': providerIds,
    });
    return {
      for (final r in (data['results'] as List? ?? const []).cast<Map>())
        if (r['ok'] != true)
          r['providerId'].toString(): r['message']?.toString() ?? 'İstek gönderilemedi.'
        else if (r['notified'] != true)
          r['providerId'].toString(): 'İstek açıldı, bildirim gitmedi. Arayın.',
    };
  }

  Future<void> submit(String jobId, double price, String note) =>
      _call('submitCleanzaQuote', {'jobId': jobId, 'price': price, 'note': note});

  Future<void> decline(String jobId) =>
      _call('declineCleanzaQuote', {'jobId': jobId});

  /// Opens these prices to the customer; false when the message did not go out.
  Future<bool> present(String jobId, List<CleanzaQuote> quotes) async {
    final data = await _call('presentCleanzaQuotes', {
      'jobId': jobId,
      'quotes': [
        for (final q in quotes) {'providerId': q.providerId, 'price': q.price},
      ],
    });
    return data['notified'] == true;
  }
}

List<CleanzaQuote> sortForProvider(List<CleanzaQuote> quotes) {
  int rank(CleanzaQuote q) => q.isWaiting ? 0 : (q.isQuoted ? 1 : 2);
  int time(CleanzaQuote q) => q.requestedAt?.millisecondsSinceEpoch ?? 0;
  return [...quotes]..sort((a, b) {
    final byRank = rank(a).compareTo(rank(b));
    return byRank != 0 ? byRank : time(b).compareTo(time(a));
  });
}

List<CleanzaQuote> sortForStaff(List<CleanzaQuote> quotes) {
  double key(CleanzaQuote q) => q.isQuoted || q.isPresented
      ? q.price ?? 0
      : (q.isWaiting ? double.maxFinite : double.infinity);
  return [...quotes]..sort((a, b) => key(a).compareTo(key(b)));
}
