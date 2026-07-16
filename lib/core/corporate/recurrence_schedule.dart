/// Recurrence intervals for corporate maintenance / pest plans.
enum RecurrenceInterval {
  monthly,
  everyThreeMonths,
  everySixMonths,
  yearly,
  custom,
}

extension RecurrenceIntervalX on RecurrenceInterval {
  String get storageKey {
    switch (this) {
      case RecurrenceInterval.monthly:
        return 'monthly';
      case RecurrenceInterval.everyThreeMonths:
        return 'every_three_months';
      case RecurrenceInterval.everySixMonths:
        return 'every_six_months';
      case RecurrenceInterval.yearly:
        return 'yearly';
      case RecurrenceInterval.custom:
        return 'custom';
    }
  }

  String get labelTr {
    switch (this) {
      case RecurrenceInterval.monthly:
        return 'Aylık';
      case RecurrenceInterval.everyThreeMonths:
        return '3 ayda bir';
      case RecurrenceInterval.everySixMonths:
        return '6 ayda bir';
      case RecurrenceInterval.yearly:
        return 'Yıllık';
      case RecurrenceInterval.custom:
        return 'Özel aralık';
    }
  }

  int get defaultMonthStep {
    switch (this) {
      case RecurrenceInterval.monthly:
        return 1;
      case RecurrenceInterval.everyThreeMonths:
        return 3;
      case RecurrenceInterval.everySixMonths:
        return 6;
      case RecurrenceInterval.yearly:
        return 12;
      case RecurrenceInterval.custom:
        return 0;
    }
  }

  static RecurrenceInterval fromKey(String? raw) {
    switch ((raw ?? '').trim()) {
      case 'every_three_months':
        return RecurrenceInterval.everyThreeMonths;
      case 'every_six_months':
        return RecurrenceInterval.everySixMonths;
      case 'yearly':
        return RecurrenceInterval.yearly;
      case 'custom':
        return RecurrenceInterval.custom;
      case 'monthly':
      default:
        return RecurrenceInterval.monthly;
    }
  }
}

enum MaintenancePlanStatus { active, paused, cancelled }

extension MaintenancePlanStatusX on MaintenancePlanStatus {
  String get storageKey {
    switch (this) {
      case MaintenancePlanStatus.active:
        return 'active';
      case MaintenancePlanStatus.paused:
        return 'paused';
      case MaintenancePlanStatus.cancelled:
        return 'cancelled';
    }
  }

  String get labelTr {
    switch (this) {
      case MaintenancePlanStatus.active:
        return 'Aktif';
      case MaintenancePlanStatus.paused:
        return 'Duraklatıldı';
      case MaintenancePlanStatus.cancelled:
        return 'İptal';
    }
  }

  static MaintenancePlanStatus fromKey(String? raw) {
    switch ((raw ?? '').trim()) {
      case 'paused':
        return MaintenancePlanStatus.paused;
      case 'cancelled':
        return MaintenancePlanStatus.cancelled;
      case 'active':
      default:
        return MaintenancePlanStatus.active;
    }
  }

  bool get allowsOccurrenceGeneration => this == MaintenancePlanStatus.active;
}

/// Pure date/recurrence math — timezone-aware via explicit [timeZoneOffset].
class RecurrenceSchedule {
  const RecurrenceSchedule({
    required this.interval,
    this.customIntervalDays,
    this.timeZoneOffset = Duration.zero,
    this.anchorLocalTime = const Duration(hours: 9),
  });

  final RecurrenceInterval interval;

  /// Required when [interval] is [RecurrenceInterval.custom] (days between runs).
  final int? customIntervalDays;

  /// Offset from UTC for the organization's local calendar day.
  final Duration timeZoneOffset;

  /// Local time-of-day for scheduled occurrence (default 09:00).
  final Duration anchorLocalTime;

  factory RecurrenceSchedule.fromMap(Map<String, dynamic>? map) {
    if (map == null) {
      return const RecurrenceSchedule(interval: RecurrenceInterval.monthly);
    }
    final offsetMinutes = map['timeZoneOffsetMinutes'];
    final anchorMinutes = map['anchorLocalMinutes'];
    return RecurrenceSchedule(
      interval: RecurrenceIntervalX.fromKey(map['interval']?.toString()),
      customIntervalDays: map['customIntervalDays'] is num
          ? (map['customIntervalDays'] as num).toInt()
          : int.tryParse(map['customIntervalDays']?.toString() ?? ''),
      timeZoneOffset: Duration(
        minutes: offsetMinutes is num
            ? offsetMinutes.toInt()
            : int.tryParse(offsetMinutes?.toString() ?? '') ?? 0,
      ),
      anchorLocalTime: Duration(
        minutes: anchorMinutes is num
            ? anchorMinutes.toInt()
            : int.tryParse(anchorMinutes?.toString() ?? '') ?? 9 * 60,
      ),
    );
  }

  Map<String, dynamic> toMap() => {
    'interval': interval.storageKey,
    if (customIntervalDays != null) 'customIntervalDays': customIntervalDays,
    'timeZoneOffsetMinutes': timeZoneOffset.inMinutes,
    'anchorLocalMinutes': anchorLocalTime.inMinutes,
  };

  /// Calendar date key in the plan's local timezone: `yyyy-MM-dd`.
  String localDateKey(DateTime utcOrLocal) {
    final local = utcOrLocal.toUtc().add(timeZoneOffset);
    final y = local.year.toString().padLeft(4, '0');
    final m = local.month.toString().padLeft(2, '0');
    final d = local.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  DateTime _localMidnight(DateTime any) {
    final local = any.toUtc().add(timeZoneOffset);
    return DateTime.utc(local.year, local.month, local.day);
  }

  DateTime _toUtcFromLocalDate(DateTime localDate) {
    final withTime = DateTime.utc(
      localDate.year,
      localDate.month,
      localDate.day,
    ).add(anchorLocalTime);
    return withTime.subtract(timeZoneOffset);
  }

  /// Next occurrence after [from] (exclusive of same local day if already run).
  DateTime nextOccurrenceUtc({
    required DateTime from,
    required DateTime? lastOccurrenceUtc,
    required DateTime planStartUtc,
  }) {
    final base = lastOccurrenceUtc ?? planStartUtc;
    final baseLocal = _localMidnight(base);
    DateTime candidateLocal;

    if (interval == RecurrenceInterval.custom) {
      final days = customIntervalDays ?? 0;
      if (days <= 0) {
        throw ArgumentError(
          'customIntervalDays must be > 0 for custom interval',
        );
      }
      candidateLocal = baseLocal.add(Duration(days: days));
    } else {
      final months = interval.defaultMonthStep;
      candidateLocal = _addMonthsClamped(baseLocal, months);
    }

    // If candidate is still on/before [from] local day, advance once more.
    final fromLocal = _localMidnight(from);
    while (!candidateLocal.isAfter(fromLocal)) {
      if (interval == RecurrenceInterval.custom) {
        candidateLocal = candidateLocal.add(
          Duration(days: customIntervalDays ?? 1),
        );
      } else {
        candidateLocal = _addMonthsClamped(
          candidateLocal,
          interval.defaultMonthStep,
        );
      }
    }

    return _toUtcFromLocalDate(candidateLocal);
  }

  /// First occurrence on/after plan start (for initial nextOccurrenceDate).
  DateTime firstOccurrenceUtc({required DateTime planStartUtc}) {
    final startLocal = _localMidnight(planStartUtc);
    return _toUtcFromLocalDate(startLocal);
  }

  /// Month add with day clamp (Jan 31 + 1 month → Feb 28/29).
  static DateTime _addMonthsClamped(DateTime localDate, int months) {
    final totalMonths = localDate.year * 12 + (localDate.month - 1) + months;
    final year = totalMonths ~/ 12;
    final month = totalMonths % 12 + 1;
    final maxDay = _daysInMonth(year, month);
    final day = localDate.day > maxDay ? maxDay : localDate.day;
    return DateTime.utc(year, month, day);
  }

  static int _daysInMonth(int year, int month) {
    return DateTime.utc(year, month + 1, 0).day;
  }

  /// Date-boundary: generation day is the local calendar date of [now].
  bool isDue({required DateTime nowUtc, required DateTime nextOccurrenceUtc}) {
    final nowKey = localDateKey(nowUtc);
    final nextKey = localDateKey(nextOccurrenceUtc);
    return nowKey.compareTo(nextKey) >= 0;
  }
}

/// Deterministic occurrence identity — prevents duplicate generation.
class OccurrenceIdempotency {
  OccurrenceIdempotency._();

  /// Stable doc id: `{planId}_{yyyy-MM-dd}` in plan local timezone.
  static String occurrenceId({
    required String planId,
    required String localDateKey,
  }) => '${planId}_$localDateKey';

  static String workPackageId({
    required String occurrenceId,
    required String categoryId,
  }) => '${occurrenceId}__$categoryId';

  static String projectLinkKey({
    required String planId,
    required String localDateKey,
  }) => 'plan:$planId:occ:$localDateKey';
}
