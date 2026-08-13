import 'package:flutter/material.dart';

import '../../core/legal/release/cookie_preferences_service.dart';
import '../../core/theme/app_theme.dart';

/// Çerez tercih paneli — isteğe bağlı reddetmek hizmete erişimi engellemez.
class CookiePreferencesPanel extends StatefulWidget {
  const CookiePreferencesPanel({super.key, this.compact = false});

  final bool compact;

  @override
  State<CookiePreferencesPanel> createState() => _CookiePreferencesPanelState();
}

class _CookiePreferencesPanelState extends State<CookiePreferencesPanel> {
  CookiePreferences _prefs = const CookiePreferences(
    analyticsEnabled: false,
    preferencesEnabled: false,
    hasDecided: false,
  );
  var _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final p = await CookiePreferencesService.load();
    if (mounted) {
      setState(() {
        _prefs = p;
        _loading = false;
      });
    }
  }

  Future<void> _save(CookiePreferences next) async {
    await CookiePreferencesService.save(next);
    if (mounted) setState(() => _prefs = next);
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Çerez tercihleri kaydedildi')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const SizedBox(
        height: 24,
        child: Center(
          child: SizedBox(
            width: 18,
            height: 18,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
        ),
      );
    }

    if (widget.compact) {
      return TextButton(
        onPressed: () => _showFullPanel(context),
        child: const Text(
          'Çerez tercihleri',
          style: TextStyle(color: AppTheme.accentMustard, fontSize: 12),
        ),
      );
    }

    return _panelBody(context);
  }

  void _showFullPanel(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppTheme.surfaceOlive,
      showDragHandle: true,
      builder: (ctx) =>
          Padding(padding: const EdgeInsets.all(16), child: _panelBody(ctx)),
    );
  }

  Widget _panelBody(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        const Text(
          'Çerez Ayarları',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.bold,
            fontSize: 16,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          'Zorunlu çerezler hizmetin çalışması için gereklidir. '
          'İsteğe bağlı çerezleri reddetmek uygulamayı kullanmanızı engellemez.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.75),
            fontSize: 12,
            height: 1.35,
          ),
        ),
        const SizedBox(height: 12),
        SwitchListTile(
          title: const Text(
            'Analitik çerezler',
            style: TextStyle(color: AppTheme.textCream, fontSize: 14),
          ),
          subtitle: Text(
            'Performans ölçümü (isteğe bağlı)',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.65),
              fontSize: 12,
            ),
          ),
          value: _prefs.analyticsEnabled,
          activeThumbColor: AppTheme.accentMustard,
          onChanged: (v) =>
              setState(() => _prefs = _prefs.copyWith(analyticsEnabled: v)),
        ),
        SwitchListTile(
          title: const Text(
            'Tercih çerezleri',
            style: TextStyle(color: AppTheme.textCream, fontSize: 14),
          ),
          subtitle: Text(
            'Arayüz tercihlerini hatırlama (isteğe bağlı)',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.65),
              fontSize: 12,
            ),
          ),
          value: _prefs.preferencesEnabled,
          activeThumbColor: AppTheme.accentMustard,
          onChanged: (v) =>
              setState(() => _prefs = _prefs.copyWith(preferencesEnabled: v)),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: () => _save(
                  _prefs.copyWith(
                    analyticsEnabled: false,
                    preferencesEnabled: false,
                    hasDecided: true,
                  ),
                ),
                child: const Text('Yalnızca zorunlu'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton(
                onPressed: () => _save(_prefs.copyWith(hasDecided: true)),
                child: const Text('Seçilenleri kabul'),
              ),
            ),
          ],
        ),
        TextButton(
          onPressed: () => _save(
            _prefs.copyWith(
              analyticsEnabled: false,
              preferencesEnabled: false,
              hasDecided: true,
            ),
          ),
          child: const Text('İsteğe bağlıları reddet'),
        ),
      ],
    );
  }
}
