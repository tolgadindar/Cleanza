import 'package:flutter/material.dart';

import '../../core/discovery/discovery_trade_catalog.dart';
import '../../core/theme/app_theme.dart';

/// Usta kategorisi açıklama/öncelik alanları — controller ile odak korunur.
class DiscoveryTradeFieldInputs extends StatefulWidget {
  const DiscoveryTradeFieldInputs({
    super.key,
    required this.trade,
    required this.onChanged,
    this.descriptionError,
    this.priorityError,
  });

  final SelectedDiscoveryTrade trade;
  final VoidCallback onChanged;
  final String? descriptionError;
  final String? priorityError;

  @override
  State<DiscoveryTradeFieldInputs> createState() => _DiscoveryTradeFieldInputsState();
}

class _DiscoveryTradeFieldInputsState extends State<DiscoveryTradeFieldInputs> {
  late final TextEditingController _descriptionController;
  late final TextEditingController _priorityController;
  late String _tradeKey;

  @override
  void initState() {
    super.initState();
    _tradeKey = _identity;
    _descriptionController = TextEditingController(text: widget.trade.description);
    _priorityController =
        TextEditingController(text: widget.trade.priority > 0 ? '${widget.trade.priority}' : '');
    _descriptionController.addListener(_syncDescription);
    _priorityController.addListener(_syncPriority);
  }

  String get _identity => '${widget.trade.tradeKey}_${widget.trade.label}';

  @override
  void didUpdateWidget(DiscoveryTradeFieldInputs oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (_identity != _tradeKey) {
      _tradeKey = _identity;
      _descriptionController.text = widget.trade.description;
      _priorityController.text =
          widget.trade.priority > 0 ? '${widget.trade.priority}' : '';
    }
  }

  void _syncDescription() {
    widget.trade.description = _descriptionController.text;
    widget.onChanged();
  }

  void _syncPriority() {
    widget.trade.priority = int.tryParse(_priorityController.text) ?? widget.trade.priority;
    widget.onChanged();
  }

  @override
  void dispose() {
    _descriptionController.removeListener(_syncDescription);
    _priorityController.removeListener(_syncPriority);
    _descriptionController.dispose();
    _priorityController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final decoration = InputDecoration(
      filled: true,
      fillColor: AppTheme.primaryOlive.withValues(alpha: 0.2),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
      labelStyle: const TextStyle(color: AppTheme.secondaryGrey),
    );

    return Column(
      children: [
        TextField(
          key: ValueKey('trade_desc_$_tradeKey'),
          controller: _descriptionController,
          decoration: decoration.copyWith(
            labelText: 'Kısa iş açıklaması (zorunlu)',
            errorText: widget.descriptionError,
          ),
          style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
        ),
        const SizedBox(height: 10),
        TextField(
          key: ValueKey('trade_pri_$_tradeKey'),
          controller: _priorityController,
          keyboardType: TextInputType.number,
          decoration: decoration.copyWith(
            labelText: 'Öncelik sırası',
            errorText: widget.priorityError,
          ),
          style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
        ),
      ],
    );
  }
}
