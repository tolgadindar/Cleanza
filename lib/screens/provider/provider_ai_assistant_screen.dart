import 'package:flutter/material.dart';

import '../../core/crm/ai_assistance_data.dart';
import '../../core/theme/app_theme.dart';
import '../../services/ai_service.dart';

class ProviderAiAssistantScreen extends StatefulWidget {
  const ProviderAiAssistantScreen({super.key, this.testRunId, this.jobId});

  final String? testRunId;
  final String? jobId;

  @override
  State<ProviderAiAssistantScreen> createState() =>
      _ProviderAiAssistantScreenState();
}

class _ProviderAiAssistantScreenState extends State<ProviderAiAssistantScreen> {
  final _service = AiService();
  bool _loading = true;
  String? _error;
  ProviderAiBrief? _brief;
  String? _messageDraft;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final brief = await _service.getProviderBrief(
        testRunId: widget.testRunId,
      );
      setState(() {
        _brief = brief;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _loading = false;
        _error = 'Operasyon özeti şu anda yüklenemedi.';
      });
    }
  }

  Future<void> _draftMessage() async {
    final jobId = widget.jobId;
    if (jobId == null || jobId.isEmpty) {
      setState(
        () =>
            _messageDraft = 'Aktif iş seçildiğinde mesaj taslağı oluşturulur.',
      );
      return;
    }
    try {
      final result = await _service.createProviderMessageDraft(jobId: jobId);
      setState(() => _messageDraft = result['draftText'] as String?);
    } catch (_) {
      setState(() => _error = 'Taslak oluşturulamadı.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(title: const Text('Usta Asistanı')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (_error != null)
                  Text(_error!, style: const TextStyle(color: Colors.orange)),
                if (_brief != null) ...[
                  _tile('Bugün', _brief!.todaySummary),
                  _tile('Sıradaki adım', _brief!.nextAction),
                  _tile('Kanıt kontrolü', _brief!.evidenceReminder),
                  if (_brief!.eligibilityNote != null)
                    _tile('Eğitim / uygunluk', _brief!.eligibilityNote!),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: _draftMessage,
                    child: const Text('Müşteriye mesaj taslağı'),
                  ),
                  if (_messageDraft != null) ...[
                    const SizedBox(height: 8),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(_messageDraft!),
                            const SizedBox(height: 8),
                            const Text(
                              'Göndermeden önce kontrol edin. Otomatik gönderilmez.',
                              style: TextStyle(
                                fontSize: 11,
                                color: AppTheme.secondaryGrey,
                              ),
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

  Widget _tile(String title, String body) => Card(
    color: AppTheme.surfaceOlive,
    margin: const EdgeInsets.only(bottom: 10),
    child: ListTile(
      title: Text(title, style: const TextStyle(color: AppTheme.accentMustard)),
      subtitle: Text(body, style: const TextStyle(color: AppTheme.textCream)),
    ),
  );
}
