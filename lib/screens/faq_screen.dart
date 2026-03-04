import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';

class FaqScreen extends ConsumerWidget {
  const FaqScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final docsAsync = ref.watch(legalDocsProvider('faq'));
    final colorScheme = Theme.of(context).colorScheme;

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: const Text("Sıkça Sorulan Sorular"),
        backgroundColor: colorScheme.background,
        foregroundColor: colorScheme.onBackground,
        elevation: 0,
      ),
      body: docsAsync.when(
        data: (docs) {
          if (docs.isEmpty) {
            return Center(child: Text("SSS bulunamadı"));
          }
          return ListView.separated(
            padding: EdgeInsets.all(20.w),
            itemBuilder: (_, idx) {
              final doc = docs[idx];
              return _faqItem(
                colorScheme,
                doc['title'] as String? ?? 'Başlık',
                doc['content'] as String? ?? '',
              );
            },
            separatorBuilder: (_, __) => SizedBox(height: 12.h),
            itemCount: docs.length,
          );
        },
        loading: () => Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('SSS yüklenemedi: $e')),
      ),
    );
  }

  Widget _faqItem(ColorScheme colorScheme, String title, String content) {
    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.bold)),
          SizedBox(height: 6.h),
          Text(content, style: TextStyle(color: colorScheme.onBackground.withOpacity(0.85), height: 1.4)),
        ],
      ),
    );
  }
}
