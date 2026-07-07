import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/theme/app_theme.dart';

class CustomerOfferTotalDisplay extends StatelessWidget {
  const CustomerOfferTotalDisplay({
    super.key,
    required this.customerTotal,
  });

  final double customerTotal;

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
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Toplam ödenecek tutar',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                  ),
                ),
              ),
              Text(
                '₺${customerTotal.toStringAsFixed(2)}',
                style: const TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w800,
                  fontSize: 20,
                ),
              ),
            ],
          ),
          SizedBox(height: 8.h),
          Text(
            'Bu tutara hizmet bedeli ve yasal vergiler dahildir.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.72),
              fontSize: 11.5,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}
