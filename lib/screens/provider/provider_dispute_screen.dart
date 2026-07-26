import 'package:flutter/material.dart';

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
    } catch (_) {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Açık Talepler')),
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
                  onTap: () async {
                    final projection = await _service
                        .getProviderDisputeProjection(disputeId: id);
                    if (!context.mounted) return;
                    showDialog<void>(
                      context: context,
                      builder: (c) => AlertDialog(
                        title: const Text('Talep'),
                        content: Text(projection['message']?.toString() ?? ''),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(c),
                            child: const Text('Tamam'),
                          ),
                        ],
                      ),
                    );
                  },
                );
              },
            ),
    );
  }
}
