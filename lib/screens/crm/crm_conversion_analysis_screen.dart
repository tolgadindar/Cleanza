import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../models/staff_model.dart';
import '../../services/pricing_service.dart';

/// Standalone "Dönüşüm Analizi" CRM section — GA4 + Meta Ads snapshot, daily
/// traffic trend, and the guest→auth→job funnel (where customers/ustas drop
/// off). Was previously a tab inside CrmPricingGrowthScreen; promoted to its
/// own section (2026-10-21) so it doesn't require navigating through
/// "Fiyatlandırma ve Büyüme" first. Backend call (getGrowthDashboardSnapshot)
/// is unchanged and shared — see functions/src/growth/growth_dashboard.ts.
class CrmConversionAnalysisScreen extends StatefulWidget {
  const CrmConversionAnalysisScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmConversionAnalysisScreen> createState() =>
      _CrmConversionAnalysisScreenState();
}

class _CrmConversionAnalysisScreenState
    extends State<CrmConversionAnalysisScreen> {
  final _service = PricingService();
  Map<String, dynamic>? _snapshot;
  bool _loading = false;
  String? _error;
  int _days = 7;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({int? days}) async {
    if (!CrmPermissionGuard.canGrowthAnalytics(widget.staff)) {
      setState(() => _error = 'Büyüme analitiği yetkisi gerekli.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
      if (days != null) _days = days;
    });
    try {
      final snapshot = await _service.getGrowthDashboardSnapshot(days: _days);
      setState(() {
        _snapshot = snapshot;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Veriler yüklenemedi: $e';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canGrowthAnalytics(widget.staff)) {
      return Scaffold(
        appBar: CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.admin,
          title: 'Dönüşüm Analizi',
        ),
        body: const Center(child: Text('Büyüme analitiği yetkisi gerekli.')),
      );
    }
    // Same Android-vs-Web decoding gap as the list casts below — a direct
    // `as Map<String, dynamic>?` throws on Android when the nested value
    // arrives as Map<Object?, Object?>.
    final ga4RawMap = _snapshot?['ga4'] as Map?;
    final ga4 = ga4RawMap == null ? null : Map<String, dynamic>.from(ga4RawMap);
    final metaAdsRawMap = _snapshot?['metaAds'] as Map?;
    final metaAds = metaAdsRawMap == null
        ? null
        : Map<String, dynamic>.from(metaAdsRawMap);
    return Scaffold(
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Dönüşüm Analizi',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            children: [
              ChoiceChip(
                avatar: const Icon(Icons.view_week_outlined, size: 18),
                label: const Text('Son 7 gün'),
                selected: _days == 7,
                onSelected: (_) => _load(days: 7),
              ),
              const SizedBox(width: 8),
              ChoiceChip(
                avatar: const Icon(Icons.calendar_view_month_outlined, size: 18),
                label: const Text('Son 30 gün'),
                selected: _days == 30,
                onSelected: (_) => _load(days: 30),
              ),
              const SizedBox(width: 8),
              IconButton(
                tooltip: 'Yenile',
                onPressed: _loading ? null : () => _load(days: _days),
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
          if (_loading) const LinearProgressIndicator(),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Text(_error!, style: const TextStyle(color: Colors.red)),
            ),
          if (!_loading && _snapshot != null) ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(
                      children: [
                        Icon(Icons.language_outlined, size: 18),
                        SizedBox(width: 8),
                        Text(
                          'Web Trafiği (Google Analytics)',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    _buildGa4Content(ga4),
                  ],
                ),
              ),
            ),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(
                      children: [
                        Icon(Icons.campaign_outlined, size: 18),
                        SizedBox(width: 8),
                        Text(
                          'Meta Reklamları',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    _buildMetaAdsContent(metaAds),
                  ],
                ),
              ),
            ),
            if (ga4?['status'] == 'ok') ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Icon(Icons.show_chart_outlined, size: 18),
                          SizedBox(width: 8),
                          Text(
                            'Günlük Trafik Trendi',
                            style: TextStyle(fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      _buildDailyTrend(
                        (ga4?['dailyTrend'] as List? ?? [])
                            .map((e) => Map<String, dynamic>.from(e as Map))
                            .toList(),
                      ),
                    ],
                  ),
                ),
              ),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Icon(Icons.filter_alt_outlined, size: 18),
                          SizedBox(width: 8),
                          Text(
                            'Müşteri Hunisi — Nerede Terk Ediyorlar',
                            style: TextStyle(fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      _buildFunnel(
                        (ga4?['customerFunnel'] as List? ?? [])
                            .map((e) => Map<String, dynamic>.from(e as Map))
                            .toList(),
                      ),
                    ],
                  ),
                ),
              ),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Icon(Icons.engineering_outlined, size: 18),
                          SizedBox(width: 8),
                          Text(
                            'Usta Hunisi',
                            style: TextStyle(fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      _buildFunnel(
                        (ga4?['providerFunnel'] as List? ?? [])
                            .map((e) => Map<String, dynamic>.from(e as Map))
                            .toList(),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }

  static const _ga4EventLabels = <String, String>{
    'job_created': 'İş talebi oluşturuldu',
    'customer_signup_completed': 'Müşteri kaydı tamamlandı',
    'sign_up': 'Kayıt (Google/Apple)',
    'provider_lead_submitted': 'Usta ad formu',
    'job_published': 'İş yayınlandı',
  };

  Widget _buildGa4Content(Map<String, dynamic>? ga4) {
    final status = ga4?['status']?.toString();
    if (status == 'config_missing') {
      return const Text(
        'GA4 bağlantısı henüz kurulmadı: analytics.google.com\'daki '
        'servis hesabına mülk erişimi verilmesi gerekiyor.',
      );
    }
    if (status == 'failed' || ga4 == null) {
      return Text('Veri alınamadı (${ga4?['reason'] ?? 'bilinmeyen hata'}).');
    }
    final sessions = ga4['sessions'] ?? 0;
    final totalUsers = ga4['totalUsers'] ?? 0;
    // `cloud_functions` callable results decode nested lists/maps as
    // Map<Object?, Object?> on Android (native platform-channel JSON
    // bridge) while Flutter Web's JS interop already yields
    // Map<String, dynamic> — a direct List<Map<String, dynamic>>.from(...)
    // cast throws on Android only. Cast each element through `as Map`
    // first (matches staff_management_service.dart's established pattern).
    final events = (ga4['keyEvents'] as List? ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Oturum: $sessions · Kullanıcı: $totalUsers'),
        const SizedBox(height: 8),
        if (events.every((e) => (e['count'] as num? ?? 0) == 0))
          const Text(
            'Bu dönemde ölçülen önemli olay yok.',
            style: TextStyle(color: Colors.black54),
          )
        else
          ...events
              .where((e) => (e['count'] as num? ?? 0) > 0)
              .map(
                (e) => Text(
                  '${_ga4EventLabels[e['eventName']] ?? e['eventName']}: '
                  '${e['count']}',
                ),
              ),
      ],
    );
  }

  Widget _buildMetaAdsContent(Map<String, dynamic>? metaAds) {
    final status = metaAds?['status']?.toString();
    if (status == 'config_missing') {
      return const Text(
        'Meta reklam bağlantısı henüz kurulmadı: ads_read izinli bir '
        'erişim jetonu tanımlanması gerekiyor.',
      );
    }
    if (status == 'failed' || metaAds == null) {
      return Text(
        'Veri alınamadı (${metaAds?['reason'] ?? 'bilinmeyen hata'}).',
      );
    }
    final spend = (metaAds['spend'] as num? ?? 0).toStringAsFixed(2);
    final impressions = metaAds['impressions'] ?? 0;
    final clicks = metaAds['clicks'] ?? 0;
    final reach = metaAds['reach'] ?? 0;
    final results = metaAds['results'] ?? 0;
    if (impressions == 0 && clicks == 0) {
      return const Text('Bu dönemde yayında kampanya yok.');
    }
    final breakdown = (metaAds['actionsBreakdown'] as List? ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .where((e) => (e['count'] as num? ?? 0) > 0)
        .toList()
      ..sort(
        (a, b) =>
            (b['count'] as num).compareTo(a['count'] as num),
      );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Harcama: $spend TL · Gösterim: $impressions · Tıklama: $clicks · '
          'Erişim: $reach · Sonuç (JobCreated): $results',
        ),
        // "Sonuç" eşleşmesi JobCreated'ı bulamazsa (ör. Meta'nın action_type
        // adlandırması değişirse) personel kör kalmasın diye ham dökümü de
        // göster — 2026-10-26 red-team bulgusu: önceki sürüm tüm action
        // tiplerini (video izleme, beğeni vs.) tek sayıda topluyordu.
        if (results == 0 && breakdown.isNotEmpty) ...[
          const SizedBox(height: 4),
          Text(
            'JobCreated eşleşmedi — Meta\'nın döndürdüğü ham action tipleri:',
            style: TextStyle(color: Colors.black54, fontSize: 11),
          ),
          ...breakdown
              .take(8)
              .map(
                (e) => Text(
                  '  ${e['actionType']}: ${e['count']}',
                  style: const TextStyle(fontSize: 11, color: Colors.black54),
                ),
              ),
        ],
      ],
    );
  }

  Widget _buildDailyTrend(List<Map<String, dynamic>> trend) {
    if (trend.isEmpty) {
      return const Text(
        'Bu dönem için günlük veri yok.',
        style: TextStyle(color: Colors.black54),
      );
    }
    final maxSessions = trend
        .map((d) => (d['sessions'] as num? ?? 0).toDouble())
        .fold<double>(1, (a, b) => b > a ? b : a);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: trend.map((d) {
        final sessions = (d['sessions'] as num? ?? 0).toDouble();
        final widthFactor = maxSessions == 0
            ? 0.02
            : (sessions / maxSessions).clamp(0.02, 1.0);
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(
            children: [
              SizedBox(
                width: 76,
                child: Text(
                  d['date']?.toString() ?? '',
                  style: const TextStyle(fontSize: 11),
                ),
              ),
              Expanded(
                child: FractionallySizedBox(
                  alignment: Alignment.centerLeft,
                  widthFactor: widthFactor,
                  child: Container(
                    height: 10,
                    decoration: BoxDecoration(
                      color: Colors.teal,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              SizedBox(
                width: 60,
                child: Text(
                  '${d['sessions']} oturum',
                  style: const TextStyle(fontSize: 11),
                ),
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  Widget _buildFunnel(List<Map<String, dynamic>> steps) {
    if (steps.isEmpty) {
      return const Text(
        'Bu dönem için huni verisi yok.',
        style: TextStyle(color: Colors.black54),
      );
    }
    num? previousCount;
    final rows = <Widget>[];
    for (final s in steps) {
      final count = (s['count'] as num?) ?? 0;
      String? dropoffText;
      if (previousCount != null && previousCount > 0 && count < previousCount) {
        final dropoffPct = (1 - (count / previousCount)) * 100;
        dropoffText = '↓ %${dropoffPct.toStringAsFixed(0)} düşüş';
      }
      rows.add(
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Row(
            children: [
              Expanded(
                child: Text(s['label']?.toString() ?? s['event']?.toString() ?? ''),
              ),
              Text('$count', style: const TextStyle(fontWeight: FontWeight.bold)),
              if (dropoffText != null) ...[
                const SizedBox(width: 8),
                Text(
                  dropoffText,
                  style: const TextStyle(color: Colors.redAccent, fontSize: 12),
                ),
              ],
            ],
          ),
        ),
      );
      previousCount = count;
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: rows);
  }
}
