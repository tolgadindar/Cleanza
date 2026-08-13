import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

/// Shared responsive layout for customer job creation / discovery flows.
class CustomerFlowLayout {
  CustomerFlowLayout._();

  static const double maxContentWidth = 840;
  static const double desktopBreakpoint = 600;

  static bool isWide(BuildContext context) =>
      MediaQuery.sizeOf(context).width >= desktopBreakpoint;

  static EdgeInsets contentPadding(BuildContext context) {
    if (isWide(context)) {
      return const EdgeInsets.symmetric(horizontal: 24, vertical: 16);
    }
    return EdgeInsets.all(20.w);
  }

  static double scrollBottomInset(BuildContext context) =>
      isWide(context) ? 96 : 108.h;

  static double titleFontSize(BuildContext context) =>
      isWide(context) ? 18 : 16.sp;

  static double bodyFontSize(BuildContext context) =>
      isWide(context) ? 16 : 15.sp;

  static double subtitleFontSize(BuildContext context) =>
      isWide(context) ? 13 : 12.sp;

  static double optionVerticalPadding(BuildContext context) =>
      isWide(context) ? 12 : 12.h;

  static double optionHorizontalPadding(BuildContext context) =>
      isWide(context) ? 16 : 14.w;

  static double optionIconSize(BuildContext context) =>
      isWide(context) ? 22 : 20.sp;

  static double buttonVerticalPadding(BuildContext context) =>
      isWide(context) ? 12 : 14.h;

  static double buttonFontSize(BuildContext context) =>
      isWide(context) ? 15 : 15.sp;

  static BorderRadius buttonRadius(BuildContext context) =>
      isWide(context) ? BorderRadius.circular(10) : BorderRadius.circular(12.r);

  static EdgeInsets bottomBarPadding(BuildContext context) {
    if (isWide(context)) {
      return const EdgeInsets.symmetric(horizontal: 24, vertical: 10);
    }
    return EdgeInsets.symmetric(horizontal: 16.w, vertical: 10.h);
  }

  static double contentWidth(BoxConstraints constraints, BuildContext context) {
    if (isWide(context)) {
      return maxContentWidth.clamp(0, constraints.maxWidth);
    }
    return constraints.maxWidth;
  }
}

/// Centers content on desktop with a max width; full width on mobile.
class CustomerFlowContent extends StatelessWidget {
  const CustomerFlowContent({
    super.key,
    required this.child,
    this.padding,
    this.scrollable = true,
    this.bottomPadding,
  });

  final Widget child;
  final EdgeInsets? padding;
  final bool scrollable;
  final double? bottomPadding;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final contentWidth = CustomerFlowLayout.contentWidth(constraints, context);
        final paddedChild = Padding(
          padding: padding ?? CustomerFlowLayout.contentPadding(context),
          child: child,
        );

        final scrollChild = scrollable
            ? SingleChildScrollView(
                padding: EdgeInsets.only(
                  bottom: bottomPadding ?? CustomerFlowLayout.scrollBottomInset(context),
                ),
                child: paddedChild,
              )
            : paddedChild;

        return Align(
          alignment: Alignment.topCenter,
          child: SizedBox(
            width: contentWidth,
            height: constraints.maxHeight,
            child: scrollChild,
          ),
        );
      },
    );
  }
}

/// Compact Geri / Devam Et row for customer flows.
class CustomerFlowNavButtons extends StatelessWidget {
  const CustomerFlowNavButtons({
    super.key,
    required this.onBack,
    required this.onNext,
    this.backLabel = 'Geri',
    this.nextLabel = 'Devam Et',
    this.nextEnabled = true,
    this.primaryColor = const Color(0xFFF59E0B),
    this.textColor = const Color(0xFFFFFFFF),
    this.nextTextColor = Colors.black,
  });

  final VoidCallback? onBack;
  final VoidCallback? onNext;
  final String backLabel;
  final String nextLabel;
  final bool nextEnabled;
  final Color primaryColor;
  final Color textColor;
  final Color nextTextColor;

  @override
  Widget build(BuildContext context) {
    final vPad = CustomerFlowLayout.buttonVerticalPadding(context);
    final fontSize = CustomerFlowLayout.buttonFontSize(context);
    final radius = CustomerFlowLayout.buttonRadius(context);
    final iconSize = CustomerFlowLayout.optionIconSize(context);

    return Row(
      children: [
        Expanded(
          child: OutlinedButton(
            onPressed: onBack,
            style: OutlinedButton.styleFrom(
              padding: EdgeInsets.symmetric(vertical: vPad),
              minimumSize: const Size(0, 44),
              shape: RoundedRectangleBorder(borderRadius: radius),
              side: BorderSide(color: primaryColor, width: 1.5),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.arrow_back_ios, size: iconSize * 0.8, color: primaryColor),
                const SizedBox(width: 6),
                Text(
                  backLabel,
                  style: TextStyle(
                    fontSize: fontSize,
                    fontWeight: FontWeight.w600,
                    color: primaryColor,
                  ),
                ),
              ],
            ),
          ),
        ),
        SizedBox(width: CustomerFlowLayout.isWide(context) ? 12 : 10.w),
        Expanded(
          child: ElevatedButton(
            onPressed: nextEnabled ? onNext : null,
            style: ElevatedButton.styleFrom(
              backgroundColor: primaryColor,
              foregroundColor: nextTextColor,
              disabledBackgroundColor: primaryColor.withValues(alpha: 0.35),
              padding: EdgeInsets.symmetric(vertical: vPad),
              minimumSize: const Size(0, 44),
              shape: RoundedRectangleBorder(borderRadius: radius),
              elevation: 0,
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  nextLabel,
                  style: TextStyle(
                    fontSize: fontSize,
                    fontWeight: FontWeight.w600,
                    color: nextTextColor,
                  ),
                ),
                const SizedBox(width: 6),
                Icon(Icons.arrow_forward_ios, size: iconSize * 0.8, color: nextTextColor),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// Sticky bottom bar wrapper with centered max-width content.
class CustomerFlowBottomBar extends StatelessWidget {
  const CustomerFlowBottomBar({
    super.key,
    required this.child,
    required this.backgroundColor,
  });

  final Widget child;
  final Color backgroundColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: backgroundColor,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.1),
            blurRadius: 10,
            offset: const Offset(0, -4),
          ),
        ],
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: CustomerFlowLayout.bottomBarPadding(context),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                maxWidth: CustomerFlowLayout.maxContentWidth,
              ),
              child: child,
            ),
          ),
        ),
      ),
    );
  }
}
