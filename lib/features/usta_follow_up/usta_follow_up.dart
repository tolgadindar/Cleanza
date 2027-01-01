import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// What the usta still has to do (functions/src/marketplace/usta_follow_up.ts).
enum UstaFollowUpStep {
  trade('Hizmet ve il seçmedi'),
  documents('Belge eksik'),
  finance('Vergi/IBAN eksik');

  const UstaFollowUpStep(this.label);
  final String label;
}

/// What staff mark after contacting an usta; `name` is what the server expects.
enum UstaFollowUpResult {
  written('Yazdım', 'yazıldı'),
  noAnswer('Aradım, açmadı', 'telefonu açmadı'),
  talked('Görüştüm', 'görüşüldü'),
  stop('Yazmayın dedi', 'yazmayın dedi');

  const UstaFollowUpResult(this.action, this.past);
  final String action;
  final String past;

  String get wireName => this == noAnswer ? 'no_answer' : name;
}

class UstaFollowUp {
  const UstaFollowUp({
    required this.providerId,
    required this.name,
    required this.phone,
    required this.email,
    required this.city,
    required this.step,
    required this.missing,
    required this.rejected,
    required this.contactCount,
    required this.lastContactAt,
    required this.lastResult,
    required this.due,
    required this.nextContactAt,
    required this.unreachable,
    required this.sameNameApproved,
    required this.message,
  });

  factory UstaFollowUp.fromMap(Map<dynamic, dynamic> map) {
    DateTime? time(String key) {
      final ms = map[key] as num?;
      return ms == null ? null : DateTime.fromMillisecondsSinceEpoch(ms.toInt());
    }

    return UstaFollowUp(
      providerId: '${map['providerId']}',
      name: '${map['name']}',
      phone: '${map['phone']}',
      email: '${map['email']}',
      city: '${map['city']}',
      step: UstaFollowUpStep.values.byName('${map['step']}'),
      missing: [for (final label in map['missing'] as List) '$label'],
      rejected: map['rejected'] == true,
      contactCount: (map['contactCount'] as num).toInt(),
      lastContactAt: time('lastContactAtMs'),
      lastResult: UstaFollowUpResult.values
          .where((r) => r.wireName == map['lastResult'])
          .firstOrNull,
      due: map['due'] == true,
      nextContactAt: time('nextContactAtMs')!,
      unreachable: map['unreachable'] == true,
      sameNameApproved: map['sameNameApproved'] == true,
      message: '${map['message']}',
    );
  }

  final String providerId;
  final String name;

  /// E.164, empty when the account has no usable number.
  final String phone;
  final String email;
  final String city;
  final UstaFollowUpStep step;
  final List<String> missing;

  /// Something the usta sent was turned down.
  final bool rejected;
  final int contactCount;
  final DateTime? lastContactAt;
  final UstaFollowUpResult? lastResult;
  final bool due;
  final DateTime nextContactAt;
  final bool unreachable;
  final bool sameNameApproved;
  final String message;

  String get need => switch (step) {
        UstaFollowUpStep.documents =>
          '${rejected ? 'Reddedilen ya da eksik' : 'Eksik'} belge: ${missing.join(', ')}',
        UstaFollowUpStep.finance when rejected => 'Vergi/IBAN bilgisi reddedildi',
        _ => step.label,
      };
}

final ustaFollowUpServiceProvider = Provider<UstaFollowUpService>((ref) => UstaFollowUpService());

class UstaFollowUpService {
  Future<List<UstaFollowUp>> list() async {
    final result = await FirebaseFunctions.instance.httpsCallable('listUstaFollowUps').call<Map<dynamic, dynamic>>();
    return [for (final usta in result.data['ustas'] as List) UstaFollowUp.fromMap(usta as Map)];
  }

  Future<void> record(String providerId, UstaFollowUpResult result) => FirebaseFunctions.instance
      .httpsCallable('recordUstaFollowUp')
      .call<void>({'providerId': providerId, 'result': result.wireName});
}

final ustaFollowUpsProvider = FutureProvider.autoDispose<List<UstaFollowUp>>(
  (ref) => ref.watch(ustaFollowUpServiceProvider).list(),
);
