import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';

/// Super-admin tool to permanently delete leftover TEST accounts (usta and
/// müşteri). Two steps on purpose: "Önizle" only lists the candidates the
/// server found (accounts carrying the server-written test markers, never
/// staff / real activity), the operator picks which ones, types SİL, and the
/// server re-checks every account again (purgeTestAccounts).
class CrmTestAccountPurgeCard extends StatefulWidget {
  const CrmTestAccountPurgeCard({super.key});

  @override
  State<CrmTestAccountPurgeCard> createState() =>
      _CrmTestAccountPurgeCardState();
}

class _CrmTestAccountPurgeCardState extends State<CrmTestAccountPurgeCard> {
  bool _busy = false;

  FirebaseFunctions get _functions =>
      FirebaseFunctions.instanceFor(region: 'us-central1');

  void _snack(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  Future<void> _preview() async {
    setState(() => _busy = true);
    try {
      final result = await _functions.httpsCallable('purgeTestAccounts').call({
        'dryRun': true,
      });
      final data = Map<String, dynamic>.from(result.data as Map);
      final candidates = [
        for (final c in (data['candidates'] as List? ?? const []))
          Map<String, dynamic>.from(c as Map),
      ];
      if (!mounted) return;
      if (candidates.isEmpty) {
        _snack('Silinecek test hesabı bulunamadı.');
        return;
      }
      await _chooseAndDelete(
        candidates,
        data['confirmationToken']?.toString() ?? '',
      );
    } on FirebaseFunctionsException catch (e) {
      _snack(e.message ?? 'Liste alınamadı.');
    } catch (e) {
      _snack('Liste alınamadı: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _chooseAndDelete(
    List<Map<String, dynamic>> candidates,
    String token,
  ) async {
    final selected = <String>{
      for (final c in candidates)
        if (c['eligible'] == true) c['uid'].toString(),
    };
    final confirm = TextEditingController();
    final chosen = await showDialog<Set<String>>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          final canDelete = selected.isNotEmpty && confirm.text.trim() == 'SİL';
          return AlertDialog(
            backgroundColor: AppTheme.surfaceOlive,
            title: Text(
              'Test hesaplarını sil',
              style: TextStyle(color: AppTheme.textCream),
            ),
            content: SizedBox(
              width: 460,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Seçilen hesaplar (giriş ve profil) kalıcı silinir, geri '
                    'alınamaz. Gerçek iş/ödeme geçmişi olan, personel ve '
                    'Cleanza Ekibi hesapları listede devre dışıdır.',
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Flexible(
                    child: SingleChildScrollView(
                      child: Column(
                        children: [
                          for (final c in candidates)
                            CheckboxListTile(
                              dense: true,
                              value: selected.contains(c['uid']),
                              onChanged: c['eligible'] == true
                                  ? (v) => setDialogState(() {
                                      v == true
                                          ? selected.add(c['uid'].toString())
                                          : selected.remove(c['uid']);
                                    })
                                  : null,
                              title: Text(
                                c['label'].toString(),
                                style: TextStyle(color: AppTheme.textCream),
                              ),
                              subtitle: c['eligible'] == true
                                  ? null
                                  : Text(
                                      c['reason']?.toString() ?? '',
                                      style: const TextStyle(
                                        color: Colors.orangeAccent,
                                        fontSize: 11,
                                      ),
                                    ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: confirm,
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(
                      labelText: 'Onaylamak için SİL yazın',
                    ),
                    onChanged: (_) => setDialogState(() {}),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Vazgeç'),
              ),
              FilledButton(
                onPressed: canDelete
                    ? () => Navigator.pop(ctx, selected)
                    : null,
                style: FilledButton.styleFrom(
                  backgroundColor: Colors.redAccent,
                ),
                child: Text('${selected.length} hesabı sil'),
              ),
            ],
          );
        },
      ),
    );
    if (chosen == null || chosen.isEmpty) return;
    setState(() => _busy = true);
    try {
      final result = await _functions.httpsCallable('purgeTestAccounts').call({
        'dryRun': false,
        'confirmationToken': token,
        'uids': chosen.toList(),
      });
      final data = Map<String, dynamic>.from(result.data as Map);
      final deleted = (data['deleted'] as List? ?? const []).length;
      final skipped = (data['skipped'] as List? ?? const []).length;
      _snack(
        '$deleted hesap silindi${skipped > 0 ? ', $skipped atlandı' : ''}.',
      );
    } on FirebaseFunctionsException catch (e) {
      _snack(e.message ?? 'Silme yapılamadı.');
    } catch (e) {
      _snack('Silme yapılamadı: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.redAccent.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Eski test hesaplarını temizle',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Yalnızca süper yönetici. Önce liste çıkar, siz seçip onaylarsınız. '
            'Gerçek müşteri/usta hesaplarına dokunulmaz.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: _busy ? null : _preview,
            icon: _busy
                ? const SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.delete_sweep_outlined, size: 18),
            label: const Text('Test hesaplarını listele'),
          ),
        ],
      ),
    );
  }
}
