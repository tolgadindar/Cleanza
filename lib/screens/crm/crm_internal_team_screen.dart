import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

/// CRM: "Cleanza Ekibi" — kullanıcının kişisel olarak seçip il bazlı
/// güvendiği, onaylı usta hesapları arasından işaretlediği küçük bir grup.
/// Bu ekranın tek işi üyelik işaretini yönetmek; işe yönlendirme
/// `crm_jobs_screen.dart`'taki "Cleanza Ekibine Yönlendir" aksiyonundan
/// yapılır (bkz. functions/src/admin/internal_team_dispatch.ts).
class CrmInternalTeamScreen extends StatefulWidget {
  const CrmInternalTeamScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmInternalTeamScreen> createState() => _CrmInternalTeamScreenState();
}

class _CrmInternalTeamScreenState extends State<CrmInternalTeamScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _providers = const [];
  String _search = '';
  String? _busyProviderId;

  bool get _authorized =>
      CrmPermissionGuard.canManageInternalTeam(widget.staff);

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
      final snap = await FirebaseFirestore.instance
          .collection('users')
          .where('isProvider', isEqualTo: true)
          .where('providerStatus', isEqualTo: 'approved')
          .limit(300)
          .get();
      final providers = snap.docs.map((doc) {
        final data = doc.data();
        return {
          'id': doc.id,
          'name': (data['legalFullName'] ?? data['displayName'] ?? doc.id)
              .toString(),
          'city': data['serviceCity']?.toString(),
          'primaryCategory':
              (data['primaryCategory'] ?? data['profession'])?.toString(),
          'isMember': data['isCleanzaInternalTeam'] == true,
          'province': data['internalTeamProvince']?.toString(),
        };
      }).toList();
      providers.sort((a, b) {
        final memberDiff =
            (b['isMember'] as bool ? 1 : 0) - (a['isMember'] as bool ? 1 : 0);
        if (memberDiff != 0) return memberDiff;
        return (a['name'] as String).compareTo(b['name'] as String);
      });
      if (mounted) {
        setState(() {
          _providers = providers;
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = 'Kayıtlar yüklenemedi: $e';
          _loading = false;
        });
      }
    }
  }

  Future<void> _setMembership(
    String providerId,
    bool isMember, {
    String? province,
  }) async {
    setState(() => _busyProviderId = providerId);
    try {
      await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('setInternalTeamMembership')
          .call(<String, dynamic>{
            'providerId': providerId,
            'isMember': isMember,
            if (province != null) 'province': province,
          });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            isMember
                ? 'Cleanza Ekibine eklendi.'
                : 'Cleanza Ekibinden çıkarıldı.',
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
      if (mounted) setState(() => _busyProviderId = null);
    }
  }

  Future<void> _promptAddToTeam(String providerId, String? suggestedCity) async {
    final controller = TextEditingController(text: suggestedCity ?? '');
    final province = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cleanza Ekibine Ekle'),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(
            labelText: 'İl',
            hintText: 'örn. İzmir',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, controller.text.trim()),
            child: const Text('Ekle'),
          ),
        ],
      ),
    );
    if (province == null || province.isEmpty) return;
    await _setMembership(providerId, true, province: province);
  }

  @override
  Widget build(BuildContext context) {
    if (!_authorized) {
      return const Scaffold(
        body: Center(
          child: Text(
            'Bu alan yalnızca Cleanza Ekibi yönetim yetkisine sahip personel içindir.',
          ),
        ),
      );
    }

    final filtered = _search.trim().isEmpty
        ? _providers
        : _providers
              .where(
                (p) => (p['name'] as String).toLowerCase().contains(
                  _search.trim().toLowerCase(),
                ),
              )
              .toList();
    final members = filtered.where((p) => p['isMember'] == true).toList();
    final nonMembers = filtered.where((p) => p['isMember'] != true).toList();

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Cleanza Ekibi',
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
                  'İl bazlı, kişisel olarak güvendiğiniz ustalardan oluşan '
                  'ekip. Bu ustalara işleri "İşler" ekranından manuel '
                  'fiyatla doğrudan yönlendirebilirsiniz.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.65),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  style: const TextStyle(color: AppTheme.textCream),
                  decoration: InputDecoration(
                    hintText: 'Usta ara…',
                    hintStyle: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.45),
                    ),
                    isDense: true,
                    filled: true,
                    fillColor: AppTheme.surfaceOlive,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(8),
                    ),
                  ),
                  onChanged: (v) => setState(() => _search = v),
                ),
                const SizedBox(height: 20),
                Text(
                  'Ekip Üyeleri (${members.length})',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.bold,
                    fontSize: 15,
                  ),
                ),
                const SizedBox(height: 8),
                if (members.isEmpty)
                  Text(
                    'Henüz ekip üyesi yok.',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                    ),
                  )
                else
                  for (final p in members) _buildMemberCard(p),
                const SizedBox(height: 24),
                const Divider(color: AppTheme.secondaryGrey),
                const SizedBox(height: 12),
                Text(
                  'Onaylı Ustalar',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.bold,
                    fontSize: 15,
                  ),
                ),
                const SizedBox(height: 8),
                for (final p in nonMembers) _buildCandidateCard(p),
              ],
            ),
    );
  }

  Widget _buildMemberCard(Map<String, dynamic> p) {
    final id = p['id'] as String;
    final busy = _busyProviderId == id;
    return Card(
      color: const Color(0xFF3D4F3C),
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: const Icon(Icons.verified_user, color: AppTheme.accentMustard),
        title: Text(
          p['name'] as String,
          style: const TextStyle(color: AppTheme.textCream),
        ),
        subtitle: Text(
          [
            if (p['province'] != null) 'İl: ${p['province']}',
            if (p['primaryCategory'] != null) p['primaryCategory'],
          ].join(' • '),
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
        ),
        trailing: busy
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : TextButton(
                onPressed: () => _setMembership(id, false),
                child: const Text('Çıkar'),
              ),
      ),
    );
  }

  Widget _buildCandidateCard(Map<String, dynamic> p) {
    final id = p['id'] as String;
    final busy = _busyProviderId == id;
    return Card(
      color: const Color(0xFF3D4F3C),
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        title: Text(
          p['name'] as String,
          style: const TextStyle(color: AppTheme.textCream),
        ),
        subtitle: Text(
          [
            if (p['city'] != null) p['city'],
            if (p['primaryCategory'] != null) p['primaryCategory'],
          ].join(' • '),
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
        ),
        trailing: busy
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : OutlinedButton(
                onPressed: () => _promptAddToTeam(id, p['city'] as String?),
                child: const Text('Ekibe Ekle'),
              ),
      ),
    );
  }
}
