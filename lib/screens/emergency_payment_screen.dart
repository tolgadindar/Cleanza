import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/payment/payment_messages.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../services/payment_service.dart';

class EmergencyPaymentScreen extends ConsumerStatefulWidget {
  final double amount;
  final String providerName;
  final String providerId;
  final String jobId;
  final String offerId;

  const EmergencyPaymentScreen({
    super.key,
    required this.amount,
    required this.providerName,
    required this.providerId,
    required this.jobId,
    required this.offerId,
  });

  @override
  ConsumerState<EmergencyPaymentScreen> createState() =>
      _EmergencyPaymentScreenState();
}

class _EmergencyPaymentScreenState
    extends ConsumerState<EmergencyPaymentScreen> {
  bool _isProcessing = false;

  Future<void> _startPaymentProcess() async {
    final job = ref.read(jobByIdProvider(widget.jobId)).value;
    if (job == null) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('İş bulunamadı.')));
      return;
    }

    setState(() => _isProcessing = true);

    try {
      await PaymentService.instance.tryStartCheckout(
        context,
        job: job,
        amount: widget.amount,
        offerId: widget.offerId,
        providerId: widget.providerId,
        purpose: 'emergency',
      );
    } finally {
      if (mounted) setState(() => _isProcessing = false);
    }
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
          'Güvenli Ödeme',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
      body: Column(
        children: [
          Expanded(
            child: SingleChildScrollView(
              padding: EdgeInsets.all(24.w),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: EdgeInsets.all(20.w),
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          AppTheme.accentMustard,
                          AppTheme.accentMustard.withValues(alpha: 0.7),
                        ],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Ödenecek Tutar',
                              style: TextStyle(
                                color: AppTheme.backgroundOlive.withValues(
                                  alpha: 0.8,
                                ),
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            SizedBox(height: 4.h),
                            Text(
                              '₺${widget.amount.toStringAsFixed(2)}',
                              style: const TextStyle(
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
                            color: AppTheme.backgroundOlive.withValues(
                              alpha: 0.1,
                            ),
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.shield_outlined,
                            color: AppTheme.backgroundOlive,
                            size: 24,
                          ),
                        ),
                      ],
                    ),
                  ),
                  SizedBox(height: 30.h),
                  Text(
                    PaymentMessages.secureCheckoutInfo,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                      fontSize: 13,
                      height: 1.5,
                    ),
                  ),
                  SizedBox(height: 16.h),
                  Text(
                    PaymentMessages.checkoutPreparing,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                      fontSize: 13,
                    ),
                  ),
                ],
              ),
            ),
          ),
          Container(
            padding: EdgeInsets.fromLTRB(
              24.w,
              0,
              24.w,
              24.w + MediaQuery.of(context).padding.bottom,
            ),
            child: SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: _isProcessing ? null : _startPaymentProcess,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  padding: const EdgeInsets.symmetric(vertical: 18),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                ),
                child: _isProcessing
                    ? const SizedBox(
                        height: 24,
                        width: 24,
                        child: CircularProgressIndicator(
                          color: AppTheme.backgroundOlive,
                          strokeWidth: 2,
                        ),
                      )
                    : Text(
                        PaymentMessages.payButton,
                        style: const TextStyle(
                          color: AppTheme.backgroundOlive,
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
