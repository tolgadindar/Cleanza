import 'package:flutter/material.dart';

import '../../../core/marketplace/job_visibility_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/users/public_display_name.dart';
import '../../../models/job_card.dart';
import '../../../models/user_model.dart';

/// Mirrors INVITABLE_STATUSES in
/// functions/src/marketplace/cleanza_job_invite.ts — keep in sync.
const _invitableStatuses = {
  'open',
  'pending',
  'waiting_offers',
  'offer_received',
  'offer_submitted',
  'pending_offers',
  'published',
  'ready_for_offers',
  'discovery_request_open',
};

/// Whether the CRM offers "Ustayı Davet Et". Only Cleanza's own bookings; a
/// customer's managed job is never invitable. The server re-checks everything.
bool canInviteProviderToJob(JobCard job) {
  return job.cleanzaManaged &&
      job.cleanzaOperationalJob &&
      !job.dispatchedToInternalTeam &&
      (job.providerId ?? '').isEmpty &&
      (job.acceptedProviderId ?? '').isEmpty &&
      _invitableStatuses.contains(job.firestoreStatus);
}

/// What the usta's own app would say about [job] once invited. The server gate
/// does not cover client-only rules (e.g. an active job lock), so staff are
/// warned before inviting. Null means the usta will see the job.
String? inviteVisibilityWarning(UserModel provider, JobCard job) {
  final reason = JobVisibilityService.explainProviderRejection(
    provider,
    job.copyWith(
      invitedProviderId: provider.uid,
      firestoreStatus: 'open',
      offerStatus: 'waiting_offers',
      requiresDiscovery: false,
      discoveryRequired: false,
      visibleToDiscoveryProviders: false,
      publishedAt: DateTime.now(),
    ),
  );
  if (reason == null) return null;
  final label = switch (reason) {
    'provider_locked' => 'devam eden aktif işi var',
    'wrong_category' => 'bu kategori profilinde yok',
    'wrong_district' || 'service_area_missing' => 'hizmet bölgesi uymuyor',
    'documents_missing' => 'belgeleri onaylı değil',
    'interview_missing' => 'görüşme onayı yok',
    'emergency_not_allowed' => 'acil iş yetkisi yok',
    _ => reason,
  };
  return 'Uyarı: usta uygulamasında bu işi göremeyebilir ($label).';
}

class CrmInviteCandidate {
  const CrmInviteCandidate({required this.provider, required this.name});

  factory CrmInviteCandidate.fromUserDoc(
    String uid,
    Map<String, dynamic> data,
  ) {
    return CrmInviteCandidate(
      provider: UserModel.fromMap({...data, 'uid': uid}),
      name: PublicDisplayName.fullLegalNameFromMap(data, fallback: uid),
    );
  }

  final UserModel provider;
  final String name;

  String get city => (provider.serviceCity ?? provider.city ?? '').trim();
}

/// Single-usta picker. Pops with the chosen uid, or null when cancelled.
class CrmInviteProviderDialog extends StatefulWidget {
  const CrmInviteProviderDialog({
    super.key,
    required this.job,
    required this.candidates,
  });

  final JobCard job;
  final List<CrmInviteCandidate> candidates;

  @override
  State<CrmInviteProviderDialog> createState() =>
      _CrmInviteProviderDialogState();
}

class _CrmInviteProviderDialogState extends State<CrmInviteProviderDialog> {
  String _query = '';
  String? _selectedId;

  /// Same city as the job first, then by name.
  List<CrmInviteCandidate> get _sorted {
    final jobCity = (widget.job.city ?? '').trim().toLowerCase();
    int rank(CrmInviteCandidate c) => c.city.toLowerCase() == jobCity ? 0 : 1;
    final needle = _query.trim().toLowerCase();
    return widget.candidates
        .where(
          (c) =>
              needle.isEmpty ||
              c.name.toLowerCase().contains(needle) ||
              c.city.toLowerCase().contains(needle),
        )
        .toList()
      ..sort((a, b) {
        final byCity = rank(a).compareTo(rank(b));
        return byCity != 0 ? byCity : a.name.compareTo(b.name);
      });
  }

  @override
  Widget build(BuildContext context) {
    final items = _sorted;
    final selected = widget.candidates
        .where((c) => c.provider.uid == _selectedId)
        .firstOrNull;
    final warning = selected == null
        ? null
        : inviteVisibilityWarning(selected.provider, widget.job);

    return AlertDialog(
      title: const Text('Ustayı Davet Et'),
      content: SizedBox(
        width: 420,
        height: 420,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${widget.job.title} — ${widget.job.city ?? ''}'),
            const SizedBox(height: 4),
            Text(
              'Bu işi yalnızca seçtiğiniz usta görür ve teklif verebilir.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
            TextField(
              decoration: const InputDecoration(labelText: 'Usta veya il ara'),
              onChanged: (v) => setState(() => _query = v),
            ),
            Expanded(
              child: items.isEmpty
                  ? const Center(child: Text('Onaylı usta bulunamadı.'))
                  : ListView.builder(
                      itemCount: items.length,
                      itemBuilder: (context, index) {
                        final candidate = items[index];
                        final uid = candidate.provider.uid;
                        final picked = uid == _selectedId;
                        return ListTile(
                          dense: true,
                          selected: picked,
                          leading: Icon(
                            picked
                                ? Icons.radio_button_checked
                                : Icons.radio_button_off,
                          ),
                          title: Text(candidate.name),
                          subtitle: Text(
                            [
                              if (candidate.city.isNotEmpty) candidate.city,
                              if (uid == widget.job.invitedProviderId)
                                'şu an davetli',
                            ].join(' · '),
                          ),
                          onTap: () => setState(() => _selectedId = uid),
                        );
                      },
                    ),
            ),
            if (warning != null)
              Text(
                warning,
                style: TextStyle(color: AppTheme.accentMustard, fontSize: 12),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Vazgeç'),
        ),
        FilledButton(
          onPressed: _selectedId == null
              ? null
              : () => Navigator.pop(context, _selectedId),
          child: const Text('Davet Et'),
        ),
      ],
    );
  }
}
