import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../models/job_card.dart';
import '../../models/job_workflow.dart';
import '../marketplace/job_status_mapper.dart';

class CrmTimelineEvent {
  const CrmTimelineEvent({
    required this.title,
    this.timestamp,
    this.actor,
    this.note,
    this.icon = Icons.circle,
    this.color = Colors.grey,
  });

  final String title;
  final DateTime? timestamp;
  final String? actor;
  final String? note;
  final IconData icon;
  final Color color;
}

List<CrmTimelineEvent> buildJobTimeline({
  required JobCard job,
  List<Map<String, dynamic>> offers = const [],
}) {
  final events = <CrmTimelineEvent>[];
  final wf = job.workflow ?? const JobWorkflowState();
  final status = JobStatusMapper.normalize(job.firestoreStatus);

  void add(
    String title, {
    DateTime? time,
    String? actor,
    String? note,
    IconData icon = Icons.check_circle_outline,
    Color color = Colors.green,
  }) {
    events.add(
      CrmTimelineEvent(
        title: title,
        timestamp: time,
        actor: actor,
        note: note,
        icon: icon,
        color: color,
      ),
    );
  }

  add('İş açıldı', time: job.createdAt, icon: Icons.add_circle_outline);

  final offerTimes = offers
      .map((o) => _parseDate(o['createdAt']))
      .whereType<DateTime>()
      .toList()
    ..sort();
  if (offerTimes.isNotEmpty) {
    add('Teklif geldi', time: offerTimes.first, icon: Icons.local_offer_outlined);
  }

  if (JobStatusMapper.isAcceptedOrLater(job.firestoreStatus, job: job)) {
    add('Teklif kabul edildi', time: job.updatedAt, icon: Icons.thumb_up_outlined);
  }

  if (status == JobStatusValue.paymentPending ||
      job.paymentStatus == PaymentStatus.pending) {
    add(
      'Ödeme bekleniyor',
      time: job.lastStatusAt,
      icon: Icons.payments_outlined,
      color: Colors.orange,
    );
  }

  if (job.paymentStatus == PaymentStatus.odemeAlindi ||
      job.paymentStatus == PaymentStatus.mockPaid) {
    add(
      'Ödeme alındı',
      time: job.mockPaymentConfirmedAt ?? job.lastStatusAt,
      icon: Icons.paid_outlined,
      color: Colors.green,
    );
  }

  if (wf.beforeMedia.isNotEmpty || wf.beforeMediaCompleted) {
    add(
      'Önce medya',
      time: wf.beforeMediaCompletedAt,
      icon: Icons.photo_camera_outlined,
    );
  }

  if (status == JobStatusValue.providerOnTheWay) {
    add('Usta yola çıktı', time: job.lastStatusAt, icon: Icons.directions_car_outlined);
  }

  if (status == JobStatusValue.workStarted) {
    add('İş başladı', time: job.lastStatusAt, icon: Icons.handyman_outlined);
  }

  if (wf.afterMedia.isNotEmpty || wf.afterMediaCompleted) {
    add(
      'Sonra medya',
      time: wf.afterMediaCompletedAt,
      icon: Icons.photo_library_outlined,
    );
  }

  if (wf.otpPendingAt != null || status == JobStatusValue.otpPending) {
    add(
      'OTP bekleniyor',
      time: wf.otpPendingAt ?? job.lastStatusAt,
      icon: Icons.pin_outlined,
      color: Colors.orange,
    );
  }

  if (wf.otpConfirmed || wf.customerOtpConfirmedAt != null) {
    add(
      'OTP onaylandı',
      time: wf.customerOtpConfirmedAt,
      icon: Icons.verified_outlined,
      color: Colors.green,
    );
  }

  if (status == JobStatusValue.completed) {
    add(
      'İş tamamlandı',
      time: wf.completedAt ?? job.updatedAt,
      icon: Icons.task_alt,
      color: Colors.green,
    );
  }

  if (status == JobStatusValue.cancelled) {
    add(
      'İş iptal edildi',
      time: job.updatedAt,
      icon: Icons.cancel_outlined,
      color: Colors.red,
    );
  }

  if (status == JobStatusValue.disputed) {
    add(
      'Sorunlu / itirazlı',
      time: job.updatedAt,
      icon: Icons.report_problem_outlined,
      color: Colors.red,
    );
  }

  events.sort((a, b) {
    final at = a.timestamp ?? DateTime.fromMillisecondsSinceEpoch(0);
    final bt = b.timestamp ?? DateTime.fromMillisecondsSinceEpoch(0);
    return at.compareTo(bt);
  });

  return events;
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

String jobSourceLabel(JobCard job) {
  if (job.createdByAdminId != null && job.createdByAdminId!.isNotEmpty) {
    return 'Admin';
  }
  return 'Müşteri';
}

String payoutStatusLabel(String? status) => switch (status) {
      'payout_pending' => 'Hakediş bekliyor',
      'payout_ready' => 'Hakediş hazır',
      'payout_paid' => 'Hakediş ödendi',
      'payout_blocked' => 'Hakediş bloke',
      'mock_completed' => 'Test tamamlandı',
      _ => status ?? '—',
    };

class CrmCsvExport {
  CrmCsvExport._();

  static String escape(String? value) {
    final v = value ?? '';
    if (v.contains(',') || v.contains('"') || v.contains('\n')) {
      return '"${v.replaceAll('"', '""')}"';
    }
    return v;
  }

  static String buildCompletedJobsCsv(List<Map<String, String>> rows) {
    const headers = [
      'Tamamlanma',
      'İş ID',
      'Müşteri',
      'Usta',
      'Kategori',
      'İl',
      'İlçe',
      'Usta Tutarı',
      'Müşteri Toplam',
      'Cleanza Net Komisyon',
      'Komisyon KDV',
      'İyzico Kesintisi',
      'Usta Hakedişi',
      'Ödeme Durumu',
      'Hakediş Durumu',
      'Test Verisi',
    ];
    final buffer = StringBuffer();
    buffer.writeln(headers.map(escape).join(','));
    for (final row in rows) {
      buffer.writeln(headers.map((h) => escape(row[h])).join(','));
    }
    return buffer.toString();
  }

  static Future<void> copyToClipboard(String csv, {String? label}) async {
    await Clipboard.setData(ClipboardData(text: csv));
  }
}
