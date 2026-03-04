import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
// EKLENEN IMPORTLAR
import 'job_tracking_screen.dart';
import 'job_detail_screen.dart';
import 'pro_profile_screen.dart'; // Usta Profili Importu
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../core/theme/app_theme.dart';

class MyJobsScreen extends ConsumerStatefulWidget {
  const MyJobsScreen({super.key});

  @override
  ConsumerState<MyJobsScreen> createState() => _MyJobsScreenState();
}

class _MyJobsScreenState extends ConsumerState<MyJobsScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;

  final Color kNavyBlue = const Color(0xFF0F172A);
  final Color kSoftGrey = const Color(0xFFF8FAFC);
  final Color kGreen = const Color(0xFF10B981);
  final Color kOrange = const Color(0xFFF97316);
  static const int _listingLifetimeDays = 15;

  bool _isListingVisible(JobCard job) {
    final cutoff = DateTime.now().subtract(const Duration(days: _listingLifetimeDays));
    if (job.status != JobStatus.pending) {
      return true;
    }
    return job.createdAt.isAfter(cutoff) || job.createdAt.isAtSameMomentAs(cutoff);
  }

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        backgroundColor: colorScheme.background,
        elevation: 0,
        centerTitle: false,
        title: Text(
          "İşlerim",
          style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.bold, fontSize: 24),
        ),
        bottom: TabBar(
          controller: _tabController,
          labelColor: AppTheme.accentMustard,
          unselectedLabelColor: AppTheme.textCream.withOpacity(0.7),
          indicatorColor: AppTheme.accentMustard,
          indicatorWeight: 3,
          labelStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
          tabs: const [
            Tab(text: "Aktif"),
            Tab(text: "Bekleyen"),
            Tab(text: "Geçmiş"),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          _buildActiveJobsList(ref),
          _buildPendingPaymentJobsList(ref),
          _buildPastJobsList(ref),
        ],
      ),
    );
  }

  Widget _buildActiveJobsList(WidgetRef ref) {
    final currentUserAsync = ref.watch(currentUserModelProvider);
    final authUser = ref.watch(currentUserProvider).value;
    
    return currentUserAsync.when(
      data: (user) {
        if (user == null) {
          if (authUser != null) {
            return Center(
              child: Padding(
                padding: EdgeInsets.all(40.w),
                child: CircularProgressIndicator(color: AppTheme.textCream),
              ),
            );
          }
          return Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: Text('Giriş yapmalısınız', style: TextStyle(color: AppTheme.textCream)),
            ),
          );
        }
        
        final jobsAsync = ref.watch(customerJobsProvider(user.uid));
        
        return jobsAsync.when(
          data: (jobs) {
            // Aktif işler (pending, active, inProgress)
            final activeJobs = jobs.where((job) {
              final isActiveStatus = job.status == JobStatus.pending ||
                  job.status == JobStatus.active ||
                  job.status == JobStatus.inProgress;
              return isActiveStatus && _isListingVisible(job);
            }).toList();
            
            if (activeJobs.isEmpty) {
              return Center(
                child: Padding(
                  padding: EdgeInsets.all(40.w),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: const [
                      Icon(Icons.work_outline, size: 60, color: AppTheme.accentMustard),
                      SizedBox(height: 16),
                      Text(
                        "Aktif iş bulunmuyor",
                        style: TextStyle(color: AppTheme.textCream, fontSize: 16),
                      ),
                    ],
                  ),
                ),
              );
            }
            
            return ListView(
              padding: EdgeInsets.all(20.w),
              children: activeJobs.map((job) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: _buildJobCardFromModel(
                    context: context,
                    job: job,
                    isActive: true,
                  ),
                );
              }).toList(),
            );
          },
          loading: () => Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: CircularProgressIndicator(),
            ),
          ),
          error: (err, stack) => Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: Column(
                children: [
                  Icon(Icons.error_outline, size: 60, color: Colors.red[300]),
                  SizedBox(height: 16.h),
                  Text(
                    'İşler yüklenemedi: $err',
                    style: TextStyle(color: Colors.red[500], fontSize: 14),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          ),
        );
      },
      loading: () => Center(child: CircularProgressIndicator()),
      error: (err, stack) => Center(child: Text('Hata: $err')),
    );
  }

  Widget _buildPendingPaymentJobsList(WidgetRef ref) {
    final currentUserAsync = ref.watch(currentUserModelProvider);
    final authUser = ref.watch(currentUserProvider).value;
    
    return currentUserAsync.when(
      data: (user) {
        if (user == null) {
          if (authUser != null) {
            return Center(
              child: Padding(
                padding: EdgeInsets.all(40.w),
                child: CircularProgressIndicator(color: AppTheme.textCream),
              ),
            );
          }
          return Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: Text('Giriş yapmalısınız', style: TextStyle(color: AppTheme.textCream)),
            ),
          );
        }
        
        final jobsAsync = ref.watch(customerJobsProvider(user.uid));
        
        return jobsAsync.when(
          data: (jobs) {
            // Ödeme bekleyen işler (Active ve PaymentStatus.odemeAlinmadi)
            // Ya da PaymentStage == cleanzaEscrow ve paymentStatus == odemeAlinmadi
            final pendingPaymentJobs = jobs.where((job) => 
               // Provider atanmış ama ödeme yapılmamış
               job.providerId != null && 
               job.status == JobStatus.active &&
               job.paymentStatus == PaymentStatus.odemeAlinmadi
            ).toList();
            
            if (pendingPaymentJobs.isEmpty) {
              return Center(
                child: Padding(
                  padding: EdgeInsets.all(40.w),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.payment, size: 60, color: AppTheme.accentMustard.withOpacity(0.5)),
                      SizedBox(height: 16.h),
                      Text(
                        "Ödeme bekleyen iş bulunmuyor",
                        style: TextStyle(color: AppTheme.textCream, fontSize: 16),
                      ),
                      SizedBox(height: 8.h),
                      Text(
                        "Tamamlanan işlerin ödemeleri burada listelenir.",
                        style: TextStyle(color: AppTheme.textCream.withOpacity(0.6), fontSize: 13),
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                ),
              );
            }
            
            return ListView(
              padding: EdgeInsets.all(20.w),
              children: pendingPaymentJobs.map((job) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: _buildJobCardFromModel(
                    context: context,
                    job: job,
                    isActive: true,
                  ),
                );
              }).toList(),
            );
          },
          loading: () => Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: CircularProgressIndicator(),
            ),
          ),
          error: (err, stack) => Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: Column(
                children: [
                  Icon(Icons.error_outline, size: 60, color: Colors.red[300]),
                  SizedBox(height: 16.h),
                  Text(
                    'İşler yüklenemedi: $err',
                    style: TextStyle(color: Colors.red[500], fontSize: 14),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          ),
        );
      },
      loading: () => Center(child: CircularProgressIndicator()),
      error: (err, stack) => Center(child: Text('Hata: $err')),
    );
  }

  Widget _buildPastJobsList(WidgetRef ref) {
    final currentUserAsync = ref.watch(currentUserModelProvider);
    final authUser = ref.watch(currentUserProvider).value;
    
    return currentUserAsync.when(
      data: (user) {
        if (user == null) {
          if (authUser != null) {
            return Center(
              child: Padding(
                padding: EdgeInsets.all(40.w),
                child: CircularProgressIndicator(color: AppTheme.textCream),
              ),
            );
          }
          return Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: Text('Giriş yapmalısınız', style: TextStyle(color: AppTheme.textCream)),
            ),
          );
        }
        
        final jobsAsync = ref.watch(customerJobsProvider(user.uid));
        
        return jobsAsync.when(
          data: (jobs) {
            // Geçmiş işler (completed, cancelled)
            final pastJobs = jobs.where((job) => 
              job.status == JobStatus.completed ||
              job.status == JobStatus.cancelled
            ).toList();
            
            if (pastJobs.isEmpty) {
              return Center(
                child: Padding(
                  padding: EdgeInsets.all(40.w),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.history, size: 60, color: AppTheme.accentMustard),
                      SizedBox(height: 16.h),
                      Text(
                        "Geçmiş iş bulunmuyor",
                        style: TextStyle(color: Colors.grey[500], fontSize: 16),
                      ),
                    ],
                  ),
                ),
              );
            }
            
            return ListView(
              padding: EdgeInsets.all(20.w),
              children: pastJobs.map((job) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: _buildJobCardFromModel(
                    context: context,
                    job: job,
                    isActive: false,
                  ),
                );
              }).toList(),
            );
          },
          loading: () => Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: CircularProgressIndicator(),
            ),
          ),
          error: (err, stack) => Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: Column(
                children: [
                  Icon(Icons.error_outline, size: 60, color: Colors.red[300]),
                  SizedBox(height: 16.h),
                  Text(
                    'İşler yüklenemedi: $err',
                    style: TextStyle(color: Colors.red[500], fontSize: 14),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          ),
        );
      },
      loading: () => Center(child: CircularProgressIndicator()),
      error: (err, stack) => Center(child: Text('Hata: $err')),
    );
  }
  
  // JobCard modelinden kart oluştur
  Widget _buildJobCardFromModel({
    required BuildContext context,
    required JobCard job,
    required bool isActive,
  }) {
    // Durum bilgisi
    String statusText;
    Color statusColor;
    
    switch (job.status) {
      case JobStatus.pending:
        statusText = "Teklif Bekleniyor";
        statusColor = AppTheme.accentMustard;
        break;
      case JobStatus.active:
        statusText = "Devam Ediyor";
        statusColor = AppTheme.accentMustard;
        break;
      case JobStatus.inProgress:
        statusText = "İş Yapılıyor";
        statusColor = AppTheme.accentMustard;
        break;
      case JobStatus.completed:
        statusText = "Tamamlandı";
        statusColor = Colors.green.shade500;
        break;
      case JobStatus.cancelled:
        statusText = "İptal Edildi";
        statusColor = Colors.red;
        break;
    }
    
    // Provider bilgisi (eğer varsa)
    final providerName = job.providerId != null ? "Usta Atandı" : "Atanıyor...";
    
    // Tarih formatı
    final dateFormat = DateFormat('dd MMMM yyyy, HH:mm', 'tr_TR');
    final dateText = isActive 
        ? dateFormat.format(job.scheduledDate ?? job.createdAt)
        : job.completedDate != null
            ? dateFormat.format(job.completedDate!)
            : dateFormat.format(job.createdAt);
    
    final canTrack = job.paymentStatus == PaymentStatus.odemeAlindi &&
        (job.status == JobStatus.active || job.status == JobStatus.inProgress);

    return _buildJobCard(
      context: context,
      serviceName: job.title,
      date: dateText,
      status: statusText,
      statusColor: statusColor,
      ustaName: providerName,
      price: job.budgetText,
      isActive: isActive,
      canTrack: canTrack,
      jobId: job.id,
      providerId: job.providerId,
      paymentStage: job.paymentStage,
      isProject: job.isProject,
      requiredCrew: job.requiredCrew,
    );
  }

  Widget _buildJobCard({
    required BuildContext context,
    required String serviceName,
    required String date,
    required String status,
    required Color statusColor,
    required String ustaName,
    required String price,
    required bool isActive,
    required bool canTrack,
    String? jobId,
    String? providerId,
    PaymentStage? paymentStage,
    bool isProject = false,
    int? requiredCrew,
  }) {
    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.08),
            blurRadius: 12,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        children: [
          // Üst Kısım: İkon, Hizmet Adı, Tarih ve Fiyat
          Row(
            children: [
              Container(
                height: 50,
                width: 50,
                decoration: BoxDecoration(
                  color: AppTheme.surfaceOlive,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.handyman_rounded, color: AppTheme.accentMustard),
              ),
              SizedBox(width: 16.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      serviceName,
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AppTheme.textCream),
                    ),
                    SizedBox(height: 4.h),
                    Text(date, style: TextStyle(color: AppTheme.textCream.withOpacity(0.7), fontSize: 12)),
                  ],
                ),
              ),
              Text(
                price,
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AppTheme.accentMustard),
              ),
            ],
          ),
          
          Padding(
            padding: EdgeInsets.symmetric(vertical: 12),
            child: Divider(color: AppTheme.secondaryGrey),
          ),

          // Orta Kısım: Usta Profili Linki ve Durum
          InkWell(
            onTap: () {
               // GÜNCELLEME: Usta Profil Sayfasına Yönlendirme
               // Eğer usta atanmadıysa gitmemeli
               if(providerId != null && ustaName != "Atanıyor..." && ustaName != "Henüz Atanmadı") {
                 Navigator.push(
                   context,
                   MaterialPageRoute(
                    builder: (context) => ProProfileScreen(providerId: providerId),
                   ),
                 );
               }
            },
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Row(
                    children: [
                      CircleAvatar(
                        radius: 12,
                        backgroundColor: AppTheme.surfaceOlive,
                        child: const Icon(Icons.person, size: 16, color: AppTheme.textCream),
                      ),
                      SizedBox(width: 8.w),
                      Flexible(
                        child: Text(
                          ustaName,
                          style: TextStyle(color: AppTheme.textCream.withOpacity(0.9), fontSize: 13, fontWeight: FontWeight.w600),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      // Usta adı tıklanabilir olduğunu belli etmek için küçük bir ikon ekleyebiliriz (Opsiyonel)
                      if(ustaName != "Atanıyor...") 
                        Icon(Icons.chevron_right, size: 16, color: AppTheme.textCream.withOpacity(0.6))
                    ],
                  ),
                ),
                Container(
                  padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: statusColor.withOpacity(0.1),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    status,
                    style: TextStyle(color: statusColor, fontSize: 12, fontWeight: FontWeight.bold),
                  ),
                ),
                if (isProject) ...[
                  SizedBox(width: 6.w),
                  Container(
                    padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppTheme.accentMustard.withOpacity(0.15),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: AppTheme.accentMustard.withOpacity(0.6)),
                    ),
                    child: Text(
                      requiredCrew != null ? "Proje / ${requiredCrew}+" : "Proje",
                      style: TextStyle(color: AppTheme.accentMustard, fontSize: 11, fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
                if (paymentStage != null) ...[
                  SizedBox(width: 8.w),
                  _buildPaymentStageChip(paymentStage),
                ],
              ],
            ),
          ),

          // Alt Kısım: Butonlar (Sadece aktif işlerde)
          if (isActive) ...[
            SizedBox(height: 16.h),
            Row(
              children: [
                    // DETAYLAR BUTONU
                Expanded(
                  child: OutlinedButton(
                    onPressed: () {
                      if (jobId != null) {
                        Navigator.push(
                          context,
                          MaterialPageRoute(builder: (context) => JobDetailScreen(jobId: jobId)),
                        );
                      }
                    },
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.accentMustard,
                      side: BorderSide(color: AppTheme.accentMustard.withOpacity(0.7)),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      backgroundColor: AppTheme.surfaceOlive,
                    ),
                    child: const Text("Detaylar"),
                  ),
                ),
                SizedBox(width: 12.w),
                
                // TAKİP ET BUTONU
                Expanded(
                  child: ElevatedButton(
                    onPressed: () {
                      if (canTrack && jobId != null) {
                        Navigator.push(
                          context,
                          MaterialPageRoute(builder: (context) => JobTrackingScreen(jobId: jobId)),
                        );
                      } else {
                         ScaffoldMessenger.of(context).showSnackBar(
                           const SnackBar(content: Text("Takip için ödeme alınmış aktif iş gerekir.")),
                         );
                      }
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                      elevation: 0,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                    child: const Text("Takip Et"),
                  ),
                ),
              ],
            ),
            if (paymentStage == PaymentStage.releaseable && jobId != null) ...[
              SizedBox(height: 12.h),
              Row(
                children: [
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: () async {
                        try {
                          await ref.read(firestoreServiceProvider).releasePayment(jobId);
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text("Ödeme ustaya aktarıldı.")),
                            );
                          }
                        } catch (e) {
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(content: Text("Ödeme serbest bırakılamadı: $e")),
                            );
                          }
                        }
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.green.shade600,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        padding: EdgeInsets.symmetric(vertical: 12),
                      ),
                      icon: const Icon(Icons.check_circle_outline),
                      label: const Text("Ödemeyi Onayla"),
                    ),
                  ),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () async {
                        try {
                          await ref.read(firestoreServiceProvider).openDispute(jobId);
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text("İtiraz açıldı, keşif yönlendirilecek.")),
                            );
                          }
                        } catch (e) {
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(content: Text("İtiraz açılamadı: $e")),
                            );
                          }
                        }
                      },
                      style: OutlinedButton.styleFrom(
                        side: BorderSide(color: Colors.red.shade300),
                        foregroundColor: Colors.red.shade300,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        padding: EdgeInsets.symmetric(vertical: 12),
                      ),
                      icon: const Icon(Icons.report_problem_outlined),
                      label: const Text("Sorun var / İtiraz"),
                    ),
                  ),
                ],
              ),
            ],
          ]
        ],
      ),
    );
  }

  Widget _buildPaymentStageChip(PaymentStage stage) {
    Color bg;
    String text;
    switch (stage) {
      case PaymentStage.cleanzaEscrow:
        bg = AppTheme.secondaryGrey;
        text = "Ödeme kasada";
        break;
      case PaymentStage.inProgress:
        bg = AppTheme.accentMustard;
        text = "İş sürüyor";
        break;
      case PaymentStage.releaseable:
        bg = Colors.green.shade400;
        text = "Onay bekliyor";
        break;
      case PaymentStage.released:
        bg = Colors.green.shade700;
        text = "Aktarıldı";
        break;
      case PaymentStage.dispute:
        bg = Colors.red.shade300;
        text = "İtiraz";
        break;
    }

    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg.withOpacity(0.16),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        text,
        style: TextStyle(color: bg.withOpacity(0.9), fontSize: 11, fontWeight: FontWeight.w600),
      ),
    );
  }
}