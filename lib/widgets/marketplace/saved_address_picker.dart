import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/customer/customer_saved_address_mapper.dart';
import '../../core/theme/app_theme.dart';
import '../../models/address_model.dart';
import '../../services/customer_integrity_service.dart';

/// Müşterinin "Adreslerim" altında kayıtlı aktif adreslerinden birini
/// seçmesini sağlar — her iş talebinde adresi yeniden yazmak yerine.
/// Kayıtlı adres yönetimi (ekleme/düzenleme/arşivleme) [AddressScreen]'in
/// canonical sorumluluğudur; bu widget yalnızca listeler ve seçtirir.
class SavedAddressPicker extends StatefulWidget {
  const SavedAddressPicker({
    super.key,
    required this.onAddressSelected,
    required this.onAddNew,
    this.selectedAddressId,
  });

  final ValueChanged<AddressModel> onAddressSelected;

  /// `hadSavedAddresses` false yalnızca liste boş olduğu için otomatik
  /// yönlendirildiğinde; true, müşteri "Yeni Adres Ekle"ye bilerek
  /// bastığında — çağıran taraf "kayıtlı adreslerime dön" bağlantısını
  /// yalnızca ikinci durumda anlamlı biçimde gösterebilir.
  final void Function(bool hadSavedAddresses) onAddNew;
  final String? selectedAddressId;

  @override
  State<SavedAddressPicker> createState() => _SavedAddressPickerState();
}

class _SavedAddressPickerState extends State<SavedAddressPicker> {
  final _integrity = CustomerIntegrityService();
  bool _loading = true;
  String? _error;
  List<AddressModel> _addresses = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await _integrity.listSavedAddresses();
      final rawList = (data['addresses'] as List?) ?? const [];
      final active = <AddressModel>[];
      for (final item in rawList) {
        if (item is! Map) continue;
        final map = Map<String, dynamic>.from(item);
        if (!CustomerSavedAddressMapper.isActive(map)) continue;
        active.add(CustomerSavedAddressMapper.fromCallableMap(map));
      }
      if (!mounted) return;
      setState(() {
        _addresses = active;
        _loading = false;
      });
      // Hiç kayıtlı adres yoksa doğrudan yeni adres formuna geç —
      // müşteriye boş bir liste göstermenin anlamı yok.
      if (active.isEmpty) widget.onAddNew(false);
    } on FirebaseFunctionsException {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = null;
      });
      widget.onAddNew(false);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = null;
      });
      widget.onAddNew(false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 24),
        child: Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
      );
    }
    if (_error != null) {
      // Yükleme başarısız olduysa onAddNew() zaten tetiklendi; bu görünüm
      // yalnızca bir sonraki build'e kadar kısa süreli görülebilir.
      return const SizedBox.shrink();
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Kayıtlı adreslerinizden birini seçin',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w600,
            fontSize: 15,
          ),
        ),
        const SizedBox(height: 10),
        for (final address in _addresses) _addressTile(address),
        InkWell(
          onTap: () => widget.onAddNew(true),
          borderRadius: BorderRadius.circular(12),
          child: Container(
            margin: const EdgeInsets.only(top: 4),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: AppTheme.accentMustard.withValues(alpha: 0.6),
                style: BorderStyle.solid,
              ),
            ),
            child: const Row(
              children: [
                Icon(Icons.add_location_alt_outlined,
                    color: AppTheme.accentMustard),
                SizedBox(width: 10),
                Text(
                  'Yeni Adres Ekle',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _addressTile(AddressModel address) {
    final selected = address.id == widget.selectedAddressId;
    return InkWell(
      onTap: () => widget.onAddressSelected(address),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: selected
              ? AppTheme.accentMustard.withValues(alpha: 0.16)
              : AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected
                ? AppTheme.accentMustard
                : AppTheme.secondaryGrey.withValues(alpha: 0.35),
          ),
        ),
        child: Row(
          children: [
            Icon(
              selected ? Icons.radio_button_checked : Icons.radio_button_off,
              color: selected ? AppTheme.accentMustard : AppTheme.secondaryGrey,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    address.title,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${address.fullAddress}, ${address.district}/${address.city}',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.75),
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
