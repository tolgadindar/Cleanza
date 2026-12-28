import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../screens/customer/customer_support_request_screen.dart';

class CustomerAppointmentCard extends StatelessWidget {
  const CustomerAppointmentCard({super.key, required this.appointment});

  final Map<String, dynamic> appointment;

  @override
  Widget build(BuildContext context) {
    final assigned = appointment['providerAssigned'] == true;
    final status =
        appointment['providerStatusLabel']?.toString() ??
        'Atama süreci devam ediyor';
    final canReschedule = appointment['canReschedule'] == true;
    final arrivalStart = appointment['arrivalWindowStart'];
    final arrivalEnd = appointment['arrivalWindowEnd'];
    final date = appointment['appointmentDate'];

    final badges = List<String>.from(
      appointment['trustBadges'] as List? ?? const [],
    );

    return Card(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Randevu',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              _formatDate(date),
              style: TextStyle(color: AppTheme.textCream, fontSize: 16),
            ),
            if (arrivalStart != null && arrivalEnd != null)
              Text(
                'Tahmini varış: ${_formatDate(arrivalStart)} - ${_formatDate(arrivalEnd)}',
                style: TextStyle(
                  color: AppTheme.secondaryGrey,
                  fontSize: 12,
                ),
              ),
            const SizedBox(height: 8),
            Text(
              assigned ? status : 'Usta atanıyor',
              style: TextStyle(color: AppTheme.textCream),
            ),
            if (badges.isNotEmpty) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: badges
                    .map(
                      (badge) => Chip(
                        label: Text(
                          badge,
                          style: const TextStyle(fontSize: 11),
                        ),
                        visualDensity: VisualDensity.compact,
                      ),
                    )
                    .toList(),
              ),
            ],
            if (canReschedule) ...[
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => CustomerSupportRequestScreen(
                      relatedJobId: appointment['jobId']?.toString(),
                      initialCategory: 'job_request',
                      initialSubject: 'Randevu değişikliği',
                    ),
                  ),
                ),
                child: const Text('Yeniden planla'),
              ),
            ],
          ],
        ),
      ),
    );
  }

  String _formatDate(dynamic value) {
    if (value == null) return 'Tarih belirlenecek';
    final text = value.toString();
    if (text.length >= 16) return text.substring(0, 16).replaceAll('T', ' ');
    return text;
  }
}
