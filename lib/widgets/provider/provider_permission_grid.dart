import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/theme/app_theme.dart';
import '../../models/user_model.dart';

class ProviderPermissionGrid extends StatelessWidget {
  const ProviderPermissionGrid({
    super.key,
    required this.user,
    this.pending = false,
  });

  final UserModel user;
  final bool pending;

  @override
  Widget build(BuildContext context) {
    final items = [
      PermissionChipData(
        label: 'Teklif verme',
        enabled: !pending && user.resolvedCanSubmitOffers,
      ),
      PermissionChipData(
        label: 'Planlı işler',
        enabled: !pending && user.resolvedCanReceiveScheduledJobs,
      ),
      PermissionChipData(
        label: 'Keşif işleri',
        enabled: !pending && user.resolvedCanDoDiscovery,
      ),
      PermissionChipData(
        label: 'Acil işler',
        enabled: !pending && user.resolvedCanReceiveEmergencyJobs,
      ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final crossAxisCount = constraints.maxWidth >= 520 ? 2 : 1;
        return GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: items.length,
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: crossAxisCount,
            crossAxisSpacing: 8.w,
            mainAxisSpacing: 8.h,
            childAspectRatio: crossAxisCount == 2 ? 3.8 : 4.8,
          ),
          itemBuilder: (context, index) => PermissionChip(item: items[index]),
        );
      },
    );
  }
}

class PermissionChipData {
  const PermissionChipData({required this.label, required this.enabled});

  final String label;
  final bool enabled;
}

class PermissionChip extends StatelessWidget {
  const PermissionChip({super.key, required this.item});

  final PermissionChipData item;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 8.h),
      decoration: BoxDecoration(
        color: const Color(0xFF3D4F3C),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Row(
        children: [
          Icon(
            item.enabled ? Icons.check_circle_outline : Icons.lock_outline,
            size: 16.sp,
            color: item.enabled ? Colors.greenAccent : AppTheme.textCream.withValues(alpha: 0.54),
          ),
          SizedBox(width: 8.w),
          Expanded(
            child: Text(
              '${item.label}: ${item.enabled ? 'Açık' : 'Kilitli'}',
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.88),
                fontSize: 11.sp,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
