import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/services/provider_document_status.dart';
import '../../core/services/service_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../core/users/public_display_name.dart';
import '../../models/staff_model.dart';
import '../../services/firestore_service.dart';
import '../../features/products/widgets/crm_product_listing_review_card.dart';

/// One provider's merged review state — account approval, category-specific
/// providerCapabilities requests, and general verificationDocuments — so the
/// CRM list shows one card per provider instead of three disconnected lists.
class _ProviderReviewSummary {
  _ProviderReviewSummary({
    required this.providerId,
    required this.name,
    required this.isTestData,
    required this.accountStatus,
    required this.primaryCategory,
    required this.serviceCity,
    required this.capabilityItems,
    required this.generalDocs,
  });

  final String providerId;
  final String name;
  final bool isTestData;
  final String? accountStatus;
  final String? primaryCategory;
  final String? serviceCity;
  final List<Map<String, dynamic>> capabilityItems;
  final List<Map<String, dynamic>> generalDocs;

  bool get accountPending => accountStatus == 'pending_review';

  int get pendingDocCount => generalDocs
      .where((d) => (d['status']?.toString() ?? 'pending') == 'pending')
      .length;

  int get pendingCapabilityCount => capabilityItems
      .where((d) => (d['status']?.toString() ?? 'pending') == 'pending')
      .length;

  int get totalPendingCount =>
      (accountPending ? 1 : 0) + pendingDocCount + pendingCapabilityCount;
}

Future<void> _callSetProviderAccountStatus(
  String providerId,
  String status, {
  String? reason,
}) {
  return FirebaseFunctions.instanceFor(region: 'us-central1')
      .httpsCallable('setProviderAccountStatus')
      .call(<String, dynamic>{
        'providerId': providerId,
        'status': status,
        if (reason != null) 'reason': reason,
      });
}

Future<void> _callSetVerificationDocumentStatus(
  String providerId,
  String docType,
  String status,
) {
  return FirebaseFunctions.instanceFor(region: 'us-central1')
      .httpsCallable('setVerificationDocumentStatus')
      .call(<String, dynamic>{
        'providerId': providerId,
        'docType': docType,
        'status': status,
      });
}

Future<void> _callSetProviderCapabilityStatus(
  String providerId,
  String categoryId,
  String status,
) {
  return FirebaseFunctions.instanceFor(region: 'us-central1')
      .httpsCallable('setProviderCapabilityStatus')
      .call(<String, dynamic>{
        'providerId': providerId,
        'categoryId': categoryId,
        'status': status,
      });
}

Future<String?> _promptRejectionReason(BuildContext context) async {
  final controller = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Ret nedeni'),
      content: TextField(
        controller: controller,
        decoration: const InputDecoration(hintText: 'Zorunlu — kısa açıklama'),
        maxLines: 3,
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('İptal'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(ctx, controller.text),
          child: const Text('Reddet'),
        ),
      ],
    ),
  );
}

String categoryLabel(String categoryId) {
  if (categoryId == 'product_seller') return 'Ürün + montaj satıcısı';
  final config = ServiceCatalog.resolve(serviceId: categoryId);
  return config?.serviceName ?? categoryId;
}

// Solid (not alpha-blended) fill deliberately — a semi-transparent chip
// over a background that itself changes color between day/night (CRM
// surfaces do) shifts the *effective* backdrop, so a fixed white70 label
// that read fine on dark olive goes near-invisible on a light day-mode
// backdrop. A solid blueGrey.shade700 stays legible either way.
Widget testDataBadge() => Container(
  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
  decoration: BoxDecoration(
    color: Colors.blueGrey.shade700,
    borderRadius: BorderRadius.circular(4),
  ),
  child: const Text(
    'TEST',
    style: TextStyle(color: Colors.white, fontSize: 10),
  ),
);

/// CRM: Usta belge sistemi (operatör onayı 2026-08-03, genişletme
/// 2026-08-17) — tek liste, usta başına tek kart. Karta dokununca
/// [CrmProviderReviewDetailScreen] açılır: hesap onayı (providerStatus),
/// kategoriye özel providerCapabilities başvuruları ve genel
/// verificationDocuments (kimlik/adres/adli sicil) hep birlikte, tek
/// yerden incelenip onaylanır/reddedilir.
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
  List<_ProviderReviewSummary> _summaries = const [];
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
      final result = await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('listProviderCapabilityRequests')
          .call(<String, dynamic>{});
      final data = Map<String, dynamic>.from(result.data as Map);
      final capabilityItems = (data['items'] as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();

      final usersSnap = await FirebaseFirestore.instance
          .collection('users')
          .where('isProvider', isEqualTo: true)
          .limit(200)
          .get();

      final byProvider = <String, Map<String, dynamic>>{};
      for (final doc in usersSnap.docs) {
        byProvider[doc.id] = doc.data();
      }
      // The page above is cut at 200 in no useful order; everyone with a
      // waiting document (what Gelen Kutusu lists) must be here regardless.
      final waiting = await FirestoreService()
          .getProvidersWithPendingDocuments()
          .first;
      for (final user in waiting) {
        byProvider['${user['uid']}'] = user;
      }
      for (final item in capabilityItems) {
        final id = '${item['providerId']}';
        if (id.isNotEmpty && !byProvider.containsKey(id)) {
          final snap = await FirebaseFirestore.instance
              .collection('users')
              .doc(id)
              .get();
          if (snap.exists) byProvider[id] = snap.data()!;
        }
      }

      final capabilityByProvider = <String, List<Map<String, dynamic>>>{};
      for (final item in capabilityItems) {
        final id = '${item['providerId']}';
        capabilityByProvider.putIfAbsent(id, () => []).add(item);
      }

      final summaries = <_ProviderReviewSummary>[];
      final consideredIds = {...byProvider.keys, ...capabilityByProvider.keys};
      for (final id in consideredIds) {
        final userData = byProvider[id] ?? const {};
        final docs = userData['verificationDocuments'];
        final generalDocs = <Map<String, dynamic>>[];
        if (docs is Map) {
          for (final entry in docs.entries) {
            final value = entry.value;
            if (value is! Map) continue;
            generalDocs.add({
              'providerId': id,
              'docType': entry.key,
              'url': value['url'],
              'status': value['status'],
            });
          }
        }
        final summary = _ProviderReviewSummary(
          providerId: id,
          name: PublicDisplayName.fullLegalNameFromMap(userData, fallback: id),
          isTestData: userData['isTestData'] == true,
          accountStatus: userData['providerStatus']?.toString(),
          primaryCategory:
              (userData['primaryCategory'] ?? userData['profession'])
                  ?.toString(),
          serviceCity: userData['serviceCity']?.toString(),
          capabilityItems: capabilityByProvider[id] ?? const [],
          generalDocs: generalDocs,
        );
        // Only show providers that actually need attention here —
        // approved-everywhere providers with no pending items would just
        // be noise in a review queue.
        if (summary.totalPendingCount > 0 ||
            summary.capabilityItems.isNotEmpty ||
            summary.generalDocs.isNotEmpty) {
          summaries.add(summary);
        }
      }
      summaries.sort(
        (a, b) => b.totalPendingCount.compareTo(a.totalPendingCount),
      );

      setState(() {
        _summaries = summaries;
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

  Future<void> _setGateMode(String mode) async {
    if (mode == _gateMode || _gateModeBusy) return;
    setState(() => _gateModeBusy = true);
    try {
      await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('setRegulatedWorkGateMode')
          .call(<String, dynamic>{'mode': mode});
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

  @override
  Widget build(BuildContext context) {
    if (!_authorized) {
      return const Scaffold(
        body: Center(
          child: Text(
            'Bu alan yalnızca usta belge onay yetkisine sahip personel içindir.',
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Usta Belge Onayı',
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
                  'Her usta tek kart — hesap onayı, genel belgeler ve '
                  'kategoriye özel belgeler karta dokununca açılan detay '
                  'sayfasında birlikte incelenir.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.65),
                  ),
                ),
                const SizedBox(height: 12),
                _buildGateModeBanner(),
                const SizedBox(height: 20),
                const CrmProductListingReviewCard(),
                if (_summaries.isEmpty)
                  Center(
                    child: Padding(
                      padding: const EdgeInsets.only(top: 24),
                      child: Text(
                        'İncelenecek usta yok.',
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.7),
                        ),
                      ),
                    ),
                  )
                else
                  for (final summary in _summaries)
                    _buildProviderCard(summary),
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
                    style: TextStyle(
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

  Widget _buildProviderCard(_ProviderReviewSummary summary) {
    final subtitleParts = [
      if (summary.primaryCategory != null && summary.primaryCategory!.isNotEmpty)
        summary.primaryCategory!,
      if (summary.serviceCity != null && summary.serviceCity!.isNotEmpty)
        summary.serviceCity!,
    ];
    final badges = <String>[
      if (summary.accountPending) 'Hesap onayı bekliyor',
      if (summary.pendingDocCount > 0) '${summary.pendingDocCount} belge',
      if (summary.pendingCapabilityCount > 0)
        '${summary.pendingCapabilityCount} kategori',
    ];

    return Card(
      color: const Color(0xFF3D4F3C),
      margin: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        onTap: () async {
          await Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => CrmProviderReviewDetailScreen(
                providerId: summary.providerId,
                providerName: summary.name,
              ),
            ),
          );
          if (mounted) _load();
        },
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      summary.name,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  if (summary.isTestData) testDataBadge(),
                  const SizedBox(width: 4),
                  Icon(
                    Icons.chevron_right,
                    color: AppTheme.textCream,
                    size: 20,
                  ),
                ],
              ),
              if (subtitleParts.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(
                    subtitleParts.join(' • '),
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                      fontSize: 12,
                    ),
                  ),
                ),
              if (badges.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    children: [
                      for (final badge in badges)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.orangeAccent.withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: Colors.orangeAccent.withValues(alpha: 0.4),
                            ),
                          ),
                          child: Text(
                            badge,
                            style: const TextStyle(
                              color: Colors.orangeAccent,
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                    ],
                  ),
                )
              else
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                    'Her şey onaylı',
                    style: TextStyle(
                      color: Colors.greenAccent.withValues(alpha: 0.8),
                      fontSize: 12,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Detay sayfası: tek usta için hesap onayı + genel belgeler + kategoriye
/// özel belgeler bir arada. Kendi verisini bağımsız yükler (liste ekranı
/// kapanınca yeniden fetch eder, ekstra state paylaşımı gerekmez).
class CrmProviderReviewDetailScreen extends StatefulWidget {
  const CrmProviderReviewDetailScreen({
    super.key,
    required this.providerId,
    required this.providerName,
  });

  final String providerId;
  final String providerName;

  @override
  State<CrmProviderReviewDetailScreen> createState() =>
      _CrmProviderReviewDetailScreenState();
}

class _CrmProviderReviewDetailScreenState
    extends State<CrmProviderReviewDetailScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _userData;
  List<Map<String, dynamic>> _capabilityItems = const [];
  String? _busyKey;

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
      final userSnap = await FirebaseFirestore.instance
          .collection('users')
          .doc(widget.providerId)
          .get();
      final result = await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('listProviderCapabilityRequests')
          .call(<String, dynamic>{});
      final data = Map<String, dynamic>.from(result.data as Map);
      final allItems = (data['items'] as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      setState(() {
        _userData = userSnap.data();
        _capabilityItems = allItems
            .where((e) => '${e['providerId']}' == widget.providerId)
            .toList();
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Yüklenemedi: $e';
        _loading = false;
      });
    }
  }

  Future<void> _reviewAccount(String status) async {
    String? reason;
    if (status == 'rejected') {
      reason = await _promptRejectionReason(context);
      if (reason == null || reason.trim().isEmpty) return;
    }
    setState(() => _busyKey = 'account');
    try {
      await _callSetProviderAccountStatus(
        widget.providerId,
        status,
        reason: reason,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            status == 'approved'
                ? 'Usta hesabı onaylandı — artık teklif verebilir.'
                : 'Usta hesabı reddedildi.',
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
      if (mounted) setState(() => _busyKey = null);
    }
  }

  Future<void> _reviewDocument(String docType, String status) async {
    setState(() => _busyKey = 'doc:$docType');
    try {
      await _callSetVerificationDocumentStatus(
        widget.providerId,
        docType,
        status,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            status == 'approved' ? 'Belge onaylandı.' : 'Belge reddedildi.',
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
      if (mounted) setState(() => _busyKey = null);
    }
  }

  Future<void> _reviewCapability(String categoryId, String status) async {
    setState(() => _busyKey = 'cap:$categoryId');
    try {
      await _callSetProviderCapabilityStatus(
        widget.providerId,
        categoryId,
        status,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            status == 'approved' ? 'Belge onaylandı.' : 'Belge reddedildi.',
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
      if (mounted) setState(() => _busyKey = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: widget.providerName,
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
          : _userData == null
          ? const Center(child: Text('Usta bulunamadı.'))
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                _buildAccountSection(),
                const SizedBox(height: 20),
                Divider(color: AppTheme.secondaryGrey),
                const SizedBox(height: 12),
                _buildGeneralDocsSection(),
                const SizedBox(height: 20),
                Divider(color: AppTheme.secondaryGrey),
                const SizedBox(height: 12),
                _buildCapabilitySection(),
              ],
            ),
    );
  }

  Widget _sectionTitle(String text) => Text(
    text,
    style: TextStyle(
      color: AppTheme.textCream,
      fontWeight: FontWeight.bold,
      fontSize: 15,
    ),
  );

  Widget _buildAccountSection() {
    final data = _userData!;
    final status = data['providerStatus']?.toString();
    final isPending = status == 'pending_review';
    final isTestData = data['isTestData'] == true;
    final busy = _busyKey == 'account';

    final statusLabel = switch (status) {
      'approved' => 'Onaylı',
      'rejected' => 'Reddedildi',
      'suspended' => 'Askıya alındı',
      _ => 'Ön incelemede',
    };
    final statusColor = switch (status) {
      'approved' => Colors.greenAccent,
      'rejected' || 'suspended' => Colors.redAccent,
      _ => Colors.orangeAccent,
    };

    return Card(
      color: const Color(0xFF3D4F3C),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: _sectionTitle('Hesap Onayı')),
                if (isTestData) testDataBadge(),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              'Usta bunu onaylamadan hiçbir işe teklif veremez.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.6),
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              statusLabel,
              style: TextStyle(color: statusColor, fontWeight: FontWeight.w600),
            ),
            if (data['primaryCategory'] != null || data['profession'] != null)
              Text(
                'Ana uzmanlık: ${data['primaryCategory'] ?? data['profession']}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.8),
                  fontSize: 12,
                ),
              ),
            if (data['serviceCity'] != null)
              Text(
                'Hizmet ili: ${data['serviceCity']}',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.8),
                  fontSize: 12,
                ),
              ),
            if (isPending) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  FilledButton(
                    onPressed: busy ? null : () => _reviewAccount('approved'),
                    child: const Text('Onayla'),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton(
                    onPressed: busy ? null : () => _reviewAccount('rejected'),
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
            ] else if (status == 'approved') ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  OutlinedButton(
                    onPressed: busy ? null : () => _reviewAccount('approved'),
                    child: const Text('Belgeleri Yeniden Onayla'),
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
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildGeneralDocsSection() {
    final docs = _userData!['verificationDocuments'];
    final entries = docs is Map ? docs.entries.toList() : const [];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _sectionTitle('Genel Belgeler (Kimlik / Adres / Adli Sicil)'),
        const SizedBox(height: 4),
        Text(
          'Ustanın profilinden ("Belgelerim") yüklediği genel belgeler.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.6),
            fontSize: 12,
          ),
        ),
        const SizedBox(height: 8),
        if (entries.isEmpty)
          Text(
            'Henüz yüklenmiş genel belge yok.',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
          )
        else
          for (final entry in entries)
            if (entry.value is Map)
              _buildDocRow(
                '${entry.key}',
                Map<String, dynamic>.from(entry.value as Map),
              ),
      ],
    );
  }

  Widget _buildDocRow(String docType, Map<String, dynamic> value) {
    final url = value['url']?.toString();
    final status = value['status']?.toString();
    final busy = _busyKey == 'doc:$docType';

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
      margin: const EdgeInsets.only(bottom: 8),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        ProviderDocumentType.label(docType),
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      Text(
                        statusLabel,
                        style: TextStyle(
                          color: statusColor,
                          fontWeight: FontWeight.w600,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                if (url != null && url.isNotEmpty)
                  TextButton(
                    onPressed: () => launchUrl(
                      Uri.parse(url),
                      mode: LaunchMode.externalApplication,
                    ),
                    child: const Text('Görüntüle'),
                  ),
              ],
            ),
            if (status != 'approved') ...[
              const SizedBox(height: 6),
              Row(
                children: [
                  OutlinedButton(
                    onPressed: busy
                        ? null
                        : () => _reviewDocument(docType, 'approved'),
                    child: const Text('Onayla'),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton(
                    onPressed: busy
                        ? null
                        : () => _reviewDocument(docType, 'rejected'),
                    child: const Text('Reddet'),
                  ),
                  if (busy) ...[
                    const SizedBox(width: 8),
                    const SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                  ],
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildCapabilitySection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _sectionTitle('Kategoriye Özel Belgeler (Rozetli Usta)'),
        const SizedBox(height: 4),
        Text(
          'Regulated kategorilerde (elektrik, su tesisatı, doğal gaz/kombi, '
          'yüksekte çalışma vb.) usta "belgem var" dediğinde burada '
          'inceleme kuyruğuna düşer.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.6),
            fontSize: 12,
          ),
        ),
        const SizedBox(height: 8),
        if (_capabilityItems.isEmpty)
          Text(
            'Henüz kategoriye özel belge talebi yok.',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
          )
        else
          for (final item in _capabilityItems) _buildCapabilityCard(item),
      ],
    );
  }

  Widget _buildCapabilityCard(Map<String, dynamic> item) {
    final categoryId = '${item['categoryId']}';
    final subcategoryLabel = item['subcategoryLabel']?.toString();
    final status = '${item['status']}';
    final requiredDocuments = (item['requiredDocuments'] as List? ?? [])
        .map((e) => '$e')
        .join(', ');
    final busy = _busyKey == 'cap:$categoryId';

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
      margin: const EdgeInsets.only(bottom: 8),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              subcategoryLabel != null && subcategoryLabel.isNotEmpty &&
                      subcategoryLabel != categoryLabel(categoryId)
                  ? '${categoryLabel(categoryId)} — $subcategoryLabel'
                  : categoryLabel(categoryId),
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w600,
              ),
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
                    onPressed: busy
                        ? null
                        : () => _reviewCapability(categoryId, 'approved'),
                    child: const Text('Onayla'),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton(
                    onPressed: busy
                        ? null
                        : () => _reviewCapability(categoryId, 'rejected'),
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
                  onPressed: busy
                      ? null
                      : () => _reviewCapability(categoryId, 'rejected'),
                  child: const Text('Onayı geri al'),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
