import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../shell/workspace_destinations.dart';
import '../../widgets/shell/global_account_menu.dart';
import '../../widgets/branding/cleanza_home_logo.dart';
import '../theme/app_theme.dart';

/// One reusable adaptive shell for authenticated Cleanza workspaces.
class AdaptiveWorkspaceShell extends ConsumerWidget {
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

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final width = MediaQuery.sizeOf(context).width;
    final mode = ShellBreakpoints.modeForWidth(width);
    final safeIndex = selectedIndex.clamp(0, destinations.length - 1);

    final appBar = AppBar(
      backgroundColor: AppTheme.surfaceOlive,
      foregroundColor: AppTheme.textCream,
      elevation: 0,
      leading: (showBack || canPopNested)
          ? IconButton(
              tooltip: 'Geri',
              icon: const Icon(Icons.arrow_back),
              onPressed: onBack ?? () => Navigator.of(context).maybePop(),
            )
          : null,
      title: Row(
        children: [
          CleanzaHomeLogo(
            onTap: () {
              final homeIndex = destinations.indexWhere((d) => d.id == 'home');
              onDestinationSelected(homeIndex >= 0 ? homeIndex : 0);
            },
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 17,
                  ),
                ),
                if ((subtitle ?? '').trim().isNotEmpty)
                  Text(
                    subtitle!,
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
        if (width >= 700)
          Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Chip(
              visualDensity: VisualDensity.compact,
              backgroundColor: AppTheme.accentMustard.withValues(alpha: 0.18),
              label: Text(
                'Çalışma Alanı: ${workspace.chipLabelTr}',
                style: const TextStyle(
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
                workspace.chipLabelTr,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ),
        ...actions,
        GlobalAccountMenu(
          workspace: workspace,
          onOpenAccount:
              onOpenAccount ??
              () {
                final accountIdx = destinations.indexWhere(
                  (d) => d.id == 'account',
                );
                if (accountIdx >= 0) onDestinationSelected(accountIdx);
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
          constraints: BoxConstraints(maxWidth: maxContentWidth),
          child: body,
        ),
      ),
    );

    if (mode == ShellNavMode.bottomBar) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: appBar,
        body: Padding(
          padding: const EdgeInsets.only(bottom: 4),
          child: paddedBody,
        ),
        floatingActionButton: floatingActionButton,
        bottomNavigationBar: NavigationBar(
          backgroundColor: AppTheme.surfaceOlive,
          indicatorColor: AppTheme.accentMustard.withValues(alpha: 0.28),
          selectedIndex: safeIndex,
          onDestinationSelected: onDestinationSelected,
          // >5 destinations (e.g. corporate workspace's 7 tabs) wrap/overlap
          // each other's labels at phone widths under alwaysShow — only the
          // active tab's label is worth the space at that count.
          labelBehavior: destinations.length > 5
              ? NavigationDestinationLabelBehavior.onlyShowSelected
              : NavigationDestinationLabelBehavior.alwaysShow,
          destinations: destinations.map((d) => d.toNavDestination()).toList(),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: appBar,
      floatingActionButton: floatingActionButton,
      body: Row(
        children: [
          NavigationRail(
            extended: mode == ShellNavMode.extendedRail,
            backgroundColor: AppTheme.surfaceOlive,
            selectedIndex: safeIndex,
            onDestinationSelected: onDestinationSelected,
            selectedIconTheme: const IconThemeData(
              color: AppTheme.accentMustard,
            ),
            unselectedIconTheme: IconThemeData(
              color: AppTheme.textCream.withValues(alpha: 0.75),
            ),
            selectedLabelTextStyle: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
            unselectedLabelTextStyle: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
            ),
            indicatorColor: AppTheme.accentMustard.withValues(alpha: 0.22),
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
                            final homeIndex = destinations.indexWhere(
                              (d) => d.id == 'home',
                            );
                            onDestinationSelected(
                              homeIndex >= 0 ? homeIndex : 0,
                            );
                          },
                        ),
                        const SizedBox(width: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Cleanza',
                              style: TextStyle(
                                color: AppTheme.accentMustard,
                                fontWeight: FontWeight.w800,
                                fontSize: 18,
                              ),
                            ),
                            Text(
                              workspace.chipLabelTr,
                              style: TextStyle(
                                color: AppTheme.textCream.withValues(
                                  alpha: 0.8,
                                ),
                                fontSize: 12,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  )
                : null,
            destinations: destinations
                .map((d) => d.toRailDestination())
                .toList(),
          ),
          const VerticalDivider(width: 1, thickness: 1),
          Expanded(child: paddedBody),
        ],
      ),
    );
  }
}
