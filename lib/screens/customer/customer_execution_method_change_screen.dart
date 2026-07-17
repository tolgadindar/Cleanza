import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../widgets/shell/global_account_menu.dart';

/// Controlled request to change team → step_by_step (no silent switch).
class CustomerExecutionMethodChangeScreen extends ConsumerStatefulWidget {
  const CustomerExecutionMethodChangeScreen({
    super.key,
    required this.projectId,
    this.currentExecutionModel = 'team',
  });

  final String projectId;
  final String currentExecutionModel;

  @override
  ConsumerState<CustomerExecutionMethodChangeScreen> createState() =>
      _CustomerExecutionMethodChangeScreenState();
}

class _CustomerExecutionMethodChangeScreenState
    extends ConsumerState<CustomerExecutionMethodChangeScreen> {
  final _reasonCtrl = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _reasonCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final reason = _reasonCtrl.text.trim();
    if (reason.length < 20) {
      setState(() {
        _error = 'Açıklama en az 20 karakter olmalıdır.';
      });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final callable = FirebaseFunctions.instance.httpsCallable(
        'createProjectExecutionModelChangeRequest',
      );
      final res = await callable.call({
        'projectId': widget.projectId,
        'requestedExecutionModel': 'step_by_step',
        'reason': reason,
      });
      final data = Map<String, dynamic>.from(res.data as Map? ?? {});
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            data['status'] == 'review_required'
                ? 'Talebiniz inceleme için alındı. Model henüz değişmedi.'
                : 'Değişiklik talebi oluşturuldu. Onaylanana kadar ekip yöntemi geçerlidir.',
          ),
        ),
      );
      ref.invalidate(jobByIdProvider(widget.projectId));
      Navigator.of(context).pop(data);
    } catch (e) {
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Çalışma Yöntemini Değiştir'),
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
        actions: const [
          GlobalAccountMenu(workspace: WorkspaceKind.customer),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
        children: [
          const Text(
            'Çalışma Yöntemini Değiştir',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w800,
              fontSize: 20,
            ),
          ),
          const SizedBox(height: 16),
          _kv(
            'Mevcut yöntem',
            widget.currentExecutionModel == 'team'
                ? 'Ekip ile İlerle'
                : 'Adım Adım İlerle',
          ),
          _kv('Talep edilen yöntem', 'Adım Adım İlerle'),
          const SizedBox(height: 16),
          Text(
            'Değişiklik nedeninizi açıklayın',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.9),
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _reasonCtrl,
            minLines: 4,
            maxLines: 8,
            style: const TextStyle(color: AppTheme.textCream),
            decoration: InputDecoration(
              filled: true,
              fillColor: AppTheme.surfaceOlive,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              hintText: 'En az 20 karakter…',
              hintStyle: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.4),
              ),
            ),
            onChanged: (_) {
              if (_error != null) setState(() => _error = null);
            },
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(
              _error!,
              style: const TextStyle(color: Colors.orangeAccent),
            ),
          ],
          const SizedBox(height: 16),
          Text(
            'Çalışma yönteminin değiştirilmesi mevcut ekip tekliflerini, '
            'planlamayı ve proje süresini etkileyebilir.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 20),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: _busy ? null : _submit,
              style: FilledButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: Colors.black,
              ),
              child: _busy
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Değişiklik Talebi Oluştur'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _kv(String k, String v) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: RichText(
        text: TextSpan(
          style: const TextStyle(color: AppTheme.textCream, height: 1.4),
          children: [
            TextSpan(
              text: '$k: ',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
              ),
            ),
            TextSpan(
              text: v,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ],
        ),
      ),
    );
  }
}
