import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/theme/app_theme.dart';
import '../../models/user_model.dart';

class ProviderStatusCard extends StatelessWidget {
  const ProviderStatusCard({
    super.key,
    required this.user,
  });

  final UserModel user;

  @override
  Widget build(BuildContext context) {
    final approved = user.isApprovedProvider;
    final pending = user.shouldShowProviderPendingScreen;
    final subtitle = pending
        ? 'Başvurun inceleniyor'
        : approved
            ? 'Onaylı usta hesabı'
            : 'Hesap durumu: ${user.providerStatus ?? 'bilinmiyor'}';

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: const Color(0xFF3D4F3C),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                approved ? Icons.verified_outlined : Icons.hourglass_top_outlined,
                color: AppTheme.accentMustard,
                size: 20.sp,
              ),
              SizedBox(width: 8.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Usta Paneli',
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                        fontSize: 15.sp,
                      ),
                    ),
                    SizedBox(height: 2.h),
                    Text(
                      subtitle,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.72),
                        fontSize: 12.sp,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          SizedBox(height: 10.h),
          Wrap(
            spacing: 6.w,
            runSpacing: 6.h,
            children: [
              _badge('Onaylı Usta', enabled: approved),
              _badge('Teklif verebilir', enabled: user.resolvedCanSubmitOffers),
              _badge('Planlı işler açık', enabled: user.resolvedCanReceiveScheduledJobs),
              _badge('Keşif işleri kilitli', enabled: user.resolvedCanDoDiscovery, inverted: true),
              _badge('Acil işler kilitli', enabled: user.resolvedCanReceiveEmergencyJobs, inverted: true),
            ],
          ),
        ],
      ),
    );
  }

  Widget _badge(String label, {required bool enabled, bool inverted = false}) {
    final active = inverted ? !enabled : enabled;
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 4.h),
      decoration: BoxDecoration(
        color: active
            ? Colors.green.withValues(alpha: 0.16)
            : Colors.white.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: active
              ? Colors.green.withValues(alpha: 0.45)
              : Colors.white.withValues(alpha: 0.12),
        ),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: active ? Colors.greenAccent.shade100 : AppTheme.textCream.withValues(alpha: 0.54),
          fontSize: 10.sp,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}
