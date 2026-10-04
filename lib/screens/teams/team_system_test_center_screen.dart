import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/super_test/super_test_persona.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/theme/app_theme.dart';
import '../../services/team_service.dart';

/// Admin / Super Test — Ekip Sistemi Test Merkezi
class TeamSystemTestCenterScreen extends ConsumerStatefulWidget {
  const TeamSystemTestCenterScreen({super.key});

  @override
  ConsumerState<TeamSystemTestCenterScreen> createState() =>
      _TeamSystemTestCenterScreenState();
}

class _TeamSystemTestCenterScreenState
    extends ConsumerState<TeamSystemTestCenterScreen> {
  bool _busy = false;
  bool _showTech = false;
  String? _reason;
  Map<String, dynamic>? _diag;
  String _scenario = 'Keşif → Ekibe Devret → Ekip Teklifi';

  final _scenarios = const [
    'Keşif → Ekibe Devret → Ekip Teklifi',
    'Tam Ekip Projesi — Sıralı Aşamalar',
    'Tam Ekip Projesi — Paralel Aşamalar',
    'Milestone Düzeltme Akışı',
    'Ekip Üyesi Değiştirme Akışı',
    'Müşteri Şikâyeti / Kontrol Operatörü',
    'Final Teslim ve Değerlendirme',
  ];

  Future<void> _refreshDiag() async {
    setState(() => _busy = true);
    try {
      final runId = SuperTestSession.activeSuperTestRunId;
      final parentId = SuperTestSession.activeSuperTestParentJobId;
      final res = await ref
          .read(teamServiceProvider)
          .diagnoseTeamFlow(testRunId: runId, parentJobId: parentId);
      setState(() {
        _diag = res;
        _reason = res['reason']?.toString();
        if (res['expectedRole'] != null) {
          SuperTestSession.expectedPersona = res['expectedRole']?.toString();
        }
        if (res['expectedAction'] != null) {
          SuperTestSession.expectedAction = res['expectedAction']?.toString();
        }
      });
    } catch (e) {
      setState(() => _reason = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _switchExpected() async {
    final raw = SuperTestSession.expectedPersona;
    final persona =
        SuperTestPersonaX.tryParse(raw) ?? SuperTestPersona.customer;
    await ref
        .read(superTestPersonaServiceProvider)
        .routeToPersonaHome(context, ref, persona: persona);
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _refreshDiag());
  }

  @override
  Widget build(BuildContext context) {
    final runId = SuperTestSession.activeSuperTestRunId ?? '—';
    final parentId = SuperTestSession.activeSuperTestParentJobId ?? '—';
    final df = DateFormat('dd.MM.yyyy HH:mm:ss');

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Ekip Sistemi Test Merkezi'),
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _card(
            children: [
              _line('testRunId', runId),
              _line('Senaryo', _scenario),
              _line('Parent project', parentId),
              _line(
                'Aktif persona',
                (ref.watch(activeSuperTestPersonaProvider) ??
                            SuperTestSession.activePersona)
                        ?.storageValue ??
                    '—',
              ),
              _line(
                'Aktif rol (TR)',
                (ref.watch(activeSuperTestPersonaProvider) ??
                            SuperTestSession.activePersona)
                        ?.labelTr ??
                    '—',
              ),
              _line(
                'Aktif ekip',
                SuperTestSession.activeSuperTestTeamId ?? '—',
              ),
              _line('Aktif paket', SuperTestSession.activeTeamPackageId ?? '—'),
              _line(
                'Beklenen persona',
                SuperTestSession.expectedPersona ?? '—',
              ),
              _line('Beklenen işlem', SuperTestSession.expectedAction ?? '—'),
              _line('Güncelleme', df.format(DateTime.now())),
              if (_reason != null) ...[
                const SizedBox(height: 8),
                Text(
                  _reason!,
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.w700,
                    height: 1.4,
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            value: _scenario,
            dropdownColor: AppTheme.surfaceOlive,
            style: TextStyle(color: AppTheme.textCream),
            items: _scenarios
                .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                .toList(),
            onChanged: (v) {
              if (v != null) setState(() => _scenario = v);
            },
            decoration: const InputDecoration(labelText: 'Senaryo'),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton(
                onPressed: _busy ? null : _refreshDiag,
                child: const Text('Durumu Yenile'),
              ),
              FilledButton(
                onPressed: _busy ? null : _switchExpected,
                style: FilledButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: Colors.black,
                ),
                child: const Text('Beklenen Role Geç'),
              ),
              OutlinedButton(
                onPressed: _busy
                    ? null
                    : () => ref
                          .read(superTestPersonaServiceProvider)
                          .routeToExpectedAction(context, ref),
                child: const Text('Aktif Ekrana Git'),
              ),
              OutlinedButton(
                onPressed: _busy ? null : _refreshDiag,
                child: const Text('Akış Neden İlerlemiyor?'),
              ),
              OutlinedButton(
                onPressed: _busy
                    ? null
                    : () => ref
                          .read(superTestPersonaServiceProvider)
                          .routeToActiveTeamPackage(context, ref),
                child: const Text('Aktif Ekip Paketine Git'),
              ),
              OutlinedButton(
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() => _busy = true);
                        try {
                          final res = await ref
                              .read(superTestPersonaServiceProvider)
                              .repairRolesAndRoutes(ref);
                          setState(() {
                            _diag = res;
                            _reason =
                                'Onarım: ${res['repairedPersona']} → ${res['expectedRoute']}';
                          });
                        } catch (e) {
                          setState(() => _reason = '$e');
                        } finally {
                          if (mounted) setState(() => _busy = false);
                        }
                      },
                child: const Text('Süper Test Rollerini ve Rotaları Onar'),
              ),
              OutlinedButton(
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() => _busy = true);
                        try {
                          await ref
                              .read(teamServiceProvider)
                              .ensureSuperTestTeam();
                          final res = await ref
                              .read(teamServiceProvider)
                              .repairActiveSuperTestPackageEligibility(
                                packageId:
                                    SuperTestSession.activeTeamPackageId,
                              );
                          setState(() {
                            _diag = res;
                            final eligible =
                                (res['eligibility'] as Map?)?['eligible'];
                            _reason =
                                'Paket yeterlilik onarımı: ${res['packageId']} → '
                                'eligible=$eligible '
                                'canonical=${res['canonicalRequiredServiceIds']}';
                          });
                        } catch (e) {
                          setState(() => _reason = '$e');
                        } finally {
                          if (mounted) setState(() => _busy = false);
                        }
                      },
                child: const Text('Aktif Paket Yeterliliğini Onar'),
              ),
              OutlinedButton(
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() => _busy = true);
                        try {
                          final res = await ref
                              .read(teamServiceProvider)
                              .repairSubmittedTeamOfferCustomerVisibility(
                                testRunId:
                                    SuperTestSession.activeSuperTestRunId,
                                projectId:
                                    SuperTestSession.activeSuperTestParentJobId,
                                packageId:
                                    SuperTestSession.activeTeamPackageId,
                              );
                          setState(() {
                            _diag = res;
                            _reason =
                                'Müşteriye bağlandı: offer=${res['offerId']} '
                                'action=${res['finalProjectAction']} '
                                'query=${res['customerQueryResultCount']} '
                                'notif=${res['notificationResult']}';
                          });
                          await _refreshDiag();
                        } catch (e) {
                          setState(() => _reason = '$e');
                        } finally {
                          if (mounted) setState(() => _busy = false);
                        }
                      },
                child: const Text('Mevcut Ekip Teklifini Müşteri Ekranına Bağla'),
              ),
              OutlinedButton(
                onPressed: _busy
                    ? null
                    : () {
                        SuperTestSession.clearRun();
                        setState(() {
                          _reason = null;
                          _diag = null;
                        });
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text(
                              'Yerel test oturumu sıfırlandı. Tam temizlik için CRM Test Araçları kullanın.',
                            ),
                          ),
                        );
                      },
                child: const Text('Bu Testi Sıfırla'),
              ),
            ],
          ),
          const SizedBox(height: 16),
          TextButton(
            onPressed: () => setState(() => _showTech = !_showTech),
            child: Text(
              _showTech
                  ? 'Teknik Ayrıntıları Gizle'
                  : 'Teknik Ayrıntıları Göster',
            ),
          ),
          if (_showTech && _diag != null)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              color: Colors.black26,
              child: Text(
                _diag.toString(),
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                  fontFamily: 'monospace',
                  fontSize: 11,
                ),
              ),
            ),
          const SizedBox(height: 16),
          Text(
            'Kontrol listesi',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          ...[
            'Keşif tamamlandı',
            'Ekibe Devret seçildi',
            'Paket açık',
            'Ekip teklifi gönderildi',
            'Teklif kabul edildi',
            'Mock ödeme',
            'Milestone / atama',
            'Kanıt + lider onayı',
            'OTP / aşama release',
            'Final teslim',
          ].map(
            (s) => CheckboxListTile(
              value: false,
              onChanged: null,
              title: Text(
                s,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.8),
                  fontSize: 13,
                ),
              ),
              controlAffinity: ListTileControlAffinity.leading,
            ),
          ),
        ],
      ),
    );
  }

  Widget _card({required List<Widget> children}) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: children,
      ),
    );
  }

  Widget _line(String k, String v) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Text(
        '$k: $v',
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.85),
          fontSize: 13,
        ),
      ),
    );
  }
}
