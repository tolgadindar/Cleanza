import 'package:flutter/material.dart';

import '../../core/locality/district_from_location.dart';
import '../../core/theme/app_theme.dart';

/// "Konumumu kullan": suggests a province and district. Nothing is filled in
/// before the person says it is right; they may be away from home or work.
class UseMyLocationButton extends StatefulWidget {
  const UseMyLocationButton({
    super.key,
    required this.onAccepted,
    this.find = DistrictFromLocation.find,
  });

  final void Function(String city, String district) onAccepted;
  final Future<FoundDistrict> Function() find;

  @override
  State<UseMyLocationButton> createState() => _UseMyLocationButtonState();
}

class _UseMyLocationButtonState extends State<UseMyLocationButton> {
  bool _searching = false;
  String? _message;
  FoundDistrict? _found;

  Future<void> _search() async {
    setState(() {
      _searching = true;
      _message = null;
      _found = null;
    });
    FoundDistrict? found;
    String? message;
    try {
      found = await widget.find();
    } on DistrictLookupFailure catch (failure) {
      message = failure.message;
    } catch (_) {
      message = DistrictLookupFailure.unavailable.message;
    }
    if (!mounted) return;
    setState(() {
      _searching = false;
      _found = found;
      _message = message;
    });
  }

  @override
  Widget build(BuildContext context) {
    final found = _found;
    final text = TextStyle(color: AppTheme.textCream, fontSize: 14);
    final small = TextStyle(
      color: AppTheme.textCream.withOpacity(0.75),
      fontSize: 12,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        OutlinedButton.icon(
          onPressed: _searching ? null : _search,
          icon: _searching
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : Icon(Icons.my_location, color: AppTheme.accentMustard),
          label: Text(
            _searching ? 'Konumun bulunuyor...' : 'Konumumu kullan',
            style: text,
          ),
          style: OutlinedButton.styleFrom(
            minimumSize: const Size(0, 48),
            side: BorderSide(color: AppTheme.accentMustard),
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'Yalnız il ve ilçeni önermek için. Konumun kaydedilmez. '
          'İlçe sınırları: © OpenStreetMap',
          style: small,
        ),
        if (found != null) ...[
          const SizedBox(height: 8),
          Text(
            'Konumuna göre: ${found.city}, ${found.district}. Doğru mu?',
            style: text.copyWith(fontWeight: FontWeight.w700),
          ),
          Wrap(
            spacing: 8,
            children: [
              TextButton(
                onPressed: () {
                  setState(() => _found = null);
                  widget.onAccepted(found.city, found.district);
                },
                child: const Text('Evet, kullan'),
              ),
              TextButton(
                onPressed: () => setState(() => _found = null),
                child: const Text('Hayır, kendim seçerim'),
              ),
            ],
          ),
        ],
        if (_message != null) ...[
          const SizedBox(height: 8),
          Text(_message!, style: text),
        ],
      ],
    );
  }
}
