import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../services/admin_operations_service.dart';

typedef NameCleanupCall =
    Future<Map<String, dynamic>> Function(
      String action, {
      String? token,
      String? runId,
      List<String> skip,
    });

/// CRM "Müşteriler" tab: puts the names of ustas and customers in the form
/// "Tolga Dindar" and lists the ones that cannot be a real name. Rules and
/// writes are on the server (functions/src/admin/user_name_cleanup.ts).
class CrmNameCleanupCard extends StatelessWidget {
  const CrmNameCleanupCard({super.key});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      child: Card(
        margin: EdgeInsets.zero,
        child: ListTile(
          dense: true,
          leading: const Icon(Icons.text_fields),
          title: const Text('İsim düzeni'),
          subtitle: const Text(
            'Usta ve müşteri adlarının ilk harflerini büyütün, gerçek görünmeyenleri görün',
          ),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => showDialog<void>(
            context: context,
            builder: (_) => NameCleanupDialog(
              call: AdminOperationsService().userNameCleanup,
            ),
          ),
        ),
      ),
    );
  }
}

class NameCleanupDialog extends StatefulWidget {
  const NameCleanupDialog({super.key, required this.call});

  final NameCleanupCall call;

  @override
  State<NameCleanupDialog> createState() => _NameCleanupDialogState();
}

class _NameCleanupDialogState extends State<NameCleanupDialog> {
  List<Map<String, dynamic>> _changes = const [];
  List<Map<String, dynamic>> _doubtful = const [];
  final Set<String> _skip = {};
  String? _token;
  String? _undoRunId;
  String? _message;
  bool _busy = true;

  @override
  void initState() {
    super.initState();
    _run(_load);
  }

  Future<void> _run(Future<void> Function() step) async {
    if (mounted) setState(() => _busy = true);
    try {
      await step();
    } catch (error) {
      debugPrint('[NameCleanup] failed: $error');
      _message =
          error is FirebaseFunctionsException &&
              (error.code == 'permission-denied' ||
                  error.code == 'failed-precondition')
          ? error.message
          : 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _load() async {
    final data = await widget.call('preview');
    List<Map<String, dynamic>> rows(String key) => [
      for (final row in data[key] as List? ?? const [])
        Map<String, dynamic>.from(row as Map),
    ];
    _changes = rows('changes');
    _doubtful = rows('doubtful');
    _token = data['token'] as String?;
    _undoRunId = data['undoRunId'] as String?;
    _skip.clear();
  }

  Future<void> _apply() async {
    final result = await widget.call(
      'apply',
      token: _token,
      skip: _skip.toList(),
    );
    _message = '${result['changed']} kayıt düzeltildi.';
    await _load();
  }

  Future<void> _undo() async {
    final result = await widget.call('undo', runId: _undoRunId);
    _message = '${result['undone']} kayıt eski hâline döndü.';
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final selected = _changes.length - _skip.length;
    return AlertDialog(
      title: const Text('İsim düzeni'),
      content: SizedBox(
        width: 460,
        height: 460,
        child: _busy
            ? const Center(child: CircularProgressIndicator())
            : ListView(
                children: [
                  if (_message != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(
                        _message!,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  Text('Düzeltilecek kayıtlar (${_changes.length})'),
                  if (_changes.isEmpty) _note('Düzeltilecek kayıt yok.'),
                  for (final row in _changes) _changeTile(row),
                  const SizedBox(height: 16),
                  Text('Gerçek görünmeyen isimler (${_doubtful.length})'),
                  _note(
                    'Bunlar değiştirilmez. Kişi uygulamayı açtığında adı ve soyadı sorulur.',
                  ),
                  for (final row in _doubtful) _doubtfulTile(row),
                ],
              ),
      ),
      actions: [
        if (_undoRunId != null)
          TextButton(
            onPressed: _busy ? null : () => _run(_undo),
            child: const Text('Son düzeltmeyi geri al'),
          ),
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Kapat'),
        ),
        FilledButton(
          onPressed: _busy || selected == 0 ? null : () => _run(_apply),
          child: Text('$selected kaydı düzelt'),
        ),
      ],
    );
  }

  Widget _note(String text) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Text(
      text,
      style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
    ),
  );

  String _kind(Map<String, dynamic> row) =>
      row['kind'] == 'provider' ? 'Usta' : 'Müşteri';

  Widget _changeTile(Map<String, dynamic> row) {
    final key = row['key'] as String;
    final before = Map<String, dynamic>.from(row['before'] as Map);
    final after = Map<String, dynamic>.from(row['after'] as Map);
    // displayName, fullName and the like often hold the same text twice.
    final oldNames = {for (final field in after.keys) before[field]};
    final newNames = {for (final field in after.keys) after[field]};
    return CheckboxListTile(
      key: ValueKey('name_change_$key'),
      dense: true,
      contentPadding: EdgeInsets.zero,
      value: !_skip.contains(key),
      onChanged: (on) =>
          setState(() => on == true ? _skip.remove(key) : _skip.add(key)),
      title: Text(newNames.join(', ')),
      subtitle: Text(
        [
          'Şimdi: ${oldNames.join(', ')}',
          _kind(row),
          if (row['guessed'] == true) 'ı/i harfini kontrol edin',
        ].join(' · '),
      ),
    );
  }

  Widget _doubtfulTile(Map<String, dynamic> row) {
    final name = (row['name'] as String?)?.trim() ?? '';
    final reason = switch (row['problem']) {
      'missing' => 'Ad yok',
      'single_word' => 'Ad veya soyad eksik',
      'not_letters' => 'Harf dışında karakter var',
      _ => 'Gerçek ad gibi görünmüyor',
    };
    return ListTile(
      key: ValueKey('doubtful_name_${row['uid']}'),
      dense: true,
      contentPadding: EdgeInsets.zero,
      title: Text(name.isEmpty ? 'İsimsiz' : name),
      subtitle: SelectableText(
        [
          _kind(row),
          reason,
          if ((row['phone'] as String? ?? '').isNotEmpty) row['phone'],
        ].join(' · '),
      ),
    );
  }
}
