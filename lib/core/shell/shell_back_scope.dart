import 'package:flutter/widgets.dart';

/// System back (Android back button, browser back) for shells whose pages are
/// widget state (bottom tabs, CRM sections) instead of Navigator routes.
///
/// Such a shell is a single route, so without this back leaves the app from
/// every tab. Order of a back press: [interceptBack] (e.g. an open drawer),
/// then [onInnerBack] while [hasInner] (nested page, embedded navigator), then
/// the destination visited before this one, then [home]. On [home] the route
/// pops as usual, which is where Android closes the app.
class ShellBackScope<T extends Object> extends StatefulWidget {
  const ShellBackScope({
    super.key,
    required this.current,
    required this.home,
    required this.onSelect,
    required this.child,
    this.hasInner = false,
    this.onInnerBack,
    this.interceptBack,
  });

  /// The destination on screen now.
  final T current;

  /// The shell's start destination; back from here is not handled.
  final T home;

  /// Shows a destination; the same call the shell's own navigation makes.
  final ValueChanged<T> onSelect;

  /// True while the shell shows something that closes before the tab changes.
  final bool hasInner;
  final VoidCallback? onInnerBack;

  /// Runs first on every handled back press; true means it used the press.
  final bool Function()? interceptBack;

  final Widget child;

  @override
  State<ShellBackScope<T>> createState() => _ShellBackScopeState<T>();
}

class _ShellBackScopeState<T extends Object> extends State<ShellBackScope<T>> {
  /// Destinations left on the way here, oldest first, each at most once and
  /// never [ShellBackScope.home]: reaching home starts over.
  final List<T> _visited = <T>[];
  T? _returningTo;

  bool get _hasInner => widget.hasInner && widget.onInnerBack != null;

  @override
  void didUpdateWidget(covariant ShellBackScope<T> oldWidget) {
    super.didUpdateWidget(oldWidget);
    final from = oldWidget.current;
    final to = widget.current;
    if (from == to) return;
    final returning = to == _returningTo;
    _returningTo = null;
    if (to == widget.home) {
      _visited.clear();
      return;
    }
    _visited.remove(to);
    if (returning || from == widget.home) return;
    _visited
      ..remove(from)
      ..add(from);
  }

  void _goBack() {
    if (widget.interceptBack?.call() ?? false) return;
    if (_hasInner) {
      widget.onInnerBack!();
      return;
    }
    final target = _visited.isEmpty ? widget.home : _visited.removeLast();
    _returningTo = target;
    widget.onSelect(target);
  }

  @override
  Widget build(BuildContext context) {
    return PopScope<Object?>(
      canPop: !_hasInner && widget.current == widget.home,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _goBack();
      },
      child: widget.child,
    );
  }
}
