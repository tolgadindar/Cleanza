import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/errors/safe_user_error.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/communication_consent.dart';
import '../models/notification_settings.dart';
import '../services/notification_dispatch_service.dart';
import '../services/notification_settings_service.dart';
import '../utils/feedback_utils.dart';

class NotificationSettingsScreen extends ConsumerStatefulWidget {
  const NotificationSettingsScreen({super.key});

  @override
  ConsumerState<NotificationSettingsScreen> createState() =>
      _NotificationSettingsScreenState();
}

class _NotificationSettingsScreenState
    extends ConsumerState<NotificationSettingsScreen> {
  final NotificationSettingsService _service = NotificationSettingsService();

  NotificationSettings _settings = NotificationSettings.defaults();
  CommunicationConsent _consent = CommunicationConsent.defaults();
  bool _isLoading = true;
  bool _isSaving = false;
  bool _isAdmin = false;
  bool _isRepairingAll = false;
  bool _isSendingTestEmail = false;

  @override
  void initState() {
    super.initState();
    _loadSettings();
  }

  Future<void> _loadSettings() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) {
      if (mounted) setState(() => _isLoading = false);
      return;
    }

    final settings = await _service.ensureUserNotificationSettings(user.uid);
    final consent = await _service.getCommunicationConsent(user.uid);
    final isAdmin = await _service.isActiveAdmin(user.uid);
    if (!mounted) return;
    setState(() {
      _settings = settings;
      _consent = consent;
      _isAdmin = isAdmin;
      _isLoading = false;
    });
  }

  bool get _isPhoneVerified {
    return ref.read(currentUserModelProvider).valueOrNull?.isPhoneVerified ==
        true;
  }

  Future<void> _onChannelChanged({
    required String eventKey,
    required String channelKey,
    required bool value,
  }) async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || _isSaving) return;

    if (channelKey == NotificationChannelKeys.sms &&
        value &&
        !_isPhoneVerified) {
      showThemedSnackBar(
        context,
        'SMS bildirimi almak için telefon numaranızı doğrulamalısınız.',
        type: FeedbackType.warning,
      );
      return;
    }

    final previous = _settings;
    final next = _settings.updateChannel(eventKey, channelKey, value);
    setState(() {
      _settings = next;
      _isSaving = true;
    });

    try {
      await _service.updateNotificationChannel(
        user.uid,
        eventKey,
        channelKey,
        value,
        current: previous,
      );
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'Bildirim ayarları güncellendi.',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _settings = previous);
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Future<void> _onConsentChanged({
    required bool marketingEmail,
    required bool marketingSms,
    required bool transactionalSms,
  }) async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || _isSaving) return;

    if (marketingSms && !_isPhoneVerified) {
      showThemedSnackBar(
        context,
        'Kampanya SMS’leri için telefon numaranızı doğrulamalısınız.',
        type: FeedbackType.warning,
      );
      return;
    }

    if (transactionalSms && !_isPhoneVerified) {
      showThemedSnackBar(
        context,
        'Operasyonel SMS bildirimleri için telefon numaranızı doğrulamalısınız.',
        type: FeedbackType.warning,
      );
      return;
    }

    final previous = _consent;
    final next = _consent.copyWith(
      marketingEmail: marketingEmail,
      marketingSms: marketingSms,
      transactionalSms: transactionalSms,
    );
    setState(() {
      _consent = next;
      _isSaving = true;
    });

    try {
      await _service.updateCommunicationConsent(user.uid, next);
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'İletişim izinleri güncellendi.',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _consent = previous);
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Future<void> _sendTestEmailNotification() async {
    if (_isSendingTestEmail) return;
    setState(() => _isSendingTestEmail = true);
    try {
      final result = await NotificationDispatchService()
          .sendTestEmailNotification();
      if (!mounted) return;
      final status = result['status'] as String? ?? 'unknown';
      if (status == 'sent') {
        showThemedSnackBar(
          context,
          'Test e-postası gönderildi.',
          type: FeedbackType.success,
        );
      } else if (status == 'failed') {
        showThemedSnackBar(
          context,
          'Test e-postası gönderilemedi. SMTP ayarlarını kontrol edin.',
          type: FeedbackType.error,
        );
      } else {
        showThemedSnackBar(
          context,
          'E-posta yapılandırması eksik. Yönetici SMTP ayarlarını kontrol etmeli.',
          type: FeedbackType.warning,
        );
      }
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _isSendingTestEmail = false);
    }
  }

  Future<void> _repairAllUserNotificationSettings() async {
    if (!_isAdmin || _isRepairingAll) return;

    setState(() => _isRepairingAll = true);
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('repairAllUserNotificationSettings')
          .call();
      if (!mounted) return;
      final data = result.data;
      final processed = data is Map ? data['processed'] : null;
      final repaired = data is Map ? data['repaired'] : null;
      showThemedSnackBar(
        context,
        'Onarım tamamlandı. İşlenen: $processed, güncellenen: $repaired',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _isRepairingAll = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Bildirim Ayarları'),
      body: _isLoading
          ? Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            )
          : ListView(
              padding: EdgeInsets.fromLTRB(16.w, 8.h, 16.w, 32.h),
              children: [
                Text(
                  'Hangi olaylarda hangi kanaldan bildirim almak istediğinizi seçin.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    fontSize: 13,
                    height: 1.45,
                  ),
                ),
                SizedBox(height: 16.h),
                _settingsTable(),
                SizedBox(height: 24.h),
                _consentSection(),
                if (kDebugMode) ...[
                  SizedBox(height: 24.h),
                  OutlinedButton(
                    onPressed: _isSendingTestEmail
                        ? null
                        : _sendTestEmailNotification,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.accentMustard,
                      side: BorderSide(
                        color: AppTheme.accentMustard.withValues(alpha: 0.6),
                      ),
                    ),
                    child: _isSendingTestEmail
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text('E-posta testi gönder'),
                  ),
                ],
                if (_isAdmin && kDebugMode) ...[
                  SizedBox(height: 12.h),
                  OutlinedButton(
                    onPressed: _isRepairingAll
                        ? null
                        : _repairAllUserNotificationSettings,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.accentMustard,
                      side: BorderSide(
                        color: AppTheme.accentMustard.withValues(alpha: 0.6),
                      ),
                    ),
                    child: _isRepairingAll
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text('Bildirim Ayarlarını Onar'),
                  ),
                ],
              ],
            ),
    );
  }

  Widget _consentSection() {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.25),
        ),
      ),
      padding: EdgeInsets.all(16.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'İletişim İzinleri',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            'Kampanya ve duyuru bildirimleri için açık rızanız gerekir.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              fontSize: 12,
              height: 1.4,
            ),
          ),
          SizedBox(height: 12.h),
          _consentRow(
            label: 'Kampanya e-postaları',
            value: _consent.marketingEmail,
            onChanged: (value) => _onConsentChanged(
              marketingEmail: value,
              marketingSms: _consent.marketingSms,
              transactionalSms: _consent.transactionalSms,
            ),
          ),
          _consentRow(
            label: 'Kampanya SMS’leri',
            value: _consent.marketingSms,
            onChanged: (value) => _onConsentChanged(
              marketingEmail: _consent.marketingEmail,
              marketingSms: value,
              transactionalSms: _consent.transactionalSms,
            ),
          ),
          _consentRow(
            label: 'Operasyonel SMS bildirimleri',
            value: _consent.transactionalSms,
            onChanged: (value) => _onConsentChanged(
              marketingEmail: _consent.marketingEmail,
              marketingSms: _consent.marketingSms,
              transactionalSms: value,
            ),
          ),
        ],
      ),
    );
  }

  Widget _consentRow({
    required String label,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    return Padding(
      padding: EdgeInsets.symmetric(vertical: 6.h),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(color: AppTheme.textCream, fontSize: 13),
            ),
          ),
          _channelSwitch(value: value, onChanged: onChanged),
        ],
      ),
    );
  }

  Widget _settingsTable() {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.25),
        ),
      ),
      child: Column(
        children: [
          _tableHeader(),
          for (var i = 0; i < NotificationSettingsRow.rows.length; i++) ...[
            if (i > 0)
              Divider(
                height: 1,
                color: AppTheme.secondaryGrey.withValues(alpha: 0.2),
              ),
            _tableRow(NotificationSettingsRow.rows[i]),
          ],
        ],
      ),
    );
  }

  Widget _tableHeader() {
    TextStyle headerStyle = TextStyle(
      color: AppTheme.textCream.withValues(alpha: 0.75),
      fontSize: 12,
      fontWeight: FontWeight.w700,
    );

    return Padding(
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 12.h),
      child: Row(
        children: [
          Expanded(flex: 5, child: Text('Olay', style: headerStyle)),
          Expanded(
            flex: 2,
            child: Center(
              child: Text(
                'E-posta',
                style: headerStyle,
                textAlign: TextAlign.center,
              ),
            ),
          ),
          Expanded(
            flex: 2,
            child: Center(
              child: Text(
                'SMS',
                style: headerStyle,
                textAlign: TextAlign.center,
              ),
            ),
          ),
          Expanded(
            flex: 2,
            child: Center(
              child: Text(
                'Uygulama',
                style: headerStyle,
                textAlign: TextAlign.center,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _tableRow(NotificationSettingsRow row) {
    final preference = _settings.eventPreference(row.eventKey);

    return Padding(
      padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 8.h),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Expanded(
            flex: 5,
            child: Text(
              row.label,
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 13,
                height: 1.35,
              ),
            ),
          ),
          Expanded(
            flex: 2,
            child: Center(
              child: _channelSwitch(
                value: preference.email,
                onChanged: (value) => _onChannelChanged(
                  eventKey: row.eventKey,
                  channelKey: NotificationChannelKeys.email,
                  value: value,
                ),
              ),
            ),
          ),
          Expanded(
            flex: 2,
            child: Center(
              child: _channelSwitch(
                value: preference.sms,
                onChanged: (value) => _onChannelChanged(
                  eventKey: row.eventKey,
                  channelKey: NotificationChannelKeys.sms,
                  value: value,
                ),
              ),
            ),
          ),
          Expanded(
            flex: 2,
            child: Center(
              child: _channelSwitch(
                value: preference.inApp,
                onChanged: (value) => _onChannelChanged(
                  eventKey: row.eventKey,
                  channelKey: NotificationChannelKeys.inApp,
                  value: value,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _channelSwitch({
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    return Transform.scale(
      scale: 0.85,
      child: Switch(
        value: value,
        onChanged: _isSaving ? null : onChanged,
        activeThumbColor: AppTheme.accentMustard,
        activeTrackColor: AppTheme.accentMustard.withValues(alpha: 0.45),
      ),
    );
  }
}
