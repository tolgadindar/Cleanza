import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/pricing/offer_pricing_snapshot.dart';
import '../../core/theme/app_theme.dart';

/// Admin-only financial breakdown. Do not use in customer or provider screens.
class AdminOfferPricingBreakdown extends StatelessWidget {
  const AdminOfferPricingBreakdown({
    super.key,
    required this.pricing,
  });

  final OfferPricingSnapshot pricing;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 12.h),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _row('Usta teklifi', pricing.providerAmount),
          SizedBox(height: 8.h),
          _row('Müşteri toplam ödemesi', pricing.customerTotal, emphasize: true),
          SizedBox(height: 8.h),
          _row('Cleanza hizmet bedeli', pricing.platformFeeNet),
          SizedBox(height: 8.h),
          _row('KDV', pricing.platformFeeVat),
          SizedBox(height: 8.h),
          _row('İyzico komisyonu', pricing.iyzicoFeeGross),
          Divider(
            height: 20.h,
            color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
          ),
          _row('Usta hakedişi', pricing.providerPayoutAmount),
          if (pricing.cleanzaNetAfterIyzico != null) ...[
            SizedBox(height: 8.h),
            _row('Cleanza tahmini net kazanç', pricing.cleanzaNetAfterIyzico!),
          ],
        ],
      ),
    );
  }

  Widget _row(String label, double amount, {bool emphasize = false}) {
    return Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: emphasize ? 1 : 0.88),
              fontSize: emphasize ? 14 : 13,
              fontWeight: emphasize ? FontWeight.w700 : FontWeight.w500,
            ),
          ),
        ),
        Text(
          '₺${amount.toStringAsFixed(2)}',
          style: TextStyle(
            color: AppTheme.accentMustard,
            fontWeight: emphasize ? FontWeight.w800 : FontWeight.w600,
            fontSize: emphasize ? 18 : 14,
          ),
        ),
      ],
    );
  }
}
