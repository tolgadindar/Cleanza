import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/theme/app_theme.dart';
import '../services/paytr_service.dart';
import '../features/auth/controller/auth_provider.dart';
import 'chat_detail_screen.dart';
import 'payment_webview_screen.dart';
import '../utils/feedback_utils.dart';

class EmergencyPaymentScreen extends ConsumerStatefulWidget {
  final double amount;
  final String providerName;
  final String providerId;
  final String jobId;

  const EmergencyPaymentScreen({
    super.key,
    required this.amount,
    required this.providerName,
    required this.providerId,
    required this.jobId,
  });

  @override
  ConsumerState<EmergencyPaymentScreen> createState() => _EmergencyPaymentScreenState();
}

class _EmergencyPaymentScreenState extends ConsumerState<EmergencyPaymentScreen> {
  bool _isProcessing = false;

  Future<void> _startPaymentProcess() async {
    setState(() => _isProcessing = true);

    try {
      // 1. Kullanıcı bilgisi
      final user = ref.read(currentUserModelProvider).value;
      if (user == null) {
        showThemedSnackBar(context, "Kullanıcı bilgisi alınamadı.", type: FeedbackType.error);
        setState(() => _isProcessing = false);
        return;
      }

      // 2. PayTR Token Al
      final paytrService = PaytrService();
      // Benzersiz sipariş no
      final merchantOid = "${widget.jobId}_emergency_${DateTime.now().millisecondsSinceEpoch}";

      final token = await paytrService.getPaymentToken(
        amount: widget.amount,
        userEmail: user.email.isNotEmpty ? user.email : "user@cleanza.com",
        userName: user.displayName ?? "User",
        userAddress: "Teslimat Adresi",
        userPhone: user.phoneNumber ?? "905555555555",
        merchantOid: merchantOid,
      );

      if (!mounted) return;
      
      setState(() => _isProcessing = false);

      // 3. WebView Aç
      final bool? success = await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => PaymentWebviewScreen(token: token),
        ),
      );

      if (success == true) {
        // Ödeme Başarılı
        if (mounted) {
           _showSuccessDialog();
        }
      } else {
        if (mounted) {
           showThemedSnackBar(context, "Ödeme işlemi iptal edildi veya başarısız oldu.", type: FeedbackType.warning);
        }
      }

    } catch (e) {
      if (mounted) {
        setState(() => _isProcessing = false);
        showThemedSnackBar(context, "Ödeme hatası: $e", type: FeedbackType.error);
      }
    }
  }

  void _showSuccessDialog() {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.green.withOpacity(0.1),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.check_circle, color: Colors.green, size: 50),
            ),
            SizedBox(height: 20.h),
            const Text(
              "Ödeme Onaylandı",
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 20,
                fontWeight: FontWeight.bold,
              ),
            ),
            SizedBox(height: 10.h),
            Text(
              "İşlem başarıyla gerçekleşti. Ustamızla görüşmeye başlayabilirsiniz.",
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream.withOpacity(0.7),
                fontSize: 14,
              ),
            ),
          ],
        ),
      ),
    );

    Future.delayed(const Duration(seconds: 2), () {
      if (mounted) {
        Navigator.pop(context); // Dialog kapat
        // Chat'e yönlendir
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(
            builder: (context) => ChatDetailScreen(
              receiverId: widget.providerId,
              receiverName: widget.providerName,
              jobId: widget.jobId,
            ),
          ),
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios, color: AppTheme.textCream),
          onPressed: () => Navigator.pop(context),
        ),
        title: const Text(
          "Güvenli Ödeme",
          style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold),
        ),
      ),
      body: Column(
        children: [
          // Scrollable Content
          Expanded(
            child: SingleChildScrollView(
              padding: EdgeInsets.all(24.w),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Amount Card
                  Container(
                    padding: EdgeInsets.all(20.w),
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [AppTheme.accentMustard, AppTheme.accentMustard.withOpacity(0.7)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: AppTheme.accentMustard.withOpacity(0.3),
                          blurRadius: 10,
                          offset: const Offset(0, 5),
                        ),
                      ],
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              "Ödenecek Tutar",
                              style: TextStyle(
                                color: AppTheme.backgroundOlive.withOpacity(0.8),
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            SizedBox(height: 4.h),
                            Text(
                              "₺${widget.amount.toStringAsFixed(2)}",
                              style: TextStyle(
                                color: AppTheme.backgroundOlive,
                                fontSize: 28,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                        Container(
                          padding: EdgeInsets.all(10.w),
                          decoration: BoxDecoration(
                            color: AppTheme.backgroundOlive.withOpacity(0.1),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(Icons.shield_outlined, color: AppTheme.backgroundOlive, size: 24),
                        ),
                      ],
                    ),
                  ),

                  SizedBox(height: 30.h),
                  
                  // Info text
                  Text(
                    "Ödeme işlemi PayTR güvencesiyle 3D Secure altyapısı kullanılarak gerçekleştirilecektir. Kart bilgileriniz Cleanza tarafından saklanmaz.",
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.7),
                      fontSize: 13,
                      height: 1.5,
                    ),
                  ),
                ],
              ),
            ),
          ),

          // Pinned Bottom Area
          Container(
            padding: EdgeInsets.fromLTRB(24.w, 0, 24.w, 24.w + MediaQuery.of(context).padding.bottom),
            decoration: BoxDecoration(
              color: AppTheme.backgroundOlive,
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withOpacity(0.1),
                  blurRadius: 10,
                  offset: const Offset(0, -5),
                )
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                SizedBox(height: 16.h),
                // Pay Button
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: _isProcessing ? null : _startPaymentProcess,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      padding: EdgeInsets.symmetric(vertical: 18),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                    ),
                    child: _isProcessing
                        ? SizedBox(
                            height: 24,
                            width: 24,
                            child: CircularProgressIndicator(
                              color: AppTheme.backgroundOlive,
                              strokeWidth: 2,
                            ),
                          )
                        : const Text(
                            "Ödemeyi Başlat",
                            style: TextStyle(
                              color: AppTheme.backgroundOlive,
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                  ),
                ),
                
                SizedBox(height: 16.h),
                
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.lock_rounded, size: 14, color: AppTheme.textCream.withOpacity(0.5)),
                    SizedBox(width: 6.w),
                    Text(
                      "256-bit SSL Korumalı Ödeme",
                      style: TextStyle(
                        color: AppTheme.textCream.withOpacity(0.5),
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
