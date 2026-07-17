import 'package:flutter/material.dart';

import 'workspace_destinations.dart';

/// Intent to open a nested page inside a role shell (preserves primary nav).
class WorkspaceNestedOpen {
  const WorkspaceNestedOpen({
    required this.title,
    required this.page,
    this.selectDestinationId,
  });

  final String title;
  final Widget page;

  /// Optional primary tab to keep selected while nested content shows.
  final String? selectDestinationId;
}

/// Inherited host so detail screens open nested content without leaving the shell.
class WorkspaceShellScope extends InheritedWidget {
  const WorkspaceShellScope({
    super.key,
    required this.workspace,
    required this.openNested,
    required this.clearNested,
    required this.hasNested,
    required super.child,
  });

  final WorkspaceKind workspace;
  final void Function(WorkspaceNestedOpen open) openNested;
  final VoidCallback clearNested;
  final bool hasNested;

  static WorkspaceShellScope? maybeOf(BuildContext context) {
    return context.dependOnInheritedWidgetOfExactType<WorkspaceShellScope>();
  }

  static WorkspaceShellScope of(BuildContext context) {
    final scope = maybeOf(context);
    assert(scope != null, 'WorkspaceShellScope not found');
    return scope!;
  }

  /// Prefer shell nesting; fall back to a full-screen route only when no shell.
  static Future<T?> openOrPush<T>({
    required BuildContext context,
    required String title,
    required Widget embeddedPage,
    required Widget fullScreenPage,
    String? selectDestinationId,
  }) {
    final scope = maybeOf(context);
    if (scope != null) {
      scope.openNested(
        WorkspaceNestedOpen(
          title: title,
          page: embeddedPage,
          selectDestinationId: selectDestinationId,
        ),
      );
      return Future<T?>.value(null);
    }
    return Navigator.of(
      context,
    ).push<T>(MaterialPageRoute(builder: (_) => fullScreenPage));
  }

  @override
  bool updateShouldNotify(WorkspaceShellScope oldWidget) {
    return workspace != oldWidget.workspace || hasNested != oldWidget.hasNested;
  }
}

/// Contract used by tests: primary workspace roots must be shell hosts.
class CanonicalShellRouteRegistry {
  CanonicalShellRouteRegistry._();

  /// Named AppRoutes that must mount a role shell (not a bare detail screen).
  static const primaryShellRoutePaths = <String>{
    '/customer-home',
    '/provider-home',
    '/team-workspace',
  };

  /// Widget types that are valid primary shell hosts.
  static const primaryShellHostTypeNames = <String>{
    'HomeScreen',
    'ProviderHomeScreen',
    'TeamWorkspaceScreen',
    'CrmShellScreen',
  };

  /// Detail / nested screens that must not replace the primary shell at root.
  static const detailScreensMustNotBeRoot = <String>{
    'CustomerActiveFlowScreen',
    'CustomerProjectScreen',
    'CustomerTeamOffersScreen',
    'CustomerTeamProjectPaymentScreen',
    'TeamLeaderReviewScreen',
    'TeamProjectExecutionScreen',
    'TeamOfferComposeScreen',
    'ProviderJobDetailScreen',
  };

  static bool isAllowedPrimaryShellHost(String typeName) =>
      primaryShellHostTypeNames.contains(typeName);

  static bool isDetailScreen(String typeName) =>
      detailScreensMustNotBeRoot.contains(typeName);
}
