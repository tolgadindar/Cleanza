import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/app_mode.dart';
import '../core/routing/app_mode_navigation.dart';
import '../core/theme/app_theme.dart';
import '../models/user_model.dart';

class ModeSelectionScreen extends ConsumerStatefulWidget {
  const ModeSelectionScreen({super.key, required this.user});

  final UserModel user;

  @override
  ConsumerState<ModeSelectionScreen> createState() => _ModeSelectionScreenState();
}

class _ModeSelectionScreenState extends ConsumerState<ModeSelectionScreen> {
  bool _isNavigating = false;

  Future<void> _selectMode(AppUserMode mode, String label) async {
    if (_isNavigating) return;
    setState(() => _isNavigating = true);

    final authUser = FirebaseAuth.instance.currentUser;
    debugPrint('[ModeSelection] clicked=$label mode=${mode.name}');
    debugPrint('[ModeSelection] currentUser.uid=${authUser?.uid}');
    debugPrint('[ModeSelection] currentUser.email=${authUser?.email}');
    debugPrint('[ModeSelection] user.providerStatus=${widget.user.providerStatus}');
    debugPrint('[ModeSelection] user.isProvider=${widget.user.isProvider}');

    final ok = await AppModeNavigation.selectMode(
      context,
      ref,
      mode,
      user: widget.user,
    );

    if (!mounted) return;
    if (!ok) {
      setState(() => _isNavigating = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final modes = AppModeResolver.availableModes(widget.user);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 24),
              const Text(
                'Nasıl devam etmek istersin?',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 24,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                widget.user.displayName ?? widget.user.email,
                style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.8)),
              ),
              const SizedBox(height: 32),
              if (modes.contains(AppUserMode.customer))
                _ModeCard(
                  icon: Icons.home_outlined,
                  title: 'Müşteri Olarak Devam Et',
                  subtitle: 'İş talebi oluştur, teklifleri karşılaştır',
                  accent: AppTheme.accentMustard,
                  enabled: !_isNavigating,
                  onTap: () => _selectMode(AppUserMode.customer, 'Müşteri Olarak Devam Et'),
                ),
              if (modes.contains(AppUserMode.customer) && modes.contains(AppUserMode.provider))
                const SizedBox(height: 16),
              if (modes.contains(AppUserMode.provider))
                _ModeCard(
                  icon: Icons.handyman_outlined,
                  title: 'Usta Hesabıma Git',
                  subtitle: widget.user.shouldShowProviderPendingScreen
                      ? 'Başvuru / onay durumunu görüntüle'
                      : 'İş ilanlarını gör, teklif ver',
                  accent: Colors.orange,
                  enabled: !_isNavigating,
                  onTap: () => _selectMode(AppUserMode.provider, 'Usta Hesabıma Git'),
                ),
              if (_isNavigating) ...[
                const SizedBox(height: 24),
                const Center(
                  child: CircularProgressIndicator(color: AppTheme.accentMustard),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _ModeCard extends StatelessWidget {
  const _ModeCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.accent,
    required this.onTap,
    this.enabled = true,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final Color accent;
  final VoidCallback onTap;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppTheme.surfaceOlive,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: enabled ? onTap : null,
        child: Opacity(
          opacity: enabled ? 1 : 0.55,
          child: Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: accent.withValues(alpha: 0.45)),
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: accent.withValues(alpha: 0.15),
                    shape: BoxShape.circle,
                  ),
                  child: Icon(icon, color: accent, size: 28),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w700,
                          fontSize: 16,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        subtitle,
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.75),
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right, color: accent),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
