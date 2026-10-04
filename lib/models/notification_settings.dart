/// Per-event channel toggles stored under `notificationSettings.{event}`.
class NotificationChannelPreference {
  const NotificationChannelPreference({
    this.email = true,
    this.sms = false,
    this.inApp = true,
  });

  final bool email;
  final bool sms;
  final bool inApp;

  factory NotificationChannelPreference.fromMap(
    Map<String, dynamic>? map, {
    required NotificationChannelPreference fallback,
  }) {
    if (map == null || map.isEmpty) return fallback;
    return NotificationChannelPreference(
      email: _readBool(map['email'], fallback.email),
      sms: _readBool(map['sms'], fallback.sms),
      inApp: _readBool(map['inApp'], fallback.inApp),
    );
  }

  Map<String, dynamic> toMap() {
    return {'email': email, 'sms': sms, 'inApp': inApp};
  }

  NotificationChannelPreference copyWith({
    bool? email,
    bool? sms,
    bool? inApp,
  }) {
    return NotificationChannelPreference(
      email: email ?? this.email,
      sms: sms ?? this.sms,
      inApp: inApp ?? this.inApp,
    );
  }

  NotificationChannelPreference copyWithChannel(String channelKey, bool value) {
    switch (channelKey) {
      case NotificationChannelKeys.email:
        return copyWith(email: value);
      case NotificationChannelKeys.sms:
        return copyWith(sms: value);
      case NotificationChannelKeys.inApp:
        return copyWith(inApp: value);
      default:
        return this;
    }
  }

  static bool _readBool(dynamic value, bool fallback) {
    return value is bool ? value : fallback;
  }
}

class NotificationEventKeys {
  NotificationEventKeys._();

  static const jobCreated = 'jobCreated';
  static const offerReceived = 'offerReceived';
  static const offerAccepted = 'offerAccepted';
  static const jobStatusChanged = 'jobStatusChanged';
  static const messageReceived = 'messageReceived';
  static const providerApplicationReceived = 'providerApplicationReceived';
  static const providerApplicationStatus = 'providerApplicationStatus';
  static const paymentStatus = 'paymentStatus';
  static const marketing = 'marketing';

  static const all = <String>[
    jobCreated,
    offerReceived,
    offerAccepted,
    jobStatusChanged,
    messageReceived,
    providerApplicationReceived,
    providerApplicationStatus,
    paymentStatus,
    marketing,
  ];
}

class NotificationChannelKeys {
  NotificationChannelKeys._();

  static const email = 'email';
  static const sms = 'sms';
  static const inApp = 'inApp';

  static const all = <String>[email, sms, inApp];
}

/// Full notification preference map for `users/{uid}.notificationSettings`.
class NotificationSettings {
  const NotificationSettings({
    this.jobCreated = const NotificationChannelPreference(
      email: true,
      sms: false,
      inApp: true,
    ),
    this.offerReceived = const NotificationChannelPreference(
      email: true,
      sms: true,
      inApp: true,
    ),
    this.offerAccepted = const NotificationChannelPreference(
      email: true,
      sms: true,
      inApp: true,
    ),
    this.jobStatusChanged = const NotificationChannelPreference(
      email: true,
      sms: true,
      inApp: true,
    ),
    this.messageReceived = const NotificationChannelPreference(
      email: false,
      sms: false,
      inApp: true,
    ),
    this.providerApplicationReceived = const NotificationChannelPreference(
      email: false,
      sms: false,
      inApp: true,
    ),
    this.providerApplicationStatus = const NotificationChannelPreference(
      email: true,
      sms: true,
      inApp: true,
    ),
    this.paymentStatus = const NotificationChannelPreference(
      email: true,
      sms: true,
      inApp: true,
    ),
    this.marketing = const NotificationChannelPreference(
      email: false,
      sms: false,
      inApp: false,
    ),
  });

  final NotificationChannelPreference jobCreated;
  final NotificationChannelPreference offerReceived;
  final NotificationChannelPreference offerAccepted;
  final NotificationChannelPreference jobStatusChanged;
  final NotificationChannelPreference messageReceived;
  final NotificationChannelPreference providerApplicationReceived;
  final NotificationChannelPreference providerApplicationStatus;
  final NotificationChannelPreference paymentStatus;
  final NotificationChannelPreference marketing;

  factory NotificationSettings.defaults() => const NotificationSettings();

  factory NotificationSettings.fromMap(Map<String, dynamic>? map) {
    final defaults = NotificationSettings.defaults();
    if (map == null || map.isEmpty) {
      return defaults;
    }

    return NotificationSettings(
      jobCreated: _parseEvent(
        map[NotificationEventKeys.jobCreated],
        defaults.jobCreated,
      ),
      offerReceived: _parseEvent(
        map[NotificationEventKeys.offerReceived],
        defaults.offerReceived,
      ),
      offerAccepted: _parseEvent(
        map[NotificationEventKeys.offerAccepted],
        defaults.offerAccepted,
      ),
      jobStatusChanged: _parseEvent(
        map[NotificationEventKeys.jobStatusChanged],
        defaults.jobStatusChanged,
      ),
      messageReceived: _parseEvent(
        map[NotificationEventKeys.messageReceived],
        defaults.messageReceived,
      ),
      providerApplicationReceived: _parseEvent(
        map[NotificationEventKeys.providerApplicationReceived],
        defaults.providerApplicationReceived,
      ),
      providerApplicationStatus: _parseEvent(
        map[NotificationEventKeys.providerApplicationStatus],
        defaults.providerApplicationStatus,
      ),
      paymentStatus: _parseEvent(
        map[NotificationEventKeys.paymentStatus],
        defaults.paymentStatus,
      ),
      marketing: _parseEvent(
        map[NotificationEventKeys.marketing],
        defaults.marketing,
      ),
    );
  }

  Map<String, dynamic> toMap() {
    return {
      NotificationEventKeys.jobCreated: jobCreated.toMap(),
      NotificationEventKeys.offerReceived: offerReceived.toMap(),
      NotificationEventKeys.offerAccepted: offerAccepted.toMap(),
      NotificationEventKeys.jobStatusChanged: jobStatusChanged.toMap(),
      NotificationEventKeys.messageReceived: messageReceived.toMap(),
      NotificationEventKeys.providerApplicationReceived:
          providerApplicationReceived.toMap(),
      NotificationEventKeys.providerApplicationStatus: providerApplicationStatus
          .toMap(),
      NotificationEventKeys.paymentStatus: paymentStatus.toMap(),
      NotificationEventKeys.marketing: marketing.toMap(),
    };
  }

  NotificationChannelPreference eventPreference(String eventKey) {
    switch (eventKey) {
      case NotificationEventKeys.jobCreated:
        return jobCreated;
      case NotificationEventKeys.offerReceived:
        return offerReceived;
      case NotificationEventKeys.offerAccepted:
        return offerAccepted;
      case NotificationEventKeys.jobStatusChanged:
        return jobStatusChanged;
      case NotificationEventKeys.messageReceived:
        return messageReceived;
      case NotificationEventKeys.providerApplicationReceived:
        return providerApplicationReceived;
      case NotificationEventKeys.providerApplicationStatus:
        return providerApplicationStatus;
      case NotificationEventKeys.paymentStatus:
        return paymentStatus;
      case NotificationEventKeys.marketing:
        return marketing;
      default:
        return NotificationChannelPreference.fromMap(
          null,
          fallback: NotificationChannelPreference(),
        );
    }
  }

  NotificationSettings withEventPreference(
    String eventKey,
    NotificationChannelPreference preference,
  ) {
    switch (eventKey) {
      case NotificationEventKeys.jobCreated:
        return copyWith(jobCreated: preference);
      case NotificationEventKeys.offerReceived:
        return copyWith(offerReceived: preference);
      case NotificationEventKeys.offerAccepted:
        return copyWith(offerAccepted: preference);
      case NotificationEventKeys.jobStatusChanged:
        return copyWith(jobStatusChanged: preference);
      case NotificationEventKeys.messageReceived:
        return copyWith(messageReceived: preference);
      case NotificationEventKeys.providerApplicationReceived:
        return copyWith(providerApplicationReceived: preference);
      case NotificationEventKeys.providerApplicationStatus:
        return copyWith(providerApplicationStatus: preference);
      case NotificationEventKeys.paymentStatus:
        return copyWith(paymentStatus: preference);
      case NotificationEventKeys.marketing:
        return copyWith(marketing: preference);
      default:
        return this;
    }
  }

  NotificationSettings updateChannel(
    String eventKey,
    String channelKey,
    bool value,
  ) {
    final current = eventPreference(eventKey);
    return withEventPreference(
      eventKey,
      current.copyWithChannel(channelKey, value),
    );
  }

  bool needsDefaultsMerge(Map<String, dynamic>? raw) {
    return mergeFromRaw(raw).writeNeeded;
  }

  /// Merges missing event/channel keys with defaults while preserving existing choices.
  static NotificationSettingsEnsureResult mergeFromRaw(
    Map<String, dynamic>? raw,
  ) {
    if (raw == null || raw.isEmpty) {
      return NotificationSettingsEnsureResult(
        settings: NotificationSettings.defaults(),
        writeNeeded: true,
        mode: NotificationSettingsEnsureMode.missingDefaults,
      );
    }

    final defaults = NotificationSettings.defaults();
    var writeNeeded = false;
    var hadPartial = false;

    NotificationChannelPreference mergeEvent(
      String eventKey,
      NotificationChannelPreference fallback,
    ) {
      final existing = raw[eventKey];
      if (existing is! Map) {
        writeNeeded = true;
        hadPartial = true;
        return fallback;
      }

      final map = Map<String, dynamic>.from(existing);
      var missingChannel = false;
      bool readChannel(String key, bool fallbackValue) {
        final value = map[key];
        if (value is bool) return value;
        missingChannel = true;
        return fallbackValue;
      }

      final merged = NotificationChannelPreference(
        email: readChannel(NotificationChannelKeys.email, fallback.email),
        sms: readChannel(NotificationChannelKeys.sms, fallback.sms),
        inApp: readChannel(NotificationChannelKeys.inApp, fallback.inApp),
      );

      if (missingChannel) {
        writeNeeded = true;
        hadPartial = true;
      }
      return merged;
    }

    final settings = NotificationSettings(
      jobCreated: mergeEvent(
        NotificationEventKeys.jobCreated,
        defaults.jobCreated,
      ),
      offerReceived: mergeEvent(
        NotificationEventKeys.offerReceived,
        defaults.offerReceived,
      ),
      offerAccepted: mergeEvent(
        NotificationEventKeys.offerAccepted,
        defaults.offerAccepted,
      ),
      jobStatusChanged: mergeEvent(
        NotificationEventKeys.jobStatusChanged,
        defaults.jobStatusChanged,
      ),
      messageReceived: mergeEvent(
        NotificationEventKeys.messageReceived,
        defaults.messageReceived,
      ),
      providerApplicationReceived: mergeEvent(
        NotificationEventKeys.providerApplicationReceived,
        defaults.providerApplicationReceived,
      ),
      providerApplicationStatus: mergeEvent(
        NotificationEventKeys.providerApplicationStatus,
        defaults.providerApplicationStatus,
      ),
      paymentStatus: mergeEvent(
        NotificationEventKeys.paymentStatus,
        defaults.paymentStatus,
      ),
      marketing: mergeEvent(
        NotificationEventKeys.marketing,
        defaults.marketing,
      ),
    );

    if (!writeNeeded) {
      return NotificationSettingsEnsureResult(
        settings: settings,
        writeNeeded: false,
        mode: NotificationSettingsEnsureMode.existingPreserved,
      );
    }

    return NotificationSettingsEnsureResult(
      settings: settings,
      writeNeeded: true,
      mode: hadPartial
          ? NotificationSettingsEnsureMode.partialDefaults
          : NotificationSettingsEnsureMode.missingDefaults,
    );
  }

  NotificationSettings copyWith({
    NotificationChannelPreference? jobCreated,
    NotificationChannelPreference? offerReceived,
    NotificationChannelPreference? offerAccepted,
    NotificationChannelPreference? jobStatusChanged,
    NotificationChannelPreference? messageReceived,
    NotificationChannelPreference? providerApplicationReceived,
    NotificationChannelPreference? providerApplicationStatus,
    NotificationChannelPreference? paymentStatus,
    NotificationChannelPreference? marketing,
  }) {
    return NotificationSettings(
      jobCreated: jobCreated ?? this.jobCreated,
      offerReceived: offerReceived ?? this.offerReceived,
      offerAccepted: offerAccepted ?? this.offerAccepted,
      jobStatusChanged: jobStatusChanged ?? this.jobStatusChanged,
      messageReceived: messageReceived ?? this.messageReceived,
      providerApplicationReceived:
          providerApplicationReceived ?? this.providerApplicationReceived,
      providerApplicationStatus:
          providerApplicationStatus ?? this.providerApplicationStatus,
      paymentStatus: paymentStatus ?? this.paymentStatus,
      marketing: marketing ?? this.marketing,
    );
  }

  static NotificationChannelPreference _parseEvent(
    dynamic raw,
    NotificationChannelPreference fallback,
  ) {
    if (raw is Map) {
      return NotificationChannelPreference.fromMap(
        Map<String, dynamic>.from(raw),
        fallback: fallback,
      );
    }
    if (raw is bool) {
      return fallback.copyWith(inApp: raw);
    }
    return fallback;
  }
}

/// UI metadata for notification settings table rows.
class NotificationSettingsRow {
  const NotificationSettingsRow({required this.eventKey, required this.label});

  final String eventKey;
  final String label;

  static const rows = <NotificationSettingsRow>[
    NotificationSettingsRow(
      eventKey: NotificationEventKeys.jobCreated,
      label: 'İş oluşturulduğunda',
    ),
    NotificationSettingsRow(
      eventKey: NotificationEventKeys.offerReceived,
      label: 'Teklif geldiğinde',
    ),
    NotificationSettingsRow(
      eventKey: NotificationEventKeys.offerAccepted,
      label: 'Teklif kabul edildiğinde',
    ),
    NotificationSettingsRow(
      eventKey: NotificationEventKeys.jobStatusChanged,
      label: 'İş durumu değiştiğinde',
    ),
    NotificationSettingsRow(
      eventKey: NotificationEventKeys.messageReceived,
      label: 'Yeni mesaj geldiğinde',
    ),
    NotificationSettingsRow(
      eventKey: NotificationEventKeys.providerApplicationStatus,
      label: 'Usta başvuru sonucu değiştiğinde',
    ),
    NotificationSettingsRow(
      eventKey: NotificationEventKeys.paymentStatus,
      label: 'Ödeme durumu değiştiğinde',
    ),
    NotificationSettingsRow(
      eventKey: NotificationEventKeys.marketing,
      label: 'Kampanya ve duyurular',
    ),
  ];
}

enum NotificationSettingsEnsureMode {
  missingDefaults,
  partialDefaults,
  existingPreserved,
}

class NotificationSettingsEnsureResult {
  const NotificationSettingsEnsureResult({
    required this.settings,
    required this.writeNeeded,
    required this.mode,
  });

  final NotificationSettings settings;
  final bool writeNeeded;
  final NotificationSettingsEnsureMode mode;
}
