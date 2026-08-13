import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/services/service_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';

/// CRM: Usta belge sistemi (operatör onayı 2026-08-03) — regulated
/// kategoriler için ustaların gönderdiği "mesleki belgem var" beyanlarını
/// admin burada onaylar/reddeder. Onaylanmadan bu kategorilerde riskli
/// işlere teklif verilemez (bkz. functions/regulated_work_gate.ts).
class CrmProviderCapabilityReviewScreen extends StatefulWidget {
  const CrmProviderCapabilityReviewScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmProviderCapabilityReviewScreen> createState() =>
      _CrmProviderCapabilityReviewScreenState();
}

class _CrmProviderCapabilityReviewScreenState
    extends State<CrmProviderCapabilityReviewScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _items = const [];
  final Map<String, String> _providerNames = {};
  String? _busyId;
  String _gateMode = 'grandfather';
  bool _gateModeBusy = false;

  bool get _authorized =>
      CrmPermissionGuard.canReviewProviderCapabilities(widget.staff);

  @override
  void initState() {
    super.initState();
    if (_authorized) _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('listProviderCapabilityRequests').call(<String, dynamic>{});
      final data = Map<String, dynamic>.from(result.data as Map);
      final items = (data['items'] as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      await _hydrateProviderNames(items);
      setState(() {
        _items = items;
        _gateMode = data['gateMode']?.toString() == 'strict'
            ? 'strict'
            : 'grandfather';
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Kayıtlar yüklenemedi: $e';
        _loading = false;
      });
    }
  }

  Future<void> _hydrateProviderNames(List<Map<String, dynamic>> items) async {
    final ids = items
        .map((e) => '${e['providerId']}')
        .where((id) => id.isNotEmpty && !_providerNames.containsKey(id))
        .toSet();
    for (final id in ids) {
      try {
        final snap = await FirebaseFirestore.instance
            .collection('users')
            .doc(id)
            .get();
        final data = snap.data();
        _providerNames[id] =
            (data?['legalFullName'] ?? data?['displayName'] ?? id).toString();
      } catch (_) {
        _providerNames[id] = id;
      }
    }
  }

  String _categoryLabel(String categoryId) {
    final config = ServiceCatalog.resolve(serviceId: categoryId);
    return config?.serviceName ?? categoryId;
  }

  Future<void> _setGateMode(String mode) async {
    if (mode == _gateMode || _gateModeBusy) return;
    setState(() => _gateModeBusy = true);
    try {
      await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('setRegulatedWorkGateMode').call(<String, dynamic>{
        'mode': mode,
      });
      if (!mounted) return;
      setState(() => _gateMode = mode);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            mode == 'strict'
                ? 'Sıkı mod aktif: onaysız ustalar artık regulated işlere teklif veremez.'
                : 'Geçiş (grandfather) modu aktif: kapı henüz kimseyi engellemiyor.',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Hata: $e')));
    } finally {
      if (mounted) setState(() => _gateModeBusy = false);
    }
  }

  Future<void> _review(Map<String, dynamic> item, String status) async {
    final providerId = '${item['providerId']}';
    final categoryId = '${item['categoryId']}';
    final id = '${item['id']}';
    setState(() => _busyId = id);
    try {
      await FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('setProviderCapabilityStatus').call(<String, dynamic>{
        'providerId': providerId,
        'categoryId': categoryId,
        'status': status,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            status == 'approved'
                ? 'Belge onaylandı.'
                : 'Belge reddedildi.',
          ),
        ),
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Hata: $e')));
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_authorized) {
      return const Scaffold(
        body: Center(
          child: Text('Bu alan yalnızca usta belge onay yetkisine sahip personel içindir.'),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Usta Belge Onayı'),
        backgroundColor: AppTheme.backgroundOlive,
        actions: [
          IconButton(
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Text(
                _error!,
                style: const TextStyle(color: Colors.redAccent),
              ),
            )
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  'Regulated kategorilerde (elektrik, su tesisatı, doğal gaz/kombi, '
                  'yüksekte çalışma vb.) usta "belgem var" dediğinde burada '
                  'inceleme kuyruğuna düşer. Onaylanana kadar o ustanın ilgili '
                  'kategoride riskli işlere teklif vermesi sistem tarafından '
                  'engellenir — sıkı moddayken.',
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.65)),
                ),
                const SizedBox(height: 12),
                _buildGateModeBanner(),
                const SizedBox(height: 12),
                if (_items.isEmpty)
                  Center(
                    child: Padding(
                      padding: const EdgeInsets.only(top: 24),
                      child: Text(
                        'Henüz belge talebi yok.',
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.7),
                        ),
                      ),
                    ),
                  )
                else
                  for (final item in _items) _buildCard(item),
              ],
            ),
    );
  }

  Widget _buildGateModeBanner() {
    final isStrict = _gateMode == 'strict';
    return Card(
      color: const Color(0xFF3D4F3C),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  isStrict ? Icons.lock_outline : Icons.timelapse_outlined,
                  color: isStrict ? Colors.redAccent : Colors.orangeAccent,
                  size: 18,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    isStrict
                        ? 'Sıkı mod: onaysız usta regulated işe teklif veremez.'
                        : 'Geçiş (grandfather) modu: kapı henüz kimseyi engellemiyor, '
                              'belgesiz ustalar da teklif verebilir.',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w600,
                      fontSize: 13,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                OutlinedButton(
                  onPressed: (_gateModeBusy || !isStrict)
                      ? null
                      : () => _setGateMode('grandfather'),
                  child: const Text('Geçiş moduna al'),
                ),
                const SizedBox(width: 8),
                FilledButton(
                  onPressed: (_gateModeBusy || isStrict)
                      ? null
                      : () => _setGateMode('strict'),
                  child: const Text('Sıkı moda geç'),
                ),
                if (_gateModeBusy) ...[
                  const SizedBox(width: 8),
                  const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCard(Map<String, dynamic> item) {
    final id = '${item['id']}';
    final providerId = '${item['providerId']}';
    final categoryId = '${item['categoryId']}';
    final subcategoryLabel = item['subcategoryLabel']?.toString();
    final status = '${item['status']}';
    final requiredDocuments = (item['requiredDocuments'] as List? ?? [])
        .map((e) => '$e')
        .join(', ');
    final isTestData = item['isTestData'] == true;
    final busy = _busyId == id;

    final statusColor = switch (status) {
      'approved' => Colors.greenAccent,
      'rejected' => Colors.redAccent,
      _ => Colors.orangeAccent,
    };
    final statusLabel = switch (status) {
      'approved' => 'Onaylı',
      'rejected' => 'Reddedildi',
      _ => 'İnceleme bekliyor',
    };

    return Card(
      color: const Color(0xFF3D4F3C),
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    _providerNames[providerId] ?? providerId,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                if (isTestData)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 6,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.blueGrey.withValues(alpha: 0.3),
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: const Text(
                      'TEST',
                      style: TextStyle(color: Colors.white70, fontSize: 10),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              subcategoryLabel != null && subcategoryLabel.isNotEmpty
                  ? '${_categoryLabel(categoryId)} — $subcategoryLabel'
                  : _categoryLabel(categoryId),
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85)),
            ),
            if (requiredDocuments.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(
                  'Gerekli belge: $requiredDocuments',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.55),
                    fontSize: 12,
                  ),
                ),
              ),
            const SizedBox(height: 6),
            Text(
              statusLabel,
              style: TextStyle(color: statusColor, fontWeight: FontWeight.w600),
            ),
            if (status != 'approved') ...[
              const SizedBox(height: 8),
              Row(
                children: [
                  FilledButton(
                    onPressed: busy ? null : () => _review(item, 'approved'),
                    child: const Text('Onayla'),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton(
                    onPressed: busy ? null : () => _review(item, 'rejected'),
                    child: const Text('Reddet'),
                  ),
                  if (busy) ...[
                    const SizedBox(width: 8),
                    const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                  ],
                ],
              ),
            ] else
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  onPressed: busy ? null : () => _review(item, 'rejected'),
                  child: const Text('Onayı geri al'),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
