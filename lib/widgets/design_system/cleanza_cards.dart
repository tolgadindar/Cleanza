import 'package:flutter/material.dart';

import '../../core/theme/cleanza_design_tokens.dart';

class CleanzaSectionCard extends StatelessWidget {
  const CleanzaSectionCard({
    super.key,
    required this.child,
    this.title,
    this.subtitle,
    this.trailing,
    this.padding,
    this.onTap,
  });

  final Widget child;
  final String? title;
  final String? subtitle;
  final Widget? trailing;
  final EdgeInsetsGeometry? padding;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final content = Padding(
      padding: padding ?? const EdgeInsets.all(CleanzaDesignTokens.space16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (title != null)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title!,
                        style: const TextStyle(
                          fontSize: CleanzaDesignTokens.sectionTitle,
                          fontWeight: FontWeight.w600,
                          color: CleanzaDesignTokens.textPrimary,
                        ),
                      ),
                      if (subtitle != null) ...[
                        const SizedBox(height: CleanzaDesignTokens.space4),
                        Text(
                          subtitle!,
                          style: const TextStyle(
                            fontSize: CleanzaDesignTokens.supporting,
                            color: CleanzaDesignTokens.textSecondary,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                if (trailing != null) trailing!,
              ],
            ),
          if (title != null)
            const SizedBox(height: CleanzaDesignTokens.space12),
          child,
        ],
      ),
    );

    final card = Container(
      decoration: BoxDecoration(
        color: CleanzaDesignTokens.surface,
        borderRadius: BorderRadius.circular(CleanzaDesignTokens.radiusMedium),
        border: Border.all(color: CleanzaDesignTokens.border),
      ),
      child: onTap == null
          ? content
          : InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(
                CleanzaDesignTokens.radiusMedium,
              ),
              child: content,
            ),
    );
    return card;
  }
}

class CleanzaMetricCard extends StatelessWidget {
  const CleanzaMetricCard({
    super.key,
    required this.label,
    required this.value,
    this.icon,
    this.trend,
    this.onTap,
  });

  final String label;
  final String value;
  final IconData? icon;
  final String? trend;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return CleanzaSectionCard(
      onTap: onTap,
      padding: const EdgeInsets.all(CleanzaDesignTokens.space16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (icon != null) ...[
                Icon(icon, size: 20, color: CleanzaDesignTokens.brandAccent),
                const SizedBox(width: CleanzaDesignTokens.space8),
              ],
              Expanded(
                child: Text(
                  label,
                  style: const TextStyle(
                    fontSize: CleanzaDesignTokens.supporting,
                    color: CleanzaDesignTokens.textSecondary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: CleanzaDesignTokens.space8),
          Text(
            value,
            style: const TextStyle(
              fontSize: CleanzaDesignTokens.pageTitle,
              fontWeight: FontWeight.w700,
              color: CleanzaDesignTokens.textPrimary,
            ),
          ),
          if (trend != null) ...[
            const SizedBox(height: CleanzaDesignTokens.space4),
            Text(
              trend!,
              style: const TextStyle(
                fontSize: CleanzaDesignTokens.supporting,
                color: CleanzaDesignTokens.textMuted,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class CleanzaStatusChip extends StatelessWidget {
  const CleanzaStatusChip({
    super.key,
    required this.label,
    this.tone = CleanzaStatusTone.neutral,
  });

  final String label;
  final CleanzaStatusTone tone;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (tone) {
      CleanzaStatusTone.success => (
        CleanzaDesignTokens.success.withValues(alpha: 0.12),
        CleanzaDesignTokens.success,
      ),
      CleanzaStatusTone.warning => (
        CleanzaDesignTokens.warning.withValues(alpha: 0.14),
        CleanzaDesignTokens.warning,
      ),
      CleanzaStatusTone.error => (
        CleanzaDesignTokens.error.withValues(alpha: 0.12),
        CleanzaDesignTokens.error,
      ),
      CleanzaStatusTone.info => (
        CleanzaDesignTokens.info.withValues(alpha: 0.12),
        CleanzaDesignTokens.info,
      ),
      CleanzaStatusTone.brand => (
        CleanzaDesignTokens.brandAccent.withValues(alpha: 0.12),
        CleanzaDesignTokens.brandAccent,
      ),
      CleanzaStatusTone.neutral => (
        CleanzaDesignTokens.divider,
        CleanzaDesignTokens.textSecondary,
      ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: CleanzaDesignTokens.space12,
        vertical: CleanzaDesignTokens.space4,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: fg,
          fontSize: CleanzaDesignTokens.supporting,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

enum CleanzaStatusTone { success, warning, error, info, brand, neutral }

class CleanzaTimeline extends StatelessWidget {
  const CleanzaTimeline({super.key, required this.items});

  final List<CleanzaTimelineItem> items;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (var i = 0; i < items.length; i++)
          _TimelineRow(item: items[i], isLast: i == items.length - 1),
      ],
    );
  }
}

class CleanzaTimelineItem {
  const CleanzaTimelineItem({
    required this.title,
    this.subtitle,
    this.completed = false,
    this.active = false,
  });

  final String title;
  final String? subtitle;
  final bool completed;
  final bool active;
}

class _TimelineRow extends StatelessWidget {
  const _TimelineRow({required this.item, required this.isLast});

  final CleanzaTimelineItem item;
  final bool isLast;

  @override
  Widget build(BuildContext context) {
    final dotColor = item.completed
        ? CleanzaDesignTokens.success
        : item.active
        ? CleanzaDesignTokens.brandAccent
        : CleanzaDesignTokens.textMuted;

    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Column(
            children: [
              Container(
                width: 12,
                height: 12,
                decoration: BoxDecoration(
                  color: dotColor,
                  shape: BoxShape.circle,
                ),
              ),
              if (!isLast)
                Expanded(
                  child: Container(
                    width: 2,
                    margin: const EdgeInsets.symmetric(vertical: 4),
                    color: CleanzaDesignTokens.border,
                  ),
                ),
            ],
          ),
          const SizedBox(width: CleanzaDesignTokens.space12),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(
                bottom: isLast ? 0 : CleanzaDesignTokens.space16,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.title,
                    style: TextStyle(
                      fontWeight: item.active
                          ? FontWeight.w600
                          : FontWeight.w500,
                      color: CleanzaDesignTokens.textPrimary,
                    ),
                  ),
                  if (item.subtitle != null) ...[
                    const SizedBox(height: CleanzaDesignTokens.space4),
                    Text(
                      item.subtitle!,
                      style: const TextStyle(
                        fontSize: CleanzaDesignTokens.supporting,
                        color: CleanzaDesignTokens.textSecondary,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
