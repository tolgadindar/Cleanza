import 'package:flutter/material.dart';

/// Shows the first rows and says how many more there are, so a long list never
/// looks complete when it is not.
class CrmExpandableList extends StatefulWidget {
  const CrmExpandableList({super.key, required this.initialCount, required this.children});

  final int initialCount;
  final List<Widget> children;

  @override
  State<CrmExpandableList> createState() => _CrmExpandableListState();
}

class _CrmExpandableListState extends State<CrmExpandableList> {
  bool _all = false;

  @override
  Widget build(BuildContext context) {
    final hidden = widget.children.length - widget.initialCount;
    return Column(
      children: [
        ...(_all ? widget.children : widget.children.take(widget.initialCount)),
        if (hidden > 0)
          TextButton(
            onPressed: () => setState(() => _all = !_all),
            child: Text(_all ? 'Daha az göster' : 'Kalan $hidden kaydı göster'),
          ),
      ],
    );
  }
}
