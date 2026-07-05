import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import 'chat_detail_screen.dart';
import '../core/jobs/job_display_formatter.dart';
import '../core/theme/app_theme.dart';

class ProviderOffersScreen extends ConsumerWidget {
  const ProviderOffersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          title: const Text("Tekliflerim", style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold)),
          backgroundColor: AppTheme.backgroundOlive,
          elevation: 0,
          centerTitle: false,
          automaticallyImplyLeading: false,
        ),
        body: Center(
          child: Text('Giriş yapmalısınız', style: TextStyle(color: AppTheme.textCream)),
        ),
      );
    }

    final offersAsync = ref.watch(providerOffersProvider(currentUser.uid));

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text("Tekliflerim", style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold)),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        centerTitle: false,
        automaticallyImplyLeading: false,
      ),
      body: offersAsync.when(
        data: (offers) {
          if (offers.isEmpty) {
            return Center(
              child: Padding(
                padding: EdgeInsets.all(40.w),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(Icons.inbox_outlined, size: 60, color: AppTheme.textCream),
                    SizedBox(height: 16),
                    Text(
                      "Henüz teklif bulunmuyor",
                      style: TextStyle(color: AppTheme.textCream, fontSize: 16),
                    ),
                    SizedBox(height: 8),
                    Text(
                      "Teklifleriniz burada görünecek",
                      style: TextStyle(color: AppTheme.textCream, fontSize: 12),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
            );
          }

          return Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [AppTheme.primaryOlive, AppTheme.backgroundOlive],
              ),
            ),
            child: ListView.builder(
              padding: EdgeInsets.all(16.w),
              itemCount: offers.length,
              itemBuilder: (context, index) {
                final offer = offers[index];
                final jobId = offer['jobId'] as String?;
                if (jobId == null || jobId.isEmpty) {
                  return const SizedBox.shrink();
                }
                
                final status = offer['status'] as String? ?? 'pending';
                final price = offer['price'] as num? ?? 0.0;
                final note = offer['note'] as String?;
                final createdAt = offer['createdAt'] as Timestamp?;
                
                // İş bilgilerini çek
                final jobAsync = ref.watch(jobByIdProvider(jobId));
                
                return jobAsync.when(
                  data: (job) {
                    if (job == null) {
                      return const SizedBox.shrink();
                    }
                    
                    // Müşteri bilgilerini çek
                    final customerAsync = ref.watch(userByIdProvider(job.customerId));
                    
                    return customerAsync.when(
                      data: (customer) => _buildExpandableOfferCard(
                        context,
                        ref,
                        offer,
                        job,
                        customer,
                        status,
                        price,
                        note,
                        createdAt,
                        providerUid: currentUser.uid,
                      ),
                      loading: () => const ListTile(
                        leading: CircularProgressIndicator(color: AppTheme.textCream),
                        title: Text('Yükleniyor...', style: TextStyle(color: AppTheme.textCream)),
                      ),
                      error: (_, __) => const ListTile(
                        leading: Icon(Icons.error, color: AppTheme.accentMustard),
                        title: Text('Müşteri bilgisi alınamadı', style: TextStyle(color: AppTheme.textCream)),
                      ),
                    );
                  },
                  loading: () => const ListTile(
                    leading: CircularProgressIndicator(color: AppTheme.textCream),
                    title: Text('İş bilgisi yükleniyor...', style: TextStyle(color: AppTheme.textCream)),
                  ),
                  error: (_, __) => const ListTile(
                    leading: Icon(Icons.error, color: AppTheme.accentMustard),
                    title: Text('İş bilgisi alınamadı', style: TextStyle(color: AppTheme.textCream)),
                  ),
                );
              },
            ),
          );
        },
        loading: () => Center(child: CircularProgressIndicator(color: AppTheme.textCream)),
        error: (err, stack) => Center(
          child: Text('Teklifler yüklenemedi: $err', style: const TextStyle(color: AppTheme.textCream)),
        ),
      ),
    );
  }

  Widget _buildExpandableOfferCard(
    BuildContext context,
    WidgetRef ref,
    Map<String, dynamic> offer,
    JobCard job,
    UserModel? customer,
    String status,
    num price,
    String? note,
    Timestamp? createdAt, {
    required String providerUid,
  }) {
    Color statusColor;
    IconData statusIcon;
    String statusText;

    switch (status) {
      case "accepted":
        statusColor = Colors.green;
        statusIcon = Icons.check_circle;
        statusText = "Onaylandı";
        break;
      case "rejected":
        statusColor = Colors.red;
        statusIcon = Icons.cancel;
        statusText = "Reddedildi";
        break;
      case "cancelled":
        statusColor = Colors.grey;
        statusIcon = Icons.remove_circle;
        statusText = "İptal Edildi";
        break;
      case "completed":
        statusColor = Colors.blue;
        statusIcon = Icons.task_alt;
        statusText = "Tamamlandı";
        break;
      default: // pending
        statusColor = Colors.orange;
        statusIcon = Icons.access_time_filled;
        statusText = "Bekliyor";
    }

    String dateText = '';
    if (createdAt != null) {
      final date = createdAt.toDate();
      dateText = '${date.day}/${date.month}/${date.year}';
    }

    return Card(
      elevation: 0,
      color: AppTheme.surfaceOlive,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.35)),
      ),
      child: ExpansionTile(
        tilePadding: EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        shape: const Border(),
        leading: Container(
          padding: EdgeInsets.all(10.w),
          decoration: BoxDecoration(
            color: AppTheme.accentMustard.withOpacity(0.2),
            shape: BoxShape.circle,
          ),
          child: const Icon(Icons.description, color: AppTheme.textCream),
        ),
        title: Text(
          job.title,
          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AppTheme.textCream),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(height: 4.h),
            Text(
              "Teklif: ₺${price.toStringAsFixed(2)}",
              style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w600),
            ),
            SizedBox(height: 4.h),
            Row(
              children: [
                Icon(statusIcon, size: 12, color: statusColor),
                SizedBox(width: 4.w),
                Text(
                  statusText,
                  style: TextStyle(
                    color: statusColor,
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                SizedBox(width: 8.w),
                Text(
                  "• $dateText",
                  style: const TextStyle(color: AppTheme.textCream, fontSize: 12),
                ),
              ],
            ),
          ],
        ),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
            child: Container(
              width: double.infinity,
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildDetailRow(
                    Icons.person,
                    "Müşteri",
                    customer?.abbreviatedPublicName ?? job.customerPublicName ?? job.customerName ?? 'Bilinmiyor',
                  ),
                  SizedBox(height: 8.h),
                  _buildDetailRow(
                    Icons.location_on,
                    "Konum",
                    JobDisplayFormatter.formatLocationSummary(job, viewerUid: providerUid),
                  ),
                  SizedBox(height: 8.h),
                  Divider(color: AppTheme.secondaryGrey.withOpacity(0.4)),
                  SizedBox(height: 8.h),
                  const Text("İş Açıklaması:", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: AppTheme.textCream)),
                  SizedBox(height: 4.h),
                  Text(
                    job.description,
                    style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
                  ),
                  if (note != null && note.isNotEmpty) ...[
                    SizedBox(height: 8.h),
                    Divider(color: AppTheme.secondaryGrey.withOpacity(0.4)),
                    SizedBox(height: 8.h),
                    const Text("Teklif Notu:", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: AppTheme.textCream)),
                    SizedBox(height: 4.h),
                    Text(
                      note,
                      style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
                    ),
                  ],
                  if (status == "accepted") ...[
                    SizedBox(height: 16.h),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: () {
                          if (customer != null) {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (context) => ChatDetailScreen(
                                  receiverId: customer.uid,
                                  receiverName: customer.abbreviatedPublicName,
                                  jobId: job.id,
                                ),
                              ),
                            );
                          }
                        },
                        icon: const Icon(Icons.chat_bubble_outline, size: 18),
                        label: const Text("Müşteriyle İletişime Geç"),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.accentMustard,
                          foregroundColor: AppTheme.textCream,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDetailRow(IconData icon, String label, String value) {
    return Row(
      children: [
        Icon(icon, size: 16, color: AppTheme.accentMustard),
        SizedBox(width: 8.w),
        Text("$label: ", style: const TextStyle(color: AppTheme.textCream, fontSize: 13)),
        Expanded(
          child: Text(
            value,
            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: AppTheme.textCream),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    );
  }
}