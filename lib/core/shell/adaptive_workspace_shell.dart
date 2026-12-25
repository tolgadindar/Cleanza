import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../shell/android_app_promo_banner.dart';
import '../shell/shell_back_scope.dart';
import '../shell/workspace_destinations.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../widgets/shell/global_account_menu.dart';
import '../../widgets/branding/cleanza_home_logo.dart';
import '../routing/app_host_context.dart';
import '../routing/auth_route_guard.dart';
import '../theme/app_theme.dart';

/// One reusable adaptive shell for authenticated Cleanza workspaces.
class AdaptiveWorkspaceShell extends ConsumerStatefulWidget {
  const AdaptiveWorkspaceShell({
    super.key,
    required this.workspace,
    required this.destinations,
    required this.selectedIndex,
    required this.onDestinationSelected,
    required this.body,
    required this.title,
    this.subtitle,
    this.actions = const [],
    this.showBack = false,
    this.onBack,
    this.canPopNested = false,
    this.onOpenAccount,
    this.floatingActionButton,
    this.maxContentWidth = 1100,
    this.showAppBar = true,
  });

  final WorkspaceKind workspace;
  final List<WorkspaceDestination> destinations;
  final int selectedIndex;
  final ValueChanged<int> onDestinationSelected;
  final Widget body;
  final String title;
  final String? subtitle;
  final List<Widget> actions;
  final bool showBack;
  final VoidCallback? onBack;
  final bool canPopNested;
  final VoidCallback? onOpenAccount;
  final Widget? floatingActionButton;
  final double maxContentWidth;

  /// False when the current body already renders its own full app bar (e.g.
  /// a pushed detail screen on an embedded per-tab Navigator) — avoids
  /// showing this shell's bar stacked on top of the body's own.
  final bool showAppBar;

  @override
  ConsumerState<AdaptiveWorkspaceShell> createState() =>
      _AdaptiveWorkspaceShellState();
}

class _AdaptiveWorkspaceShellState
    extends ConsumerState<AdaptiveWorkspaceShell> {
  @override
  Widget build(BuildContext context) {
    final homeIndex = widget.destinations.indexWhere((d) => d.id == 'home');
    // Tabs and nested pages are shell state, not routes: system back walks
    // them the same way the on-screen arrow does.
    return ShellBackScope<int>(
      current: widget.selectedIndex.clamp(0, widget.destinations.length - 1),
      home: homeIndex >= 0 ? homeIndex : 0,
      onSelect: widget.onDestinationSelected,
      hasInner: widget.showBack || widget.canPopNested,
      onInnerBack: widget.onBack,
      child: _buildShell(context),
    );
  }

  void _openSignIn(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => LoginEntryScreen(
          showProviderCard: !AppHostContext.isCustomerOnlyHost,
        ),
      ),
    );
  }

  Widget _buildShell(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final mode = ShellBreakpoints.modeForWidth(width);
    final safeIndex = widget.selectedIndex.clamp(
      0,
      widget.destinations.length - 1,
    );
    // Misafir (oturum açılmamış) kullanıcıya "Çalışma Alanı: Müşteri" anlamsız
    // gelir — henüz resmi olarak hiçbir workspace'e authenticate olmadı.
    // HomeScreen artık misafirde de kullanıldığı için bu ayrım burada şart
    // oldu (2026-09-29) — onun yerine doğrudan Üye Ol/Üye Girişi CTA'sı.
    final isGuest = ref.watch(currentUserProvider).valueOrNull == null;
    // On a phone the guest bar cannot hold the logo, the title, the sign-in
    // button and the account menu side by side (it overflowed at 360dp). The
    // menu only has signed-in actions, and the Hesap tab covers the rest.
    final compactGuest = isGuest && width < 420;
    final hasBack = widget.showBack || widget.canPopNested;

    final appBar = AppBar(
      backgroundColor: AppTheme.surfaceOlive,
      foregroundColor: AppTheme.textCream,
      elevation: 0,
      leading: hasBack
          ? IconButton(
              tooltip: 'Geri',
              icon: const Icon(Icons.arrow_back),
              onPressed:
                  widget.onBack ?? () => Navigator.of(context).maybePop(),
            )
          : null,
      title: Row(
        children: [
          // Next to the back arrow the logo would push the title out.
          if (!(compactGuest && hasBack)) ...[
            CleanzaHomeLogo(
              onTap: () {
                final homeIndex = widget.destinations.indexWhere(
                  (d) => d.id == 'home',
                );
                widget.onDestinationSelected(homeIndex >= 0 ? homeIndex : 0);
              },
            ),
            const SizedBox(width: 10),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  widget.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 17,
                  ),
                ),
                if ((widget.subtitle ?? '').trim().isNotEmpty)
                  Text(
                    widget.subtitle!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.7),
                      fontSize: 12,
                      fontWeight: FontWeight.w400,
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
      actions: [
        if (compactGuest)
          TextButton(
            onPressed: () => _openSignIn(context),
            style: TextButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 6),
              minimumSize: const Size(48, 48),
            ),
            child: Text(
              'Üye Ol /\nÜye Girişi',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontSize: 11,
                height: 1.25,
                fontWeight: FontWeight.w700,
              ),
            ),
          )
        else if (isGuest)
          Padding(
            padding: const EdgeInsets.only(right: 4),
            child: TextButton.icon(
              onPressed: () => _openSignIn(context),
              icon: Icon(
                Icons.person_outline,
                color: AppTheme.accentMustard,
                size: 16,
              ),
              label: Text(
                'Üye Ol / Üye Girişi',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          )
        else if (width >= 700)
          Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Chip(
              visualDensity: VisualDensity.compact,
              backgroundColor: AppTheme.accentMustard.withValues(alpha: 0.18),
              label: Text(
                'Çalışma Alanı: ${widget.workspace.chipLabelTr}',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                ),
              ),
              side: BorderSide.none,
              padding: EdgeInsets.zero,
              labelPadding: const EdgeInsets.symmetric(horizontal: 8),
            ),
          )
        else
          Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Center(
              child: Text(
                widget.workspace.chipLabelTr,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ),
        ...widget.actions,
        if (!compactGuest)
          GlobalAccountMenu(
            workspace: widget.workspace,
            onOpenAccount:
                widget.onOpenAccount ??
                () {
                  final accountIdx = widget.destinations.indexWhere(
                    (d) => d.id == 'account',
                  );
                  if (accountIdx >= 0) widget.onDestinationSelected(accountIdx);
                },
          ),
        const SizedBox(width: 4),
      ],
    );

    final paddedBody = SafeArea(
      top: false,
      child: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: widget.maxContentWidth),
          child: widget.body,
        ),
      ),
    );

    if (mode == ShellNavMode.bottomBar) {
      // Six or more tabs: keep every name on one line. Text scaling is fixed
      // there because the slot (about 51dp at 360dp wide) cannot grow.
      final crowded = widget.destinations.length > 5;
      final fit = crowded
          ? fitBottomBarLabels(
              destinations: widget.destinations,
              slotWidth: width / widget.destinations.length,
              style:
                  (Theme.of(context).textTheme.bodyMedium ?? const TextStyle())
                      .copyWith(fontWeight: FontWeight.w700, letterSpacing: 0),
            )
          : null;
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: widget.showAppBar ? appBar : null,
        body: Column(
          children: [
            const AndroidAppPromoBanner(),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: paddedBody,
              ),
            ),
          ],
        ),
        floatingActionButton: widget.floatingActionButton,
        bottomNavigationBar: NavigationBarTheme(
          data: NavigationBarThemeData(
            labelTextStyle: WidgetStateProperty.resolveWith((states) {
              return TextStyle(
                color: states.contains(WidgetState.selected)
                    ? AppTheme.accentMustard
                    : AppTheme.textCream.withValues(alpha: 0.82),
                fontSize: fit?.fontSize ?? 11,
                letterSpacing: crowded ? 0 : null,
                fontWeight: states.contains(WidgetState.selected)
                    ? FontWeight.w700
                    : FontWeight.w600,
              );
            }),
          ),
          child: MediaQuery.withClampedTextScaling(
            maxScaleFactor: crowded ? 1 : 1.3,
            child: NavigationBar(
              backgroundColor: AppTheme.surfaceOlive,
              indicatorColor: AppTheme.accentMustard.withValues(alpha: 0.28),
              selectedIndex: safeIndex,
              onDestinationSelected: widget.onDestinationSelected,
              // Navigation is recognition, not recall: every destination keeps
              // its Turkish name visible even when the workspace has six tabs.
              labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
              destinations: [
                for (var i = 0; i < widget.destinations.length; i++)
                  widget.destinations[i].toNavDestination(text: fit?.labels[i]),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: widget.showAppBar ? appBar : null,
      floatingActionButton: widget.floatingActionButton,
      body: Column(
        children: [
          const AndroidAppPromoBanner(),
          Expanded(
            child: Row(
              children: [
                NavigationRail(
                  extended: mode == ShellNavMode.extendedRail,
                  backgroundColor: AppTheme.surfaceOlive,
                  selectedIndex: safeIndex,
                  onDestinationSelected: widget.onDestinationSelected,
                  selectedIconTheme: IconThemeData(
                    color: AppTheme.accentMustard,
                  ),
                  unselectedIconTheme: IconThemeData(
                    color: AppTheme.textCream.withValues(alpha: 0.75),
                  ),
                  selectedLabelTextStyle: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                  ),
                  unselectedLabelTextStyle: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.75),
                  ),
                  indicatorColor: AppTheme.accentMustard.withValues(
                    alpha: 0.22,
                  ),
                  labelType: mode == ShellNavMode.extendedRail
                      ? NavigationRailLabelType.none
                      : NavigationRailLabelType.all,
                  leading: mode == ShellNavMode.extendedRail
                      ? Padding(
                          padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
                          child: Row(
                            children: [
                              CleanzaHomeLogo(
                                size: 48,
                                onTap: () {
                                  final homeIndex = widget.destinations
                                      .indexWhere((d) => d.id == 'home');
                                  widget.onDestinationSelected(
                                    homeIndex >= 0 ? homeIndex : 0,
                                  );
                                },
                              ),
                              const SizedBox(width: 10),
                              Flexible(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Cleanza Company',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: AppTheme.accentMustard,
                                        fontWeight: FontWeight.w800,
                                        fontSize: 18,
                                      ),
                                    ),
                                    Text(
                                      widget.workspace.chipLabelTr,
                                      style: TextStyle(
                                        color: AppTheme.textCream.withValues(
                                          alpha: 0.8,
                                        ),
                                        fontSize: 12,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        )
                      : null,
                  destinations: widget.destinations
                      .map((d) => d.toRailDestination())
                      .toList(),
                ),
                const VerticalDivider(width: 1, thickness: 1),
                Expanded(child: paddedBody),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Font size and texts for a crowded bottom bar: 9.5, else 9, and only if a
/// name still does not fit its slot, that destination's [shortLabel].
({double fontSize, List<String> labels}) fitBottomBarLabels({
  required List<WorkspaceDestination> destinations,
  required double slotWidth,
  required TextStyle style,
}) {
  bool fits(String text, double size) {
    final painter = TextPainter(
      text: TextSpan(
        text: text,
        style: style.copyWith(fontSize: size),
      ),
      textDirection: TextDirection.ltr,
      maxLines: 1,
    )..layout();
    final ok = painter.width <= slotWidth - 1;
    painter.dispose();
    return ok;
  }

  final size = destinations.every((d) => fits(d.label, 9.5)) ? 9.5 : 9.0;
  return (
    fontSize: size,
    labels: [
      for (final d in destinations)
        fits(d.label, size) ? d.label : d.shortLabel ?? d.label,
    ],
  );
}
