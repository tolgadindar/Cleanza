import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/crm_job_timeline.dart';
import '../../core/jobs/job_display_formatter.dart';
import '../../core/jobs/job_media_display_item.dart';
import '../../core/legal/legal_document_types.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/pricing/offer_pricing_snapshot.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/admin_audit_log_model.dart';
import '../../models/job_card.dart';
import '../../models/job_workflow.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../legal/my_legal_documents_screen.dart';
import '../../widgets/provider/job_media_thumbnail.dart';
import 'crm_dashboard_data.dart';
import 'crm_job_detail_admin_panel.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmJobDetailScreen extends ConsumerWidget {
  const CrmJobDetailScreen({super.key, required this.jobId});

  final String jobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jobAsync = ref.watch(jobByIdProvider(jobId));
    final staff = ref.watch(currentStaffProvider).valueOrNull;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'İş Detayı',
      ),
      body: jobAsync.when(
        loading: () => Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (error, _) => Center(
          child: CrmQueryErrorCard(
            queryName: 'İş',
            error: error,
            onRetry: () => ref.invalidate(jobByIdProvider(jobId)),
          ),
        ),
        data: (job) {
          if (job == null) {
            return const Center(
              child: CrmEmptyState(message: 'Kayıt bulunamadı.'),
            );
          }
          return _CrmJobDetailBody(job: job, staff: staff);
        },
      ),
    );
  }
}

class _CrmJobDetailBody extends ConsumerStatefulWidget {
  const _CrmJobDetailBody({required this.job, this.staff});

  final JobCard job;
  final StaffModel? staff;

  @override
  ConsumerState<_CrmJobDetailBody> createState() => _CrmJobDetailBodyState();
}

class _CrmJobDetailBodyState extends ConsumerState<_CrmJobDetailBody>
    with SingleTickerProviderStateMixin {
  late TabController _tabs;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 10, vsync: this);
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  void _refresh() => ref.invalidate(jobByIdProvider(widget.job.id));

  @override
  Widget build(BuildContext context) {
    final job = widget.job;
    final offersAsync = ref.watch(jobOffersProvider(job.id));
    final customerAsync = ref.watch(userByIdProvider(job.customerId));
    final allJobs =
        ref.watch(adminLiveJobsProvider).valueOrNull ?? const <JobCard>[];
    final auditAsync = ref.watch(jobAuditLogsProvider(job.id));
    final taskLogsAsync = ref.watch(jobTaskLogsProvider(job.id));

    return Column(
      children: [
        Material(
          color: AppTheme.surfaceOlive,
          child: TabBar(
            controller: _tabs,
            isScrollable: true,
            indicatorColor: AppTheme.accentMustard,
            labelColor: AppTheme.accentMustard,
            unselectedLabelColor: AppTheme.secondaryGrey,
            tabs: const [
              Tab(text: 'Genel'),
              Tab(text: 'Müşteri'),
              Tab(text: 'Teklifler'),
              Tab(text: 'Kabul'),
              Tab(text: 'Akış'),
              Tab(text: 'Medya'),
              Tab(text: 'Sözleşmeler'),
              Tab(text: 'Muhasebe'),
              Tab(text: 'Loglar'),
              Tab(text: 'Müdahale'),
            ],
          ),
        ),
        Expanded(
          child: TabBarView(
            controller: _tabs,
            children: [
              _generalTab(job),
              _customerTab(job, customerAsync, allJobs),
              _offersTab(offersAsync, acceptedOnly: false),
              _acceptedOfferTab(job, offersAsync),
              _workflowTab(job, offersAsync),
              _mediaTab(job),
              _contractsTab(job),
              _paymentTab(job, offersAsync),
              _logsTab(job, offersAsync, auditAsync, taskLogsAsync),
              widget.staff != null
                  ? CrmJobDetailAdminPanel(
                      job: job,
                      staff: widget.staff!,
                      onChanged: _refresh,
                    )
                  : const CrmEmptyState(
                      message: 'Bu işlem için yetkiniz yok.',
                      icon: Icons.lock_outline,
                    ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _generalTab(JobCard job) {
    final answers = job.answers;
    return _scroll([
      Row(
        children: [
          Expanded(child: _row('İş ID', shortJobId(job.id))),
          IconButton(
            tooltip: 'Tam ID kopyala',
            onPressed: () {
              Clipboard.setData(ClipboardData(text: job.id));
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('İş ID panoya kopyalandı.')),
              );
            },
            icon: Icon(
              Icons.copy,
              color: AppTheme.accentMustard,
              size: 18,
            ),
          ),
        ],
      ),
      _row(
        'Durum',
        JobStatusMapper.turkishLabel(job.firestoreStatus, job: job),
      ),
      _row(
        'Teklif durumu',
        JobDisplayFormatter.formatOfferStatus(job.offerStatus),
      ),
      _row('Ödeme', _paymentStatusLabel(job.paymentStatus)),
      _row('Kategori', job.category),
      _row('Hizmet', job.serviceName ?? '—'),
      _row(
        'Konum',
        '${job.city ?? "—"} / ${job.district ?? "—"} / ${job.neighborhood ?? "—"}',
      ),
      _row('Aciliyet', job.isUrgent ? 'Acil' : 'Planlı'),
      _row('Kaynak', jobSourceLabel(job)),
      _row('Oluşturulma', formatDateTime(job.createdAt)),
      _row('Güncelleme', formatDateTime(job.updatedAt)),
      _row('Teklif sayısı', '${job.offerCount}'),
      if (isTestJob(job)) const CrmStatusChip(label: 'Test verisi'),
      const SizedBox(height: 12),
      Text(
        job.description,
        style: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.9),
          height: 1.4,
        ),
      ),
      if (answers != null && answers.isNotEmpty) ...[
        const SizedBox(height: 16),
        Text(
          'İş açılış cevapları',
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        for (final entry in answers.entries)
          _row(
            JobDisplayFormatter.formatLabel(entry.key),
            JobDisplayFormatter.formatValue(entry.value, key: entry.key),
          ),
      ],
    ]);
  }

  Widget _customerTab(
    JobCard job,
    AsyncValue<UserModel?> customerAsync,
    List<JobCard> allJobs,
  ) {
    final customerJobs = allJobs
        .where((j) => j.customerId == job.customerId)
        .toList();
    final active = customerJobs
        .where((j) => !JobStatusMapper.isTerminal(j.firestoreStatus, job: j))
        .length;
    final completed = customerJobs
        .where(
          (j) =>
              JobStatusMapper.normalize(j.firestoreStatus) ==
              JobStatusValue.completed,
        )
        .length;
    final complaints = customerJobs
        .where(
          (j) =>
              JobStatusMapper.normalize(j.firestoreStatus) ==
              JobStatusValue.disputed,
        )
        .length;

    return customerAsync.when(
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (_, __) =>
          const CrmEmptyState(message: 'Müşteri bilgisi yüklenemedi.'),
      data: (customer) => _scroll([
        _row('Ad', customer?.displayName ?? '—'),
        _row('E-posta', customer?.email ?? '—'),
        _row('Telefon', customer?.phoneNumber ?? '—'),
        _row(
          'Adres',
          '${job.addressNote ?? "—"}, ${job.neighborhood ?? ""} ${job.district ?? ""} / ${job.city ?? ""}',
        ),
        _row('Toplam iş', '${customerJobs.length}'),
        _row('Aktif iş', '$active'),
        _row('Tamamlanan iş', '$completed'),
        _row('Şikayet / sorunlu', '$complaints'),
        _row('Müşteri ID', job.customerId),
      ]),
    );
  }

  Widget _offersTab(
    AsyncValue<List<Map<String, dynamic>>> offersAsync, {
    required bool acceptedOnly,
  }) {
    return offersAsync.when(
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (_, __) => const CrmEmptyState(message: 'Teklifler yüklenemedi.'),
      data: (offers) {
        final list = acceptedOnly
            ? offers.where((o) => o['status'] == 'accepted').toList()
            : offers;
        if (list.isEmpty) {
          return const CrmEmptyState(message: 'Henüz kayıt yok.');
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: list.length,
          separatorBuilder: (_, __) => const SizedBox(height: 8),
          itemBuilder: (context, i) => _offerCard(list[i]),
        );
      },
    );
  }

  Widget _offerCard(Map<String, dynamic> offer) {
    final snap = OfferPricingSnapshot.fromOfferMap(offer);
    final hasFinance = snap.providerAmount > 0 && snap.customerTotal > 0;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            offer['providerName']?.toString() ??
                offer['providerId']?.toString() ??
                'Usta',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          Text(
            offer['providerEmail']?.toString() ?? '',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          Text(
            'Durum: ${offer['status'] ?? '—'}',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          Text(
            'Oluşturulma: ${formatDateTime(_parseDate(offer['createdAt']))}',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
          if (hasFinance) ...[
            Text(
              'Usta: ${formatMoneyTry(snap.providerAmount)} • Müşteri: ${formatMoneyTry(snap.customerTotal)}',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontSize: 12,
              ),
            ),
          ] else
            const CrmStatusChip(
              label: 'Eksik finans verisi',
              color: Colors.orange,
            ),
        ],
      ),
    );
  }

  Widget _acceptedOfferTab(
    JobCard job,
    AsyncValue<List<Map<String, dynamic>>> offersAsync,
  ) {
    return offersAsync.when(
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (_, __) =>
          const CrmEmptyState(message: 'Teklif bilgisi yüklenemedi.'),
      data: (offers) {
        Map<String, dynamic>? accepted;
        for (final o in offers) {
          if (o['status'] == 'accepted') {
            accepted = o;
            break;
          }
        }
        if (accepted == null && job.acceptedOfferId != null) {
          for (final o in offers) {
            if (o['id'] == job.acceptedOfferId) {
              accepted = o;
              break;
            }
          }
        }
        if (accepted == null) {
          return const CrmEmptyState(message: 'Henüz kayıt yok.');
        }
        final snap = OfferPricingSnapshot.fromOfferMap(accepted);
        return _scroll([
          _row(
            'Kabul teklif ID',
            accepted['id']?.toString() ?? job.acceptedOfferId ?? '—',
          ),
          _row(
            'Kabul usta ID',
            job.acceptedProviderId ?? accepted['providerId']?.toString() ?? '—',
          ),
          _row('Usta', accepted['providerName']?.toString() ?? '—'),
          _row('Usta tutarı', formatMoneyTry(snap.providerAmount)),
          _row('Müşteri toplam', formatMoneyTry(snap.customerTotal)),
          _row('Ödeme durumu', _paymentStatusLabel(job.paymentStatus)),
          _row(
            'Usta kilidi',
            job.acceptedProviderId != null ? 'Kontrol edin' : '—',
          ),
          const SizedBox(height: 12),
          _offerCard(accepted),
        ]);
      },
    );
  }

  Widget _workflowTab(
    JobCard job,
    AsyncValue<List<Map<String, dynamic>>> offersAsync,
  ) {
    final offers = offersAsync.valueOrNull ?? [];
    final events = buildJobTimeline(job: job, offers: offers);
    if (events.isEmpty) {
      return const CrmEmptyState(message: 'Henüz kayıt yok.');
    }
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: events.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (context, i) {
        final e = events[i];
        return ListTile(
          leading: Icon(e.icon, color: e.color, size: 20),
          tileColor: AppTheme.surfaceOlive,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          title: Text(
            e.title,
            style: TextStyle(color: AppTheme.textCream),
          ),
          subtitle: Text(
            [
              if (e.timestamp != null) formatDateTime(e.timestamp),
              if (e.actor != null) 'Aktör: ${e.actor}',
              if (e.note != null) e.note,
            ].whereType<String>().join(' • '),
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
          ),
        );
      },
    );
  }

  Widget _mediaTab(JobCard job) {
    final wf = job.workflow ?? const JobWorkflowState();
    final creationMedia = job.mediaItems;
    final sections = <String, List<JobWorkflowMediaEntry>>{
      'Önce medya': wf.beforeMedia,
      'Sırasında medya': wf.duringMedia,
      'Sonra medya': wf.afterMedia,
    };

    return _scroll([
      Text(
        'İş oluşturma medyası: ${job.resolvedMediaCount} dosya',
        style: TextStyle(color: AppTheme.textCream),
      ),
      const SizedBox(height: 12),
      Text(
        'Müşteri iş açılış medyası',
        style: TextStyle(
          color: AppTheme.accentMustard,
          fontWeight: FontWeight.w700,
        ),
      ),
      if (creationMedia.isEmpty)
        Padding(
          padding: EdgeInsets.only(bottom: 8),
          child: Text('—', style: TextStyle(color: AppTheme.secondaryGrey)),
        )
      else
        for (final item in creationMedia) _creationMediaTile(item),
      for (final entry in sections.entries) ...[
        Text(
          entry.key,
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: FontWeight.w700,
          ),
        ),
        if (entry.value.isEmpty)
          Padding(
            padding: EdgeInsets.only(bottom: 8),
            child: Text('—', style: TextStyle(color: AppTheme.secondaryGrey)),
          )
        else
          for (final media in entry.value) _mediaTile(media),
      ],
    ]);
  }

  Widget _creationMediaTile(Map<String, dynamic> item) {
    final parsed = JobMediaDisplayItem.fromSources(media: [item]);
    final display = parsed.isEmpty ? null : parsed.first;
    final url = display?.url ?? '';
    final isImage = display?.isImage ?? false;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (url.isNotEmpty && isImage)
            InkWell(
              onTap: () => showJobMediaPreview(context, display!),
              borderRadius: BorderRadius.circular(6),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: Image.network(
                  url,
                  width: 64,
                  height: 64,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => Icon(
                    Icons.broken_image,
                    color: AppTheme.secondaryGrey,
                  ),
                ),
              ),
            )
          else
            Icon(Icons.insert_drive_file, color: AppTheme.secondaryGrey),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              display?.fileName ?? url,
              style: TextStyle(color: AppTheme.textCream, fontSize: 12),
            ),
          ),
        ],
      ),
    );
  }

  Widget _contractsTab(JobCard job) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: FirebaseFirestore.instance
          .collection('legalDocumentInstances')
          .where('projectId', isEqualTo: job.id)
          .limit(100)
          .snapshots(),
      builder: (context, snap) {
        if (snap.hasError) {
          return CrmEmptyState(
            message: 'Sözleşmeler yüklenemedi: ${snap.error}',
          );
        }
        if (!snap.hasData) {
          return Center(
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          );
        }
        final docs = snap.data!.docs;
        if (docs.isEmpty) {
          return const CrmEmptyState(
            message: 'Bu işe bağlı sözleşme/belge bulunamadı.',
            icon: Icons.description_outlined,
          );
        }
        return ListView.builder(
          padding: const EdgeInsets.all(16),
          itemCount: docs.length,
          itemBuilder: (context, i) {
            final d = docs[i].data();
            final title = d['title']?.toString() ?? 'Belge';
            final status = LegalDocumentStatus.labelTr(
              d['documentStatus']?.toString(),
            );
            final hash = d['documentHash']?.toString() ?? '';
            final short = hash.length >= 12
                ? hash.substring(0, 12).toUpperCase()
                : hash;
            return Card(
              color: AppTheme.surfaceOlive,
              margin: const EdgeInsets.only(bottom: 10),
              child: ListTile(
                title: Text(
                  title,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                subtitle: Text(
                  [status, if (short.isNotEmpty) 'Hash: $short'].join(' · '),
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                    fontSize: 12,
                  ),
                ),
                trailing: Icon(
                  Icons.visibility_outlined,
                  color: AppTheme.accentMustard,
                ),
                onTap: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => LegalInstanceDetailScreen(
                      documentInstanceId: docs[i].id,
                      data: d,
                    ),
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }

  Widget _mediaTile(JobWorkflowMediaEntry media) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (media.url.isNotEmpty && media.type.contains('image'))
            InkWell(
              onTap: () => showJobMediaPreview(
                context,
                JobMediaDisplayItem(
                  url: media.url,
                  renderType: JobMediaRenderType.image,
                  contentType: media.type,
                ),
              ),
              borderRadius: BorderRadius.circular(6),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: Image.network(
                  media.url,
                  width: 64,
                  height: 64,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => Icon(
                    Icons.broken_image,
                    color: AppTheme.secondaryGrey,
                  ),
                ),
              ),
            )
          else
            Icon(Icons.insert_drive_file, color: AppTheme.secondaryGrey),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  media.type,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 12,
                  ),
                ),
                Text(
                  'Yakalama: ${formatDateTime(media.capturedAt)} • Yükleme: ${formatDateTime(media.uploadedAt)}',
                  style: TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 10,
                  ),
                ),
                Text(
                  'Yükleyen: ${media.uploadedBy ?? "—"} • Aşama: ${media.step}',
                  style: TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 10,
                  ),
                ),
                if (media.isMockMedia)
                  const CrmStatusChip(
                    label: 'Mock medya',
                    color: Colors.orange,
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _paymentTab(
    JobCard job,
    AsyncValue<List<Map<String, dynamic>>> offersAsync,
  ) {
    return offersAsync.when(
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (_, __) =>
          const CrmEmptyState(message: 'Ödeme bilgisi yüklenemedi.'),
      data: (offers) {
        Map<String, dynamic>? accepted;
        for (final o in offers) {
          if (o['status'] == 'accepted') {
            accepted = o;
            break;
          }
        }
        accepted ??= offers.isNotEmpty ? offers.first : null;
        final snap = accepted != null
            ? OfferPricingSnapshot.fromOfferMap(accepted)
            : null;
        final mock = isTestJob(job);

        return _scroll([
          if (mock)
            const CrmStatusChip(label: 'Test Ödemesi', color: Colors.orange),
          _row('Ödeme durumu', _paymentStatusLabel(job.paymentStatus)),
          _row('Ödeme sağlayıcı', job.paymentProvider ?? '—'),
          _row('Mock ödeme', job.isMockPayment == true ? 'Evet' : 'Hayır'),
          _row('Serbest bırakma', job.paymentReleaseStatus ?? '—'),
          _row('Hakediş', payoutStatusLabel(job.payoutStatus)),
          const SizedBox(height: 12),
          if (snap == null || snap.providerAmount <= 0)
            const CrmStatusChip(
              label: 'Eksik finans verisi',
              color: Colors.orange,
            )
          else ...[
            _row('Usta tutarı (X)', formatMoneyTry(snap.providerAmount)),
            _row('Cleanza net komisyon', formatMoneyTry(snap.platformFeeNet)),
            _row('Komisyon KDV', formatMoneyTry(snap.platformFeeVat)),
            _row(
              'İyzico öncesi alt toplam',
              formatMoneyTry(snap.subtotalBeforeIyzico),
            ),
            _row('İyzico kesintisi', formatMoneyTry(snap.iyzicoFeeGross)),
            _row('Müşteri toplam', formatMoneyTry(snap.customerTotal)),
            _row('Usta hakedişi', formatMoneyTry(snap.providerPayoutAmount)),
          ],
        ]);
      },
    );
  }

  Widget _logsTab(
    JobCard job,
    AsyncValue<List<Map<String, dynamic>>> offersAsync,
    AsyncValue<List<AdminAuditLogEntry>> auditAsync,
    AsyncValue<List<Map<String, dynamic>>> taskLogsAsync,
  ) {
    if (auditAsync.isLoading || taskLogsAsync.isLoading) {
      return Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      );
    }

    final lines = <Widget>[
      _logLine('İş oluşturuldu', formatDateTime(job.createdAt)),
      _logLine('Son güncelleme', formatDateTime(job.updatedAt)),
      _logLine(
        'Durum',
        JobStatusMapper.turkishLabel(job.firestoreStatus, job: job),
      ),
    ];

    final offers = offersAsync.valueOrNull ?? [];
    for (final o in offers.take(8)) {
      lines.add(
        _logLine(
          'Teklif ${o['status']}',
          '${o['providerId']} — ${formatDateTime(_parseDate(o['createdAt']))}',
        ),
      );
    }

    for (final log in auditAsync.valueOrNull ?? const <AdminAuditLogEntry>[]) {
      lines.add(
        _logLine(
          'Admin: ${log.action}',
          '${log.actorEmail} — ${formatDateTime(log.createdAt)} — ${log.reason ?? ""}',
        ),
      );
    }

    for (final log
        in taskLogsAsync.valueOrNull ?? const <Map<String, dynamic>>[]) {
      lines.add(
        _logLine(
          log['action']?.toString() ?? 'İş akışı',
          formatDateTime(_parseDate(log['createdAt'])),
        ),
      );
    }

    if (lines.length <= 3) {
      return const CrmEmptyState(message: 'Henüz kayıt yok.');
    }

    return ListView(padding: const EdgeInsets.all(16), children: lines);
  }

  Widget _logLine(String title, String detail) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: RichText(
        text: TextSpan(
          style: TextStyle(color: AppTheme.textCream, fontSize: 12),
          children: [
            TextSpan(
              text: '$title: ',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            TextSpan(
              text: detail,
              style: TextStyle(color: AppTheme.secondaryGrey),
            ),
          ],
        ),
      ),
    );
  }

  Widget _scroll(List<Widget> children) {
    return ListView(padding: const EdgeInsets.all(16), children: children);
  }

  Widget _row(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: RichText(
        text: TextSpan(
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.9),
            fontSize: 13,
          ),
          children: [
            TextSpan(
              text: '$label: ',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            TextSpan(text: value),
          ],
        ),
      ),
    );
  }

  DateTime? _parseDate(dynamic value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    try {
      return (value as dynamic).toDate() as DateTime?;
    } catch (_) {
      return null;
    }
  }
}

String _paymentStatusLabel(PaymentStatus status) {
  return switch (status) {
    PaymentStatus.odemeAlinmadi => 'Ödeme alınmadı',
    PaymentStatus.pending => 'Ödeme bekleniyor',
    PaymentStatus.odemeAlindi => 'Ödeme alındı',
    PaymentStatus.mockPaid => 'Test ödemesi',
    PaymentStatus.isTamamlandi => 'Tamamlandı',
  };
}
