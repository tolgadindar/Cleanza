import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';
import '../../../services/admin_operations_service.dart';

/// Signed-up-but-no-profile accounts (listIncompleteSignups, read-only).
final incompleteSignupsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>(
      (ref) => AdminOperationsService().listIncompleteSignups(),
    );

/// How and when the account was opened.
String incompleteSignupLine(Map<String, dynamic> row) {
  final createdMs = (row['createdAtMs'] as num?)?.toInt() ?? 0;
  final created = DateTime.fromMillisecondsSinceEpoch(createdMs);
  String two(int v) => v.toString().padLeft(2, '0');
  final date = '${two(created.day)}.${two(created.month)}.${created.year}';
  final method = switch (row['provider']) {
    'google.com' => 'Google',
    'password' => 'E-posta',
    'apple.com' => 'Apple',
    _ => 'Telefon',
  };
  return '$method ile $date';
}

/// CRM "Müşteriler" tab: one line with the count; tapping it opens the list.
/// Rows that look like store test robots are hidden unless asked for.
class CrmIncompleteSignupsCard extends ConsumerWidget {
  const CrmIncompleteSignupsCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(incompleteSignupsProvider);
    final rows = async.valueOrNull ?? const <Map<String, dynamic>>[];
    final people = rows.where((r) => r['likelyTestRobot'] != true).length;
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      child: Card(
        margin: EdgeInsets.zero,
        child: ListTile(
          dense: true,
          leading: const Icon(Icons.person_off_outlined),
          title: Text(
            async.hasValue
                ? 'Yarım kalan kayıt ($people)'
                : 'Yarım kalan kayıt',
          ),
          subtitle: Text(
            async.hasError
                ? 'Liste alınamadı. Tekrar denemek için dokunun.'
                : 'Giriş yapmış ama profili oluşmamış hesaplar',
          ),
          trailing: async.isLoading
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.chevron_right),
          onTap: () {
            if (async.hasError) {
              ref.invalidate(incompleteSignupsProvider);
            } else if (async.hasValue) {
              showDialog<void>(
                context: context,
                builder: (_) => IncompleteSignupsDialog(rows: rows),
              );
            }
          },
        ),
      ),
    );
  }
}

class IncompleteSignupsDialog extends StatefulWidget {
  const IncompleteSignupsDialog({super.key, required this.rows});

  final List<Map<String, dynamic>> rows;

  @override
  State<IncompleteSignupsDialog> createState() =>
      _IncompleteSignupsDialogState();
}

class _IncompleteSignupsDialogState extends State<IncompleteSignupsDialog> {
  bool _showRobots = false;

  @override
  Widget build(BuildContext context) {
    final robots = widget.rows
        .where((r) => r['likelyTestRobot'] == true)
        .length;
    final visible = [
      for (final row in widget.rows)
        if (_showRobots || row['likelyTestRobot'] != true) row,
    ];
    return AlertDialog(
      title: const Text('Yarım kalan kayıt'),
      content: SizedBox(
        width: 420,
        height: 420,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (robots > 0)
              TextButton(
                onPressed: () => setState(() => _showRobots = !_showRobots),
                child: Text(
                  _showRobots
                      ? 'Test robotlarını gizle'
                      : '$robots muhtemel test robotunu da göster',
                ),
              ),
            Expanded(
              child: visible.isEmpty
                  ? const Center(child: Text('Yarım kalan gerçek kayıt yok.'))
                  : ListView.builder(
                      itemCount: visible.length,
                      itemBuilder: (_, i) => _tile(visible[i]),
                    ),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Kapat'),
        ),
      ],
    );
  }

  Widget _tile(Map<String, dynamic> row) {
    final name = (row['displayName'] as String?)?.trim() ?? '';
    final email = (row['email'] as String?)?.trim() ?? '';
    final phone = (row['phone'] as String?)?.trim() ?? '';
    final contact = [email, phone].where((v) => v.isNotEmpty).join(' · ');
    return ListTile(
      key: ValueKey('incomplete_signup_${row['uid']}'),
      contentPadding: EdgeInsets.zero,
      title: Text(name.isEmpty ? contact : name),
      subtitle: SelectableText(
        [
          if (name.isNotEmpty) contact,
          incompleteSignupLine(row),
          if (row['likelyTestRobot'] == true) 'Muhtemelen test robotu',
        ].join('\n'),
        style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
      ),
    );
  }
}
