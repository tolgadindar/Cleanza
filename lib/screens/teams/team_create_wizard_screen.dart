import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/legal/legal_acceptance_matrix.dart';
import '../../core/legal/legal_prerequisite_gate.dart';
import '../../core/theme/app_theme.dart';
import '../../core/teams/team_constants.dart';
import '../../services/team_service.dart';

/// Onaylı usta: Ekip Oluştur sihirbazı (6 adım).
class TeamCreateWizardScreen extends ConsumerStatefulWidget {
  const TeamCreateWizardScreen({
    super.key,
    this.existingTeamId,
    this.embedded = false,
  });

  final String? existingTeamId;
  final bool embedded;

  @override
  ConsumerState<TeamCreateWizardScreen> createState() =>
      _TeamCreateWizardScreenState();
}

class _TeamCreateWizardScreenState
    extends ConsumerState<TeamCreateWizardScreen> {
  final _page = PageController();
  int _step = 0;
  bool _busy = false;
  String? _teamId;

  final _nameCtrl = TextEditingController();
  final _summaryCtrl = TextEditingController();
  final _cityCtrl = TextEditingController(text: 'İzmir');
  final _districtCtrl = TextEditingController(text: 'Konak');
  final _inviteEmailCtrl = TextEditingController();
  String _inviteRole = TeamMemberRole.member;
  bool _docsAck = false;
  bool _trainingAck = false;

  @override
  void initState() {
    super.initState();
    _teamId = widget.existingTeamId;
  }

  @override
  void dispose() {
    _page.dispose();
    _nameCtrl.dispose();
    _summaryCtrl.dispose();
    _cityCtrl.dispose();
    _districtCtrl.dispose();
    _inviteEmailCtrl.dispose();
    super.dispose();
  }

  Future<void> _next() async {
    if (_step == 0) {
      if (_nameCtrl.text.trim().isEmpty ||
          _summaryCtrl.text.trim().isEmpty ||
          _cityCtrl.text.trim().isEmpty ||
          _districtCtrl.text.trim().isEmpty) {
        _toast('Zorunlu alanları doldurun.');
        return;
      }
      if (_teamId == null) {
        setState(() => _busy = true);
        try {
          // createTeam enforces team_owner_framework_agreement server-side
          // and throws LEGAL_ACCEPTANCE_REQUIRED with no recovery UI of its
          // own. The workspace-level gate that would normally catch this
          // (team_workspace_screen.dart's _scheduleTeamLegalGate) only runs
          // once the user already owns a team, so the very first team a
          // leader creates has to satisfy it here instead.
          final legalOutcome = await LegalPrerequisiteGate.satisfy(
            context,
            ref,
            actionKey: LegalProtectedAction.teamLeaderActivate,
            personaRole: 'team_owner',
            workspace: 'team_owner',
            // team_owner_framework_agreement's only non-auto-filled
            // placeholder (user.fullName/contractDate are supplied by
            // LegalActionGate itself) — the team doesn't exist yet at this
            // step, so the just-entered name is what the leader is signing
            // the framework agreement as.
            placeholderData: {'team.legalPartyName': _nameCtrl.text.trim()},
          );
          if (!mounted) return;
          if (legalOutcome == LegalGateOutcome.justAccepted) {
            LegalPrerequisiteGate.showAcceptedSnackBar(context);
            setState(() => _busy = false);
            return;
          }
          if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
            setState(() => _busy = false);
            return;
          }
          final res = await ref
              .read(teamServiceProvider)
              .createTeam(
                teamName: _nameCtrl.text.trim(),
                summary: _summaryCtrl.text.trim(),
                city: _cityCtrl.text.trim(),
                districts: [_districtCtrl.text.trim()],
              );
          _teamId = res['teamId']?.toString();
        } catch (e) {
          _toast(_friendly(e));
          setState(() => _busy = false);
          return;
        }
        setState(() => _busy = false);
      }
    }
    if (_step >= 5) return;
    setState(() => _step += 1);
    await _page.nextPage(
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeOut,
    );
  }

  Future<void> _invite() async {
    final teamId = _teamId;
    if (teamId == null) {
      _toast('Önce ekip bilgilerini kaydedin.');
      return;
    }
    final email = _inviteEmailCtrl.text.trim();
    if (email.isEmpty) {
      _toast('Davet için e-posta girin.');
      return;
    }
    setState(() => _busy = true);
    try {
      await ref
          .read(teamServiceProvider)
          .inviteTeamMember(
            teamId: teamId,
            requestedRole: _inviteRole,
            invitedEmail: email,
          );
      _inviteEmailCtrl.clear();
      _toast('Davet gönderildi (uygulama içi).');
    } catch (e) {
      _toast(_friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit() async {
    final teamId = _teamId;
    if (teamId == null) return;
    if (!_docsAck || !_trainingAck) {
      _toast('Belgeler ve eğitim onayları zorunludur.');
      return;
    }
    setState(() => _busy = true);
    try {
      await ref.read(teamServiceProvider).submitTeamForReview(teamId: teamId);
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: AppTheme.surfaceOlive,
          title: const Text(
            'Başvuru Gönderildi',
            style: TextStyle(color: AppTheme.textCream),
          ),
          content: const Text(
            'Ekip başvurunuz Cleanza incelemesine gönderildi.',
            style: TextStyle(color: AppTheme.textCream),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Tamam'),
            ),
          ],
        ),
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      _toast(_friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _friendly(Object e) {
    final s = e.toString();
    if (s.contains('FirebaseFunctionsException')) {
      final m = RegExp(r'message:\s*([^,\]]+)').firstMatch(s);
      if (m != null) return m.group(1)!.trim();
    }
    return s.replaceFirst('Exception: ', '');
  }

  void _toast(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  @override
  Widget build(BuildContext context) {
    final titles = [
      'Ekip Bilgileri',
      'Ekip Liderleri',
      'Üyeler',
      'Uzmanlıklar',
      'Belgeler ve Eğitim',
      'İncelemeye Gönder',
    ];
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: widget.embedded
          ? null
          : AppBar(
              title: Text(titles[_step]),
              backgroundColor: AppTheme.surfaceOlive,
              foregroundColor: AppTheme.textCream,
            ),
      body: Column(
        children: [
          LinearProgressIndicator(
            value: (_step + 1) / titles.length,
            color: AppTheme.accentMustard,
            backgroundColor: Colors.white12,
          ),
          Expanded(
            child: PageView(
              controller: _page,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                _stepInfo(),
                _stepLeaders(),
                _stepMembers(),
                _stepCapabilities(),
                _stepDocs(),
                _stepSubmit(),
              ],
            ),
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  if (_step > 0)
                    TextButton(
                      onPressed: _busy
                          ? null
                          : () {
                              setState(() => _step -= 1);
                              _page.previousPage(
                                duration: const Duration(milliseconds: 280),
                                curve: Curves.easeOut,
                              );
                            },
                      child: const Text('Geri'),
                    ),
                  const Spacer(),
                  FilledButton(
                    onPressed: _busy
                        ? null
                        : () {
                            if (_step == 5) {
                              _submit();
                            } else {
                              _next();
                            }
                          },
                    style: FilledButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: Colors.black,
                    ),
                    child: _busy
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : Text(
                            _step == 5 ? 'Ekibi İncelemeye Gönder' : 'İleri',
                          ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _field(TextEditingController c, String label, {int maxLines = 1}) {
    return TextField(
      controller: c,
      maxLines: maxLines,
      style: const TextStyle(color: AppTheme.textCream),
      decoration: InputDecoration(
        labelText: label,
        labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
        enabledBorder: OutlineInputBorder(
          borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.25)),
        ),
        focusedBorder: const OutlineInputBorder(
          borderSide: BorderSide(color: AppTheme.accentMustard),
        ),
      ),
    );
  }

  Widget _card(Widget child) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(16),
        ),
        child: child,
      ),
    );
  }

  Widget _stepInfo() => _card(
    Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _field(_nameCtrl, 'Ekip adı'),
        const SizedBox(height: 12),
        _field(_summaryCtrl, 'Ekip özeti', maxLines: 3),
        const SizedBox(height: 12),
        _field(_cityCtrl, 'Şehir'),
        const SizedBox(height: 12),
        _field(_districtCtrl, 'İlçe'),
        const SizedBox(height: 8),
        Text(
          'Logo yükleme bu sürümde isteğe bağlıdır (URL sonra eklenebilir).',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.65),
            fontSize: 12,
          ),
        ),
      ],
    ),
  );

  Widget _stepLeaders() => _card(
    Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Siz ekip sahibi (owner) olarak kaydedilirsiniz.',
          style: TextStyle(color: AppTheme.textCream, height: 1.4),
        ),
        const SizedBox(height: 12),
        const Text(
          'En az bir lider davet edin (Üyeler adımında rol: Lider).',
          style: TextStyle(color: AppTheme.textCream, height: 1.4),
        ),
      ],
    ),
  );

  Widget _stepMembers() => _card(
    Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text(
          'Mevcut Cleanza hesaplarına davet gönderin. Ortak şifre yoktur.',
          style: TextStyle(color: AppTheme.textCream, height: 1.4),
        ),
        const SizedBox(height: 12),
        _field(_inviteEmailCtrl, 'Davetli e-posta'),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: _inviteRole,
          dropdownColor: AppTheme.surfaceOlive,
          style: const TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(labelText: 'Rol'),
          items: const [
            DropdownMenuItem(
              value: TeamMemberRole.member,
              child: Text('Ekip Üyesi'),
            ),
          ],
          onChanged: (v) {
            if (v != null) setState(() => _inviteRole = v);
          },
        ),
        const SizedBox(height: 12),
        OutlinedButton(
          onPressed: _busy ? null : _invite,
          child: const Text('Davet Gönder'),
        ),
      ],
    ),
  );

  Widget _stepCapabilities() => _card(
    Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Uzmanlıklar onaylı üyelerin kategorilerinden türetilir.',
          style: TextStyle(color: AppTheme.textCream, height: 1.4),
        ),
        const SizedBox(height: 8),
        Text(
          'Ekip manuel olarak desteklemediği kategori talep edemez.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.7),
            height: 1.4,
          ),
        ),
        if (_teamId != null) ...[
          const SizedBox(height: 16),
          StreamBuilder(
            stream: ref.read(teamServiceProvider).watchTeam(_teamId!),
            builder: (context, snap) {
              final team = snap.data;
              if (team == null) {
                return const Text(
                  'Yetenekler üye kabulünden sonra güncellenir.',
                  style: TextStyle(color: AppTheme.textCream),
                );
              }
              final names = [...team.categoryNames, ...team.serviceNames];
              if (names.isEmpty) {
                return const Text(
                  'Henüz türetilmiş uzmanlık yok.',
                  style: TextStyle(color: AppTheme.textCream),
                );
              }
              return Wrap(
                spacing: 8,
                runSpacing: 8,
                children: names
                    .toSet()
                    .map(
                      (n) => Chip(
                        label: Text(n),
                        backgroundColor: AppTheme.accentMustard.withValues(
                          alpha: 0.2,
                        ),
                        labelStyle: const TextStyle(color: AppTheme.textCream),
                      ),
                    )
                    .toList(),
              );
            },
          ),
        ],
      ],
    ),
  );

  Widget _stepDocs() => _card(
    Column(
      children: [
        CheckboxListTile(
          value: _docsAck,
          onChanged: (v) => setState(() => _docsAck = v == true),
          title: const Text(
            'Ekip / şirket belgeleri yüklendi veya yüklenecek',
            style: TextStyle(color: AppTheme.textCream, fontSize: 14),
          ),
          activeColor: AppTheme.accentMustard,
        ),
        CheckboxListTile(
          value: _trainingAck,
          onChanged: (v) => setState(() => _trainingAck = v == true),
          title: const Text(
            'Cleanza ekip standartları ve eğitimini kabul ediyorum',
            style: TextStyle(color: AppTheme.textCream, fontSize: 14),
          ),
          activeColor: AppTheme.accentMustard,
        ),
      ],
    ),
  );

  Widget _stepSubmit() => _card(
    const Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Göndermeden önce kontrol edin:',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w700,
          ),
        ),
        SizedBox(height: 12),
        Text(
          '• Zorunlu alanlar\n'
          '• En az 2 onaylı aktif üye\n'
          '• En az bir lider\n'
          '• Şehir / ilçe\n'
          '• Belge ve eğitim onayı\n'
          '• Kategoriler üyelerden türetilmiş',
          style: TextStyle(color: AppTheme.textCream, height: 1.5),
        ),
      ],
    ),
  );
}
