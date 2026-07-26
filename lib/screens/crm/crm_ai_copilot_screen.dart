import 'package:flutter/material.dart';

import '../../core/crm/ai_assistance_data.dart';
import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/ai_service.dart';

class CrmAiCopilotScreen extends StatefulWidget {
  const CrmAiCopilotScreen({super.key, required this.staff, this.caseId});

  final StaffModel staff;
  final String? caseId;

  @override
  State<CrmAiCopilotScreen> createState() => _CrmAiCopilotScreenState();
}

class _CrmAiCopilotScreenState extends State<CrmAiCopilotScreen> {
  final _service = AiService();
  bool _loading = true;
  String? _error;
  AgentCopilotSummary? _summary;
  Map<String, dynamic>? _nextAction;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (!CrmPermissionGuard.canUseAiCopilot(widget.staff)) {
      setState(() {
        _loading = false;
        _error = 'Copilot yetkisi gerekli.';
      });
      return;
    }
    try {
      final summary = await _service.getAgentCaseSummary(caseId: widget.caseId);
      final next = await _service.getAgentNextAction();
      setState(() {
        _summary = summary;
        _nextAction = next;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _loading = false;
        _error = 'Copilot özeti yüklenemedi.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null) {
      return Center(
        child: Text(_error!, style: const TextStyle(color: Colors.orange)),
      );
    }
    final s = _summary!;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _section('Özet', s.ozet),
        _section('Riskler', s.riskler.join(' • ')),
        _section('Eksik Bilgiler', s.eksikBilgiler.join(' • ')),
        _section('Önerilen Sonraki Adım', s.onerilenSonrakiAdim),
        _section('Gerekli Yetki', s.gerekliYetki),
        _section('Taslak Mesaj', s.taslakMesaj),
        if (_nextAction != null) ...[
          const Divider(),
          Text(
            _nextAction!['ok'] == true
                ? 'Öneri hazır — manuel onay gerekir.'
                : 'Öneri uygulanamaz: ${_nextAction!['reason']}',
            style: const TextStyle(color: AppTheme.secondaryGrey),
          ),
        ],
        const SizedBox(height: 8),
        const Text(
          'Copilot karar vermez; yalnızca öneri sunar.',
          style: TextStyle(fontSize: 11, color: AppTheme.secondaryGrey),
        ),
      ],
    );
  }

  Widget _section(String title, String body) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(
            fontWeight: FontWeight.bold,
            color: AppTheme.accentMustard,
          ),
        ),
        const SizedBox(height: 4),
        Text(body, style: const TextStyle(color: AppTheme.textCream)),
      ],
    ),
  );
}
