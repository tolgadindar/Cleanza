import 'package:flutter/foundation.dart';

import '../../features/job_create/job_intake_config.dart';
import '../../features/job_create/pest_control_intake_schema.dart';
import '../../models/job_card.dart';
import '../marketplace/category_id_registry.dart';
import '../marketplace/job_kind.dart';
import '../marketplace/address_visibility_policy.dart';
import '../marketplace/job_lifecycle.dart';
import '../marketplace/job_status_mapper.dart';

class JobDetailRow {
  const JobDetailRow({required this.label, required this.value});

  final String label;
  final String value;
}

/// Turkish labels/values for job fields shown to customers and providers.
class JobDisplayFormatter {
  JobDisplayFormatter._();

  static const _labelMap = {
    'category': 'Kategori',
    'serviceType': 'Hizmet Türü',
    'subCategory': 'Alt Kategori',
    'status': 'Durum',
    'offerStatus': 'Teklif Durumu',
    'city': 'İl',
    'district': 'İlçe',
    'neighborhood': 'Mahalle',
    'floor': 'Kat',
    'elevator': 'Asansör',
    'elevatorAvailable': 'Asansör',
    'parking': 'Park',
    'parkingAvailable': 'Park',
    'urgency': 'Aciliyet',
    'preferredDateType': 'Tarih',
    'preferredTimeRange': 'Saat',
    'datePreference': 'Tarih',
    'timePreference': 'Saat',
    'description': 'Açıklama',
    'phoneVerified': 'Telefon',
    'issue_location': 'Sorun Nerede?',
    'power_state': 'Elektrik Durumu',
    'panel_work': 'Pano/Sigorta İşlemi',
    'wiring_ready': 'Kablo/Tesisat Hazır mı?',
    'parts_ready': 'Malzeme Hazır mı?',
    'high_risk': 'Risk Durumu',
    'work_count': 'İşlem Adedi',
    'materialProvidedBy': 'Malzeme',
    'invoiceNeeded': 'Fatura',
    'propertyType': 'Mekan',
    'buildingAge': 'Bina Yaşı',
    'accessNote': 'Erişim Notu',
    'extraNotes': 'Ek Notlar',
    'siteAccessType': 'Erişim Tipi',
    'pest_type': 'Haşere türü',
    'property_type': 'Mekân türü',
    'affected_areas': 'Etkilenen alanlar',
    'area_size_m2': 'Alan büyüklüğü',
    'room_count': 'Oda sayısı',
    'infestation_level': 'Yoğunluk',
    'infestation_duration': 'Ne zamandır var',
    'previous_treatment': 'Önceki ilaçlama',
    'previous_treatment_note': 'Önceki ilaçlama notu',
    'special_conditions': 'Hassas durumlar',
    'service_goal': 'Hizmet amacı',
    'recurring_interest': 'Periyodik hizmet',
  };

  static const _valueMap = {
    'yes': 'Evet',
    'no': 'Hayır',
    'true': 'Evet',
    'false': 'Hayır',
    'none': 'Yok',
    'today': 'Bugün',
    'tomorrow': 'Yarın',
    'asap': 'En kısa zamanda',
    'morning': 'Sabah',
    'afternoon': 'Öğleden sonra',
    'noon': 'Öğlen',
    'evening': 'Akşam',
    'any_time': 'Fark etmez',
    'open': 'Teklif bekliyor',
    'waiting_offers': 'Teklif bekliyor',
    'pending_offers': 'Teklif bekliyor',
    'published': 'Yayında',
    'approved': 'Onaylandı',
    'pending': 'İncelemede',
    'pending_review': 'İncelemede',
    'rejected': 'Reddedildi',
    'suspended': 'Askıya alındı',
    'front': 'Kapı önü var',
    'none_parking': 'Park yok',
    'street': 'Yakında var',
    'hard': 'Park zor',
    'lot': 'Otopark var',
    'ground': 'Giriş kat',
    'hemen': 'Acil',
    'emergency': 'Acil',
    'planli': 'Planlı',
    'bugun_acil': 'Bugün acil',
    'discovery_only': 'Sadece keşif',
    'provider': 'Usta getirsin',
    'customer': 'Müşteri temin etti',
    'unsure': 'Emin değilim',
    'partial': 'Kısmen var',
    'breaker': 'Sigorta atıyor',
    'breaker_trip': 'Sigorta sürekli atıyor',
    'install_only': 'Sadece montaj',
    'living': 'Salon',
    'kitchen': 'Mutfak',
    'bathroom': 'Banyo',
    'room': 'Oda',
    'panel': 'Pano',
    'common': 'Apartman ortak alanı',
    'shop': 'Dükkan',
    'other': 'Diğer',
    'smell_smoke': 'Koku/duman var',
    'spark': 'Kıvılcım var',
    'burning': 'Yanık kokusu var',
    'water_contact': 'Su teması var',
    'no_risk': 'Risk yok',
    'power_state_none': 'Tamamen yok',
    'power_state_partial': 'Kısmen var',
    'power_state_tripping': 'Sigorta atıyor',
    'issue_location_living': 'Salon',
    'issue_location_kitchen': 'Mutfak',
    'issue_location_bathroom': 'Banyo',
    'issue_location_room': 'Oda',
    'issue_location_panel': 'Pano',
    'issue_location_common': 'Apartman ortak alanı',
    'issue_location_shop': 'Dükkan',
  };

  static const _compoundPrefixes = [
    'issue_location',
    'power_state',
    'high_risk',
  ];

  static String formatLabel(String key) {
    final normalized = key.trim();
    if (normalized.isEmpty) return normalized;

    final compound = _splitCompoundKey(normalized);
    if (compound != null) {
      return formatLabel(compound.$1);
    }

    if (_labelMap.containsKey(normalized)) {
      return _labelMap[normalized]!;
    }

    for (final config in JobIntakeConfig.all) {
      for (final question in config.questions) {
        if (question.id == normalized) return question.label;
      }
    }

    for (final question in PestControlIntakeSchema.questions) {
      if (question.id == normalized) return question.label;
    }

    if (kDebugMode) {
      debugPrint('[JobDisplayFormatter] unknownKey=$normalized');
    }
    return _humanizeKey(normalized);
  }

  static String formatValue(dynamic raw, {String? key}) {
    if (raw == null) return '-';
    if (raw is bool) return raw ? 'Evet' : 'Hayır';
    if (raw is num) return raw.toString();

    // Multi-choice answers (e.g. "Sorun Nerede?": ['kitchen', 'bathroom'])
    // are stored as a List — without this branch, `raw.toString()` below
    // stringifies the whole Dart List as "[kitchen, bathroom]" and none of
    // the per-item translation lookups match, leaking raw English option
    // ids straight to the customer/provider screen. Translate each item
    // through the same lookup as a single value, then join in Turkish.
    if (raw is Iterable) {
      final items = raw
          .map((item) => formatValue(item, key: key))
          .where((item) => item.isNotEmpty && item != '-')
          .toList();
      return items.isEmpty ? '-' : items.join(', ');
    }

    var text = raw.toString().trim();
    if (text.isEmpty) return '-';

    if (key != null) {
      final compound = _splitCompoundKey(key);
      if (compound != null && (text == 'true' || text == compound.$2)) {
        text = compound.$2;
      }
    }

    if (key != null) {
      for (final question in PestControlIntakeSchema.questions) {
        if (question.id != key) continue;
        for (final option in question.options) {
          if (option.id == text) return option.label;
        }
      }
      for (final config in JobIntakeConfig.all) {
        for (final question in config.questions) {
          if (question.id != key) continue;
          for (final option in question.options) {
            if (option.id == text) return option.label;
          }
        }
      }
    }

    final direct = _valueMap[text] ?? _valueMap[text.toLowerCase()];
    if (direct != null) return direct;

    final compoundValue = _valueMap['${key}_$text'] ?? _valueMap[text];
    if (compoundValue != null) return compoundValue;

    if (key != null) {
      final prefixed = '${key}_$text';
      final prefixedValue = _valueMap[prefixed];
      if (prefixedValue != null) return prefixedValue;
    }

    for (final config in JobIntakeConfig.all) {
      for (final question in config.questions) {
        for (final option in question.options) {
          if (option.id == text) return option.label;
        }
      }
    }

    if (kDebugMode && _looksInternal(text)) {
      debugPrint(
        '[JobDisplayFormatter] unknownValue=$text key=${key ?? 'null'}',
      );
    }

    if (text.contains('_')) return 'Belirtilmedi';

    return _humanizeKey(text);
  }

  static List<JobDetailRow> formatJobDetailRows(
    JobCard job, {
    Set<String> skipKeys = const {},
    String? viewerUid,
    bool isCustomerViewer = false,
  }) {
    final rows = <JobDetailRow>[];
    final usedKeys = <String>{};
    final hideSensitive =
        viewerUid != null &&
        !AddressVisibilityPolicy.canViewFullAddress(
          job,
          viewerUid: viewerUid,
          isCustomerViewer: isCustomerViewer,
        );

    void addRow(String key, dynamic value) {
      if (skipKeys.contains(key)) return;
      if (hideSensitive && AddressVisibilityPolicy.isSensitiveFieldKey(key))
        return;
      if (value == null || value.toString().trim().isEmpty) return;
      if (usedKeys.contains(key)) return;
      usedKeys.add(key);
      rows.add(
        JobDetailRow(
          label: formatLabel(key),
          value: formatValue(value, key: key),
        ),
      );
    }

    addRow('category', job.category);
    addRow('serviceType', job.serviceType ?? job.subCategory);
    if (CategoryIdRegistry.canonicalKey(job.categoryId ?? '') ==
        'pest_control') {
      addRow('pest_type', job.answers?['pest_type'] ?? job.serviceType);
      addRow('property_type', job.answers?['property_type']);
      addRow('affected_areas', job.answers?['affected_areas']);
      addRow('area_size_m2', job.answers?['area_size_m2']);
      addRow('infestation_level', job.answers?['infestation_level']);
      addRow('service_goal', job.answers?['service_goal']);
    }
    addRow('city', job.city);
    addRow('district', job.district);
    if (!hideSensitive) {
      addRow('neighborhood', job.neighborhood);
      addRow('floor', job.floor);
    } else {
      final neighborhood = AddressVisibilityPolicy.safeNeighborhoodLabel(
        job.neighborhood,
      );
      if (neighborhood != null) {
        addRow('neighborhood', neighborhood);
      }
    }
    addRow('urgency', formatUrgencyLabel(job));
    addRow('elevatorAvailable', job.elevatorAvailable);
    addRow('parkingAvailable', job.parkingAvailable);
    addRow('materialProvidedBy', job.materialProvidedBy);
    addRow('propertyType', job.propertyType);
    addRow('buildingAge', job.buildingAge);
    addRow('preferredDateType', job.preferredDateType);
    addRow('preferredTimeRange', job.preferredTimeRange);

    final site = job.siteConditions;
    if (site != null) {
      for (final entry in site.entries) {
        if ([
          'floor',
          'elevatorAvailable',
          'parkingAvailable',
          'propertyType',
        ].contains(entry.key)) {
          continue;
        }
        addRow(entry.key, entry.value);
      }
    }

    const skipAnswerKeys = {
      'serviceType',
      'urgency',
      'requestIntent',
      'preferredDateType',
      'preferredTimeRange',
      'materialProvidedBy',
      'invoiceNeeded',
      'extraNotes',
    };

    final answers = job.answers;
    if (answers != null) {
      for (final entry in answers.entries) {
        if (skipAnswerKeys.contains(entry.key)) continue;
        addRow(entry.key, entry.value);
      }
    }

    return rows;
  }

  static String formatOfferStatus(String? raw) {
    return JobStatusMapper.turkishLabel(raw);
  }

  static String formatJobStatus(JobCard job) {
    return JobStatusMapper.turkishLabelForJob(job);
  }

  static String formatUrgencyLabel(JobCard job) {
    return JobStatusMapper.urgencyLabel(job);
  }

  static String formatDetailTitle(JobCard job) {
    return '${job.category} - ${job.displayServiceType}';
  }

  static String formatDatePreference(String? raw) {
    return formatValue(raw, key: 'preferredDateType');
  }

  static String formatTimePreference(String? raw) {
    return formatValue(raw, key: 'preferredTimeRange');
  }

  static String formatServiceLine(JobCard job) {
    return formatDetailTitle(job);
  }

  static String formatLocationSummary(
    JobCard job, {
    String? viewerUid,
    bool isCustomer = false,
  }) {
    if (isCustomer ||
        AddressVisibilityPolicy.isJobCustomer(job, viewerUid) ||
        AddressVisibilityPolicy.canViewFullAddress(job, viewerUid: viewerUid)) {
      return AddressVisibilityPolicy.locationLabel(
        job,
        viewerUid: viewerUid,
        isCustomerViewer: isCustomer,
      );
    }
    return AddressVisibilityPolicy.providerLocationChipLabel(job);
  }

  static (String, String)? _splitCompoundKey(String key) {
    for (final prefix in _compoundPrefixes) {
      if (key == prefix) return null;
      if (key.startsWith('${prefix}_')) {
        return (prefix, key.substring(prefix.length + 1));
      }
    }
    return null;
  }

  static String _humanizeKey(String value) {
    return value
        .replaceAll('_', ' ')
        .split(' ')
        .where((part) => part.isNotEmpty)
        .map(
          (part) => part.length == 1
              ? part.toUpperCase()
              : '${part[0].toUpperCase()}${part.substring(1)}',
        )
        .join(' ');
  }

  static bool _looksInternal(String value) {
    final lower = value.toLowerCase();
    return lower.contains('_') ||
        lower == 'yes' ||
        lower == 'no' ||
        lower == 'true' ||
        lower == 'false' ||
        lower == 'today' ||
        lower == 'morning';
  }
}
