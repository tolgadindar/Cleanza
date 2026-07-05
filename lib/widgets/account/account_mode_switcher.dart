import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/app_mode.dart';
import '../../core/routing/app_mode_navigation.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';

/// Shared Hesap Modu switcher for customer and provider profile screens.
class AccountModeSwitcher extends ConsumerWidget {
  const AccountModeSwitcher({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserModelProvider).value;
    final selectedMode = ref.watch(selectedAppModeProvider);

    if (user == null) return const SizedBox.shrink();

    final modes = AppModeResolver.availableModes(user);
    final hasDualMode = modes.length > 1;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Hesap Modu',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 8),
          if (!hasDualMode)
            Text(
              'Bu hesapta diğer mod aktif değil.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 13,
              ),
            )
          else ...[
            Text(
              selectedMode == AppUserMode.provider
                  ? 'Şu an usta modundasınız.'
                  : 'Şu an müşteri modundasınız.',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
                fontSize: 13,
              ),
            ),
            const SizedBox(height: 12),
            if (selectedMode != AppUserMode.customer)
              _ModeButton(
                label: 'Müşteri Moduna Geç',
                icon: Icons.home_outlined,
                onTap: () => AppModeNavigation.openCustomerMode(context, ref, user: user),
              ),
            if (selectedMode != AppUserMode.provider && user.hasProviderCapability) ...[
              if (selectedMode != AppUserMode.customer) const SizedBox(height: 8),
              _ModeButton(
                label: 'Usta Moduna Geç',
                icon: Icons.handyman_outlined,
                onTap: () => AppModeNavigation.openProviderMode(context, ref, user: user),
              ),
            ],
          ],
        ],
      ),
    );
  }
}

class _ModeButton extends StatelessWidget {
  const _ModeButton({
    required this.label,
    required this.icon,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: OutlinedButton.icon(
        onPressed: onTap,
        icon: Icon(icon, color: AppTheme.accentMustard, size: 18),
        label: Text(label, style: const TextStyle(color: AppTheme.textCream)),
        style: OutlinedButton.styleFrom(
          side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.45)),
          padding: const EdgeInsets.symmetric(vertical: 12),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        ),
      ),
    );
  }
}
