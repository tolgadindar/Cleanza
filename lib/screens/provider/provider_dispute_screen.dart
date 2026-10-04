import 'dart:async';

import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/errors/safe_user_error.dart';
import '../../services/dispute_service.dart';

class ProviderDisputeScreen extends StatefulWidget {
  const ProviderDisputeScreen({super.key, this.testRunId});

  final String? testRunId;

  @override
  State<ProviderDisputeScreen> createState() => _ProviderDisputeScreenState();
}

class _ProviderDisputeScreenState extends State<ProviderDisputeScreen> {
  final _service = DisputeService();
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final data = await _service.listDisputeCases(
        queue: 'waiting_provider_evidence',
        testRunId: widget.testRunId,
      );
      setState(() {
        _items = List<Map<String, dynamic>>.from(
          data['items'] as List? ?? const [],
        );
        _loading = false;
      });
    } catch (e) {
      setState(() => _loading = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              SafeUserError.messageFor(
                e,
                fallback: SafeUserError.generalActionFailure,
              ),
            ),
          ),
        );
      }
    }
  }

  Future<void> _openDisputeDetail(String disputeId) async {
    Map<String, dynamic> projection;
    try {
      projection = await _service.getProviderDisputeProjection(
        disputeId: disputeId,
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            SafeUserError.messageFor(
              e,
              fallback: SafeUserError.generalActionFailure,
            ),
          ),
        ),
      );
      return;
    }
    if (!mounted) return;
    final canRespond = projection['canRespond'] == true;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Talep'),
        content: Text(projection['message']?.toString() ?? ''),
        actions: [
          if (canRespond)
            TextButton(
              onPressed: () {
                Navigator.pop(dialogContext);
                _openResponseDialog(disputeId);
              },
              child: const Text('Yanıt / Kanıt Gönder'),
            ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Kapat'),
          ),
        ],
      ),
    );
  }

  Future<void> _openResponseDialog(String disputeId) async {
    final controller = TextEditingController();
    final statement = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Yanıtınız'),
        content: TextField(
          controller: controller,
          maxLines: 4,
          decoration: const InputDecoration(
            hintText: 'Talebe ilişkin açıklamanızı veya kanıtınızı yazın',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () =>
                Navigator.pop(dialogContext, controller.text.trim()),
            child: const Text('Gönder'),
          ),
        ],
      ),
    );
    if (statement == null || statement.isEmpty) return;
    try {
      await _service.submitDisputeStatement({
        'disputeId': disputeId,
        'statement': statement,
        if (widget.testRunId != null) 'testRunId': widget.testRunId,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Yanıtınız gönderildi.')));
      unawaited(_load());
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            SafeUserError.messageFor(
              e,
              fallback: SafeUserError.generalActionFailure,
            ),
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Açık Talepler',
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView.builder(
              itemCount: _items.length,
              itemBuilder: (ctx, i) {
                final item = _items[i];
                final id = item['disputeId']?.toString() ?? '';
                return ListTile(
                  title: Text(item['issueType']?.toString() ?? 'Talep'),
                  subtitle: Text(item['status']?.toString() ?? ''),
                  onTap: () => _openDisputeDetail(id),
                );
              },
            ),
    );
  }
}
