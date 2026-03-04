import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../core/theme/app_theme.dart';

class FavoriteProvidersScreen extends StatelessWidget {
  const FavoriteProvidersScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: Text("Takip Ettiğim Ustalar", style: TextStyle(color: colorScheme.onBackground)),
        backgroundColor: colorScheme.background,
        elevation: 0,
        iconTheme: IconThemeData(color: colorScheme.onBackground),
      ),
      body: Center(
        child: Padding(
          padding: EdgeInsets.all(40.w),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.favorite_border, size: 60, color: AppTheme.accentMustard.withOpacity(0.8)),
              SizedBox(height: 16.h),
              Text(
                "Henüz takip ettiğiniz usta yok",
                style: TextStyle(color: colorScheme.onBackground.withOpacity(0.85), fontSize: 16),
              ),
              SizedBox(height: 8.h),
              Text(
                "Beğendiğiniz ustaları takip edebilirsiniz",
                style: TextStyle(color: colorScheme.onBackground.withOpacity(0.65), fontSize: 12),
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
