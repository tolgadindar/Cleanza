import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:intl/intl.dart';
import '../utils/feedback_utils.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../core/auth/dashboard_access.dart';
import '../core/pricing/provider_settlement_schedule.dart';
import '../core/theme/app_theme.dart';
import '../services/provider_finance_service.dart';

class ProviderEarningsScreen extends ConsumerStatefulWidget {
  const ProviderEarningsScreen({super.key});

  @override
  ConsumerState<ProviderEarningsScreen> createState() =>
      _ProviderEarningsScreenState();
}

class _ProviderEarningsScreenState
    extends ConsumerState<ProviderEarningsScreen> {
  late final Future<List<ProviderExpenseVoucher>> _vouchersFuture =
      ProviderFinanceService().listMyVouchers();

  @override
  Widget build(BuildContext context) {
    return ProviderDashboardGate(child: _buildEarningsContent(context));
  }

  Widget _buildEarningsContent(BuildContext context) {
    final access = ref.watch(providerDashboardAccessProvider);
    if (!access.canRunQueries) {
      return const SizedBox.shrink();
    }

    final currentUser = FirebaseAuth.instance.currentUser;
    final userAsync = ref.watch(currentUserModelProvider);

    if (currentUser == null) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(
          title: const Text(
            "Kazanç & Bakiye",
            style: TextStyle(color: AppTheme.textCream),
          ),
          backgroundColor: AppTheme.backgroundOlive,
        ),
        body: Center(
          child: Text(
            "Giriş yapmalısınız",
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      );
    }

    final balanceAsync = ref.watch(
      providerWithdrawableBalanceProvider(currentUser.uid),
    );
    final lifetimeEarningsAsync = ref.watch(
      providerLifetimeEarningsProvider(currentUser.uid),
    );
    final completedJobsAsync = ref.watch(
      providerCompletedJobsCountProvider(currentUser.uid),
    );
    final withdrawalsAsync = ref.watch(
      providerWithdrawalRequestsProvider(currentUser.uid),
    );
    final releasedJobsAsync = ref.watch(
      providerReleasedJobsProvider(currentUser.uid),
    );

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text(
          "Kazanç & Bakiye",
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.bold,
          ),
        ),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        centerTitle: false,
        automaticallyImplyLeading: false,
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(20.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 1. KAZANÇ KARTI
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(24.w),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [AppTheme.primaryOlive, AppTheme.surfaceOlive],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.25),
                    blurRadius: 15,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              child: Column(
                children: [
                  const Text(
                    "Toplam Çekilebilir Bakiye",
                    style: TextStyle(color: AppTheme.textCream, fontSize: 14),
                  ),
                  SizedBox(height: 8.h),
                  balanceAsync.when(
                    data: (balance) => Text(
                      "₺${balance.toStringAsFixed(2)}",
                      style: const TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 36,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    loading: () => const Text(
                      "...",
                      style: TextStyle(color: AppTheme.textCream, fontSize: 36),
                    ),
                    error: (_, __) => const Text(
                      "₺0,00",
                      style: TextStyle(color: AppTheme.textCream, fontSize: 36),
                    ),
                  ),
                  SizedBox(height: 4.h),
                  completedJobsAsync.when(
                    data: (count) => Text(
                      count > 0
                          ? "$count tamamlanmış iş"
                          : "Henüz tamamlanmış iş yok",
                      style: const TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 12,
                      ),
                    ),
                    loading: () => const Text(
                      "Yükleniyor...",
                      style: TextStyle(color: AppTheme.textCream, fontSize: 12),
                    ),
                    error: (_, __) => const Text(
                      "",
                      style: TextStyle(color: AppTheme.textCream, fontSize: 12),
                    ),
                  ),
                  SizedBox(height: 16.h),
                  Container(
                    width: double.infinity,
                    padding: EdgeInsets.symmetric(
                      horizontal: 16.w,
                      vertical: 10.h,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          "Cleanza'da toplam kazancınız",
                          style: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.85),
                            fontSize: 12,
                          ),
                        ),
                        lifetimeEarningsAsync.when(
                          data: (total) => Text(
                            "₺${total.toStringAsFixed(2)}",
                            style: const TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 14,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          loading: () => const Text(
                            "...",
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 14,
                            ),
                          ),
                          error: (_, __) => const Text(
                            "₺0,00",
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 14,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  SizedBox(height: 24.h),
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: () {
                            final user = userAsync.value;
                            if (user == null) {
                              showThemedSnackBar(
                                context,
                                "Giriş yapmalısınız",
                                type: FeedbackType.error,
                              );
                              return;
                            }

                            // Bakiye ve iş kontrolü
                            final balance = balanceAsync.value ?? 0;
                            final completedJobs = completedJobsAsync.value ?? 0;

                            if (completedJobs == 0) {
                              showThemedSnackBar(
                                context,
                                "Para çekmek için önce en az 1 iş tamamlamalısınız",
                                type: FeedbackType.warning,
                              );
                              return;
                            }

                            if (balance <= 0) {
                              showThemedSnackBar(
                                context,
                                "Çekilebilir bakiyeniz bulunmuyor",
                                type: FeedbackType.warning,
                              );
                              return;
                            }

                            // Çekim sayfasını aç
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) =>
                                    WithdrawalRequestScreen(maxAmount: balance),
                              ),
                            );
                          },
                          icon: const Icon(Icons.download, size: 18),
                          label: const Text("Para Çek"),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.accentMustard,
                            foregroundColor: AppTheme.textCream,
                            padding: EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            SizedBox(height: 30.h),

            // 1.5 ÖDEMELERİNİZ (iş bazlı hakediş kartları)
            const Text(
              "Ödemeleriniz",
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              "Ödemeniz onaylandıktan sonra iyzico güvenli ödeme sistemi kuralları gereği 14 gün bloke süresinin ardından, süre bitimini takip eden ilk Çarşamba günü hesabınıza aktarılır.",
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
                fontSize: 12,
                height: 1.4,
              ),
            ),
            SizedBox(height: 16.h),
            releasedJobsAsync.when(
              data: (jobs) {
                if (jobs.isEmpty) {
                  return Padding(
                    padding: EdgeInsets.symmetric(vertical: 12.h),
                    child: Text(
                      "Henüz ödemesi onaylanmış iş yok",
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                        fontSize: 13,
                      ),
                    ),
                  );
                }
                return ListView.separated(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: jobs.length,
                  separatorBuilder: (_, __) => SizedBox(height: 12.h),
                  itemBuilder: (context, index) =>
                      _buildJobPaymentCard(jobs[index]),
                );
              },
              loading: () => Center(
                child: CircularProgressIndicator(color: AppTheme.textCream),
              ),
              error: (err, _) => Text(
                "Hata: $err",
                style: const TextStyle(color: AppTheme.textCream),
              ),
            ),

            SizedBox(height: 30.h),

            // 1.7 FATURALARIM (muhasebe tarafından düzenlenen gider pusulaları)
            const Text(
              "Faturalarım",
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              "Muhasebe tarafından adınıza düzenlenen gider pusulaları burada listelenir.",
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
                fontSize: 12,
                height: 1.4,
              ),
            ),
            SizedBox(height: 16.h),
            FutureBuilder<List<ProviderExpenseVoucher>>(
              future: _vouchersFuture,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return Center(
                    child: CircularProgressIndicator(
                      color: AppTheme.textCream,
                    ),
                  );
                }
                if (snapshot.hasError) {
                  return Text(
                    "Faturalar yüklenemedi",
                    style: const TextStyle(color: AppTheme.textCream),
                  );
                }
                final vouchers = snapshot.data ?? const [];
                if (vouchers.isEmpty) {
                  return Padding(
                    padding: EdgeInsets.symmetric(vertical: 12.h),
                    child: Text(
                      "Henüz düzenlenmiş faturanız yok",
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                        fontSize: 13,
                      ),
                    ),
                  );
                }
                return ListView.separated(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: vouchers.length,
                  separatorBuilder: (_, __) => SizedBox(height: 12.h),
                  itemBuilder: (context, index) =>
                      _buildVoucherCard(vouchers[index]),
                );
              },
            ),

            SizedBox(height: 30.h),

            // 2. ÇEKİM TALEPLERİ BAŞLIĞI
            const Text(
              "Para Çekim Talepleri",
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
            SizedBox(height: 16.h),

            // 3. TALEPLER LİSTESİ
            withdrawalsAsync.when(
              data: (requests) {
                if (requests.isEmpty) {
                  return Center(
                    child: Padding(
                      padding: EdgeInsets.all(40.w),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.receipt_long_outlined,
                            size: 60,
                            color: AppTheme.textCream,
                          ),
                          SizedBox(height: 16),
                          Text(
                            "Henüz çekim talebi yok",
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 16,
                            ),
                          ),
                          SizedBox(height: 8),
                          Text(
                            "Para çektiğinizde talepleriniz burada görünecek",
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 12,
                            ),
                            textAlign: TextAlign.center,
                          ),
                        ],
                      ),
                    ),
                  );
                }

                return ListView.separated(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: requests.length,
                  separatorBuilder: (_, __) => SizedBox(height: 12.h),
                  itemBuilder: (context, index) {
                    final request = requests[index];
                    return _buildRequestCard(request);
                  },
                );
              },
              loading: () => Center(
                child: CircularProgressIndicator(color: AppTheme.textCream),
              ),
              error: (err, _) => Text(
                "Hata: $err",
                style: const TextStyle(color: AppTheme.textCream),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildJobPaymentCard(Map<String, dynamic> job) {
    final amount = (job['agreedPrice'] as num?)?.toDouble() ?? 0;
    final title = (job['title'] as String?)?.trim();
    final category = (job['category'] as String?)?.trim();
    final displayTitle = (title != null && title.isNotEmpty)
        ? title
        : (category != null && category.isNotEmpty)
        ? category
        : 'Tamamlanan İş';

    final releasedAt = ProviderSettlementSchedule.extractReleaseTimestamp(job);
    final dateFormatter = DateFormat('dd.MM.yyyy');
    final payoutDate = releasedAt != null
        ? ProviderSettlementSchedule.resolvePayoutDate(releasedAt)
        : null;

    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  displayTitle,
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 15,
                    color: AppTheme.textCream,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              Text(
                "₺${amount.toStringAsFixed(2)}",
                style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 16,
                  color: AppTheme.accentMustard,
                ),
              ),
            ],
          ),
          SizedBox(height: 8.h),
          Row(
            children: [
              Icon(
                Icons.event_available,
                size: 14,
                color: AppTheme.textCream.withValues(alpha: 0.7),
              ),
              SizedBox(width: 6.w),
              Text(
                payoutDate != null
                    ? "Ödeme tarihi: ${dateFormatter.format(payoutDate)}"
                    : "Ödeme tarihi hesaplanıyor",
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  static const _voucherStateLabels = <String, String>{
    'draft': 'Hazırlanıyor',
    'accounting_review': 'Muhasebe incelemesinde',
    'approved': 'Onaylandı',
    'issued': 'Düzenlendi',
    'delivered_for_signature': 'İmza için gönderildi',
    'signed': 'İmzalandı',
    'payment_authorized': 'Ödemeye yetkilendirildi',
    'cancelled': 'İptal edildi',
  };

  Widget _buildVoucherCard(ProviderExpenseVoucher voucher) {
    final dateFormatter = DateFormat('dd.MM.yyyy');
    final displayDate = voucher.issuedAt ?? voucher.createdAt;
    final netLira = voucher.netPayableMinor / 100;
    final stateLabel =
        _voucherStateLabels[voucher.state] ?? voucher.state;

    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  voucher.serial ?? voucher.serviceDescription ?? 'Fatura',
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 15,
                    color: AppTheme.textCream,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              Text(
                "₺${netLira.toStringAsFixed(2)}",
                style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 16,
                  color: AppTheme.accentMustard,
                ),
              ),
            ],
          ),
          SizedBox(height: 8.h),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                stateLabel,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (displayDate != null)
                Text(
                  dateFormatter.format(displayDate),
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.6),
                    fontSize: 11,
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildRequestCard(Map<String, dynamic> request) {
    final amount = (request['amount'] as num?)?.toDouble() ?? 0;
    final status = request['status'] as String? ?? 'pending';
    final createdAt = request['createdAt']?.toDate() as DateTime?;

    Color statusColor;
    String statusText;
    IconData statusIcon;

    switch (status) {
      case 'approved':
        statusColor = Colors.green;
        statusText = 'Onaylandı';
        statusIcon = Icons.check_circle;
        break;
      case 'rejected':
        statusColor = Colors.red;
        statusText = 'Reddedildi';
        statusIcon = Icons.cancel;
        break;
      default:
        statusColor = Colors.orange;
        statusText = 'Bekliyor';
        statusIcon = Icons.hourglass_empty;
    }

    final dateFormatter = DateFormat('dd.MM.yyyy HH:mm');
    final dateText = createdAt != null ? dateFormatter.format(createdAt) : '';

    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
        ),
      ),
      child: Row(
        children: [
          Container(
            padding: EdgeInsets.all(10.w),
            decoration: BoxDecoration(
              color: statusColor.withValues(alpha: 0.15),
              shape: BoxShape.circle,
            ),
            child: Icon(statusIcon, color: statusColor, size: 24),
          ),
          SizedBox(width: 16.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  "₺${amount.toStringAsFixed(2)}",
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 18,
                    color: AppTheme.textCream,
                  ),
                ),
                SizedBox(height: 4.h),
                Text(
                  'Güvenli ödeme hesabı',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                    fontSize: 12,
                  ),
                ),
                SizedBox(height: 4.h),
                Text(
                  dateText,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.6),
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),
          Container(
            padding: EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            decoration: BoxDecoration(
              color: statusColor.withValues(alpha: 0.15),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Text(
              statusText,
              style: TextStyle(
                color: statusColor,
                fontWeight: FontWeight.bold,
                fontSize: 12,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// Para Çekim Talebi Oluşturma Sayfası
class WithdrawalRequestScreen extends ConsumerStatefulWidget {
  final double maxAmount;

  const WithdrawalRequestScreen({super.key, required this.maxAmount});

  @override
  ConsumerState<WithdrawalRequestScreen> createState() =>
      _WithdrawalRequestScreenState();
}

class _WithdrawalRequestScreenState
    extends ConsumerState<WithdrawalRequestScreen> {
  final TextEditingController _amountController = TextEditingController();
  bool _isSubmitting = false;

  @override
  void dispose() {
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _submitRequest() async {
    final amountText = _amountController.text.trim().replaceAll(',', '.');
    final amount = double.tryParse(amountText);

    if (amount == null || amount <= 0) {
      showThemedSnackBar(
        context,
        "Geçerli bir tutar girin",
        type: FeedbackType.error,
      );
      return;
    }

    if (amount > widget.maxAmount) {
      showThemedSnackBar(
        context,
        "Maksimum çekilebilir tutar: ₺${widget.maxAmount.toStringAsFixed(2)}",
        type: FeedbackType.error,
      );
      return;
    }

    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) {
      showThemedSnackBar(
        context,
        "Giriş yapmalısınız",
        type: FeedbackType.error,
      );
      return;
    }

    setState(() => _isSubmitting = true);

    try {
      await ProviderFinanceService().createWithdrawalRequest(amount);

      // Provider'ları yenile
      ref.invalidate(providerWithdrawalRequestsProvider(currentUser.uid));
      ref.invalidate(providerWithdrawableBalanceProvider(currentUser.uid));

      if (mounted) {
        showThemedSnackBar(
          context,
          "Çekim talebiniz oluşturuldu!",
          type: FeedbackType.success,
        );
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          "Talep oluşturulamadı: $e",
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text(
          "Para Çek",
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.bold,
          ),
        ),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppTheme.textCream),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Bakiye Bilgisi
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(20.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
                ),
              ),
              child: Column(
                children: [
                  const Text(
                    "Çekilebilir Bakiye",
                    style: TextStyle(color: AppTheme.textCream, fontSize: 14),
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    "₺${widget.maxAmount.toStringAsFixed(2)}",
                    style: const TextStyle(
                      color: AppTheme.accentMustard,
                      fontSize: 32,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              ),
            ),

            SizedBox(height: 24.h),

            // Tutar Girişi
            const Text(
              "Çekmek İstediğiniz Tutar",
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.bold,
              ),
            ),
            SizedBox(height: 12.h),
            TextField(
              controller: _amountController,
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
              style: const TextStyle(
                color: AppTheme.textCream,
                fontSize: 24,
                fontWeight: FontWeight.bold,
              ),
              decoration: InputDecoration(
                prefixText: "₺ ",
                prefixStyle: const TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 24,
                  fontWeight: FontWeight.bold,
                ),
                hintText: "0.00",
                hintStyle: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.4),
                ),
                filled: true,
                fillColor: AppTheme.surfaceOlive,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
                  ),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
                  ),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(
                    color: AppTheme.accentMustard,
                    width: 2,
                  ),
                ),
              ),
            ),

            SizedBox(height: 8.h),

            // Tümünü çek butonu
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: () {
                  _amountController.text = widget.maxAmount.toStringAsFixed(2);
                },
                child: const Text(
                  "Tümünü Çek",
                  style: TextStyle(color: AppTheme.accentMustard),
                ),
              ),
            ),

            SizedBox(height: 24.h),

            // Protected payment account status
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    "Ödeme hesabı",
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    'Onaylı gizli finans profiliniz kullanılacaktır.',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.9),
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
            ),

            SizedBox(height: 24.h),

            // Bilgilendirme
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.accentMustard.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppTheme.accentMustard.withValues(alpha: 0.3),
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.info_outline,
                    color: AppTheme.accentMustard,
                    size: 20,
                  ),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          "Ödeme Süresi",
                          style: TextStyle(
                            color: AppTheme.accentMustard,
                            fontWeight: FontWeight.bold,
                            fontSize: 14,
                          ),
                        ),
                        SizedBox(height: 4.h),
                        Text(
                          "Çekim talebiniz onaylandıktan sonra 2-5 iş günü içerisinde hesabınıza yatırılacaktır.",
                          style: TextStyle(
                            color: AppTheme.textCream.withValues(alpha: 0.85),
                            fontSize: 13,
                            height: 1.4,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            SizedBox(height: 40.h),

            // Talep Oluştur Butonu
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: _isSubmitting ? null : _submitRequest,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.textCream,
                  padding: EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  disabledBackgroundColor: Colors.grey,
                ),
                child: _isSubmitting
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Text(
                        "Çekim Talebi Oluştur",
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
