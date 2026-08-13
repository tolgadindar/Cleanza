import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Visible feedback when a route or account state blocks navigation.
class RoleRouteFeedbackScreen extends StatelessWidget {
  const RoleRouteFeedbackScreen({
    super.key,
    required this.title,
    required this.message,
    this.icon = Icons.lock_outline,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String message;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;

  factory RoleRouteFeedbackScreen.accessDenied({String? detail}) {
    return RoleRouteFeedbackScreen(
      title: 'Erişim reddedildi',
      message:
          detail ??
          'Bu sayfayı görüntüleme yetkiniz yok. Hesabınızın rolü bu alana izin vermiyor.',
      icon: Icons.block,
    );
  }

  factory RoleRouteFeedbackScreen.accountInactive() {
    return RoleRouteFeedbackScreen(
      title: 'Hesap kullanılamıyor',
      message:
          'Hesabınız devre dışı bırakılmış veya askıya alınmış. Destek ile iletişime geçin.',
      icon: Icons.person_off_outlined,
    );
  }

  factory RoleRouteFeedbackScreen.notFound() {
    return RoleRouteFeedbackScreen(
      title: 'Sayfa bulunamadı',
      message: 'Aradığınız sayfa mevcut değil veya taşınmış olabilir.',
      icon: Icons.search_off,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icon, size: 64, color: AppTheme.accentMustard),
                const SizedBox(height: 20),
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 22,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  message,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    fontSize: 15,
                    height: 1.4,
                  ),
                ),
                if (actionLabel != null && onAction != null) ...[
                  const SizedBox(height: 24),
                  FilledButton(onPressed: onAction, child: Text(actionLabel!)),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
