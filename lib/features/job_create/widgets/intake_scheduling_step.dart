import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../models/job_intake_models.dart';
import 'intake_question_field.dart';

/// Scheduling step: intent, optional calendar date, and time range.
class IntakeSchedulingStep extends StatelessWidget {
  const IntakeSchedulingStep({
    super.key,
    required this.urgency,
    required this.preferredDateType,
    required this.preferredDate,
    required this.preferredTimeRange,
    required this.alternativeDate,
    required this.alternativeTimeRange,
    required this.onUrgencyChanged,
    required this.onPreferredDateTypeChanged,
    required this.onPreferredDateChanged,
    required this.onPreferredTimeRangeChanged,
    required this.onAlternativeDateChanged,
    required this.onAlternativeTimeRangeChanged,
    this.isFixedPriceOrder = false,
  });

  /// The usta has a day to answer: no request type and no "today".
  final bool isFixedPriceOrder;

  static const urgencyOptions = [
    IntakeOption(id: 'planli', label: 'Planlı İş'),
    IntakeOption(id: 'bugun_acil', label: 'Bugün Acil'),
    IntakeOption(id: 'discovery_only', label: 'Sadece Keşif İstiyorum'),
    IntakeOption(
      id: 'price_research_only',
      label: 'Sadece Fiyat Araştırması Yapıyorum',
    ),
  ];

  static const dateOptions = [
    IntakeOption(id: 'asap', label: 'En kısa zamanda'),
    IntakeOption(id: 'today', label: 'Bugün'),
    IntakeOption(id: 'tomorrow', label: 'Yarın'),
    IntakeOption(id: 'this_week', label: 'Bu hafta'),
    IntakeOption(id: 'pick_date', label: 'Tarih seç'),
  ];

  static const timeOptions = [
    IntakeOption(id: 'morning', label: '08:00 – 12:00'),
    IntakeOption(id: 'noon', label: '12:00 – 17:00'),
    IntakeOption(id: 'evening', label: '17:00 – 21:00'),
    IntakeOption(id: 'any_time', label: 'Fark etmez'),
  ];

  final String? urgency;
  final String? preferredDateType;
  final DateTime? preferredDate;
  final String? preferredTimeRange;
  final DateTime? alternativeDate;
  final String? alternativeTimeRange;
  final ValueChanged<String> onUrgencyChanged;
  final ValueChanged<String> onPreferredDateTypeChanged;
  final ValueChanged<DateTime?> onPreferredDateChanged;
  final ValueChanged<String> onPreferredTimeRangeChanged;
  final ValueChanged<DateTime?> onAlternativeDateChanged;
  final ValueChanged<String> onAlternativeTimeRangeChanged;

  bool get _isPriceResearch => urgency == 'price_research_only';
  bool get _isPlanned => urgency == 'planli';
  bool get _needsSchedule => _isPlanned && !_isPriceResearch;

  Future<void> _pickDate(
    BuildContext context, {
    required DateTime? current,
    required ValueChanged<DateTime?> onPicked,
  }) async {
    final now = DateTime.now();
    final first = DateTime(
      now.year,
      now.month,
      now.day + (isFixedPriceOrder ? 1 : 0),
    );
    final last = first.add(const Duration(days: 90));
    final picked = await showDatePicker(
      context: context,
      initialDate: current ?? first,
      firstDate: first,
      lastDate: last,
      helpText: 'Hizmet tarihi seçin',
      cancelText: 'Vazgeç',
      confirmText: 'Seç',
      builder: (context, child) {
        return Theme(
          data: Theme.of(context).copyWith(
            colorScheme: ColorScheme.dark(
              primary: AppTheme.accentMustard,
              onPrimary: Colors.black,
              surface: AppTheme.surfaceOlive,
              onSurface: AppTheme.textCream,
            ),
          ),
          child: child!,
        );
      },
    );
    if (picked != null) onPicked(picked);
  }

  String _formatDate(DateTime? date) {
    if (date == null) return 'Tarih seçilmedi';
    final d = date.day.toString().padLeft(2, '0');
    final m = date.month.toString().padLeft(2, '0');
    return '$d.$m.${date.year}';
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (!isFixedPriceOrder)
          IntakeOptionPicker(
            label: 'Talep türü',
            options: urgencyOptions,
            selectedId: urgency,
            onSelected: onUrgencyChanged,
          ),
        if (_isPriceResearch) ...[
          const SizedBox(height: 16),
          Text(
            'Bu seçenek hemen uygulanabilir bir iş oluşturmaz. Ustalardan fiyat '
            'araştırması toplanır; dilediğinizde gerçek iş talebine dönüştürebilirsiniz.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
              fontSize: 13,
              height: 1.4,
            ),
          ),
        ],
        if (_needsSchedule) ...[
          const SizedBox(height: 16),
          IntakeOptionPicker(
            label: 'Tercih edilen tarih',
            options: isFixedPriceOrder
                ? [
                    for (final option in dateOptions)
                      if (option.id != 'today') option,
                  ]
                : dateOptions,
            selectedId: preferredDateType,
            onSelected: onPreferredDateTypeChanged,
          ),
          if (preferredDateType == 'pick_date') ...[
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () => _pickDate(
                context,
                current: preferredDate,
                onPicked: onPreferredDateChanged,
              ),
              icon: Icon(
                Icons.calendar_month,
                color: AppTheme.accentMustard,
              ),
              label: Text(
                _formatDate(preferredDate),
                style: TextStyle(color: AppTheme.textCream),
              ),
              style: OutlinedButton.styleFrom(
                side: BorderSide(
                  color: AppTheme.accentMustard.withValues(alpha: 0.6),
                ),
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
            ),
          ],
          const SizedBox(height: 16),
          IntakeOptionPicker(
            label: 'Tercih edilen saat aralığı',
            options: timeOptions,
            selectedId: preferredTimeRange,
            onSelected: onPreferredTimeRangeChanged,
          ),
          const SizedBox(height: 16),
          Text(
            'Alternatif tarih (isteğe bağlı)',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: () => _pickDate(
              context,
              current: alternativeDate,
              onPicked: onAlternativeDateChanged,
            ),
            icon: Icon(
              Icons.event_available,
              color: AppTheme.accentMustard,
            ),
            label: Text(
              alternativeDate == null
                  ? 'Alternatif tarih ekle'
                  : _formatDate(alternativeDate),
              style: TextStyle(color: AppTheme.textCream),
            ),
            style: OutlinedButton.styleFrom(
              side: BorderSide(
                color: AppTheme.secondaryGrey.withValues(alpha: 0.45),
              ),
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
          ),
          if (alternativeDate != null) ...[
            const SizedBox(height: 12),
            IntakeOptionPicker(
              label: 'Alternatif saat aralığı',
              options: timeOptions,
              selectedId: alternativeTimeRange,
              onSelected: onAlternativeTimeRangeChanged,
            ),
          ],
        ] else if (!_isPriceResearch && urgency != null) ...[
          const SizedBox(height: 16),
          IntakeOptionPicker(
            label: 'Tercih edilen saat aralığı',
            options: timeOptions,
            selectedId: preferredTimeRange,
            onSelected: onPreferredTimeRangeChanged,
          ),
        ],
      ],
    );
  }
}

/// Human-readable scheduling labels for review screens.
class IntakeSchedulingLabels {
  IntakeSchedulingLabels._();

  static String urgencyLabel(String? id) {
    for (final opt in IntakeSchedulingStep.urgencyOptions) {
      if (opt.id == id) return opt.label;
    }
    return id ?? '-';
  }

  static String dateLabel(String? id) {
    for (final opt in IntakeSchedulingStep.dateOptions) {
      if (opt.id == id) return opt.label;
    }
    return id ?? '-';
  }

  static String timeLabel(String? id) {
    for (final opt in IntakeSchedulingStep.timeOptions) {
      if (opt.id == id) return opt.label;
    }
    return id ?? '-';
  }
}
