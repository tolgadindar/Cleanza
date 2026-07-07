import 'package:flutter/material.dart';

import '../../core/search/turkish_search.dart';
import '../../core/theme/app_theme.dart';

class SearchableDropdownField extends StatefulWidget {
  const SearchableDropdownField({
    super.key,
    required this.label,
    required this.items,
    required this.value,
    required this.onChanged,
    this.hint = 'Seçiniz',
    this.enabled = true,
  });

  final String label;
  final List<String> items;
  final String? value;
  final ValueChanged<String?> onChanged;
  final String hint;
  final bool enabled;

  @override
  State<SearchableDropdownField> createState() => _SearchableDropdownFieldState();
}

class _SearchableDropdownFieldState extends State<SearchableDropdownField> {
  final TextEditingController _searchController = TextEditingController();

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _openPicker() async {
    if (!widget.enabled || widget.items.isEmpty) return;
    _searchController.clear();
    debugPrint('SEARCH_QUERY_UPDATED source=searchable_dropdown label=${widget.label} query=');

    final selected = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            final filtered = TurkishSearch.filterAndRank(
              items: widget.items,
              query: _searchController.text,
            );

            return Padding(
              padding: EdgeInsets.only(
                left: 16,
                right: 16,
                top: 16,
                bottom: MediaQuery.of(context).viewInsets.bottom + 16,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    widget.label,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                      fontSize: 16,
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _searchController,
                    style: const TextStyle(color: AppTheme.textCream),
                    decoration: InputDecoration(
                      hintText: 'Ara...',
                      hintStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.6)),
                      filled: true,
                      fillColor: AppTheme.primaryOlive.withValues(alpha: 0.45),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                    onChanged: (value) {
                      debugPrint('SEARCH_QUERY_UPDATED source=${widget.label} query=$value');
                      setModalState(() {});
                    },
                  ),
                  const SizedBox(height: 12),
                  Flexible(
                    child: ListView.builder(
                      shrinkWrap: true,
                      itemCount: filtered.length,
                      itemBuilder: (context, index) {
                        final item = filtered[index];
                        return ListTile(
                          title: Text(item, style: const TextStyle(color: AppTheme.textCream)),
                          onTap: () => Navigator.pop(context, item),
                        );
                      },
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    if (selected != null) {
      widget.onChanged(selected);
    }
  }

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: _openPicker,
      borderRadius: BorderRadius.circular(10),
      child: InputDecorator(
        decoration: InputDecoration(
          labelText: widget.label,
          labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
          filled: true,
          fillColor: AppTheme.surfaceOlive,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
          suffixIcon: const Icon(Icons.arrow_drop_down, color: AppTheme.textCream),
        ),
        child: Text(
          widget.value ?? widget.hint,
          style: TextStyle(
            color: widget.value == null
                ? AppTheme.textCream.withValues(alpha: 0.55)
                : AppTheme.textCream,
          ),
        ),
      ),
    );
  }
}
