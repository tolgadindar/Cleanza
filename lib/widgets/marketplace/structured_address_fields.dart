import 'package:flutter/material.dart';

import '../../core/locality/locality_service.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/safe_dropdown.dart';
import 'job_form_section.dart';

class StructuredAddressSelection {
  const StructuredAddressSelection({
    this.city,
    this.district,
    this.neighborhood,
    this.fullAddress,
  });

  final String? city;
  final String? district;
  final String? neighborhood;
  final String? fullAddress;

  bool get hasStructuredArea =>
      city != null &&
      city!.trim().isNotEmpty &&
      district != null &&
      district!.trim().isNotEmpty &&
      neighborhood != null &&
      neighborhood!.trim().isNotEmpty;

  String? validate({bool requireFullAddress = false}) {
    final localityError = LocalityService.validate(
      city: city,
      district: district,
      neighborhood: neighborhood,
    );
    if (localityError != null) return localityError;
    if (requireFullAddress && (fullAddress == null || fullAddress!.trim().length < 10)) {
      return 'Açık adres en az 10 karakter olmalı.';
    }
    return null;
  }

  StructuredAddressSelection normalized() {
    final normalizedCity = LocalityService.normalizeCity(city);
    final normalizedDistrict = LocalityService.normalizeDistrict(normalizedCity, district);
    final normalizedNeighborhood = normalizedCity != null && normalizedDistrict != null
        ? LocalityService.normalizeNeighborhood(
            city: normalizedCity,
            district: normalizedDistrict,
            neighborhood: neighborhood ?? '',
          )
        : null;
    return StructuredAddressSelection(
      city: normalizedCity,
      district: normalizedDistrict,
      neighborhood: normalizedNeighborhood,
      fullAddress: fullAddress?.trim(),
    );
  }
}

class StructuredAddressFields extends StatefulWidget {
  const StructuredAddressFields({
    super.key,
    required this.onChanged,
    this.initialCity,
    this.initialDistrict,
    this.initialNeighborhood,
    this.initialFullAddress,
    this.showFullAddress = true,
  });

  final ValueChanged<StructuredAddressSelection> onChanged;
  final String? initialCity;
  final String? initialDistrict;
  final String? initialNeighborhood;
  final String? initialFullAddress;
  final bool showFullAddress;

  @override
  State<StructuredAddressFields> createState() => _StructuredAddressFieldsState();
}

class _StructuredAddressFieldsState extends State<StructuredAddressFields> {
  String? _city;
  String? _district;
  String? _neighborhood;
  late final TextEditingController _fullAddressController;
  bool _loading = true;
  List<String> _cities = const [];
  List<String> _districts = const [];
  List<String> _neighborhoods = const [];

  @override
  void initState() {
    super.initState();
    _fullAddressController = TextEditingController(text: widget.initialFullAddress ?? '');
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    await LocalityService.ensureLoaded();
    if (!mounted) return;
    setState(() {
      _cities = LocalityService.getCities();
      _city = LocalityService.normalizeCity(widget.initialCity);
      _district = LocalityService.normalizeDistrict(_city, widget.initialDistrict);
      _neighborhood = _city != null && _district != null
          ? LocalityService.normalizeNeighborhood(
              city: _city!,
              district: _district!,
              neighborhood: widget.initialNeighborhood ?? '',
            )
          : null;
      _districts = LocalityService.getDistricts(_city);
      _neighborhoods = LocalityService.getNeighborhoods(_city, _district);
      _loading = false;
    });
    _emit();
  }

  @override
  void dispose() {
    _fullAddressController.dispose();
    super.dispose();
  }

  void _emit() {
    widget.onChanged(
      StructuredAddressSelection(
        city: _city,
        district: _district,
        neighborhood: _neighborhood,
        fullAddress: _fullAddressController.text.trim(),
      ),
    );
  }

  void _refreshDistricts() {
    _districts = LocalityService.getDistricts(_city);
    if (_district != null && !_districts.contains(_district)) {
      _district = null;
      _neighborhood = null;
    }
    _refreshNeighborhoods();
  }

  void _refreshNeighborhoods() {
    _neighborhoods = LocalityService.getNeighborhoods(_city, _district);
    if (_neighborhood != null && !_neighborhoods.contains(_neighborhood)) {
      _neighborhood = null;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 16),
        child: Center(
          child: SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(strokeWidth: 2, color: AppTheme.accentMustard),
          ),
        ),
      );
    }

    return Column(
      children: [
        JobFormSection(
          title: 'İl',
          child: SafeDropdownButtonFormField(
            name: 'city',
            value: _city,
            items: _cities,
            decoration: const InputDecoration(
              filled: true,
              fillColor: AppTheme.surfaceOlive,
            ),
            dropdownColor: AppTheme.surfaceOlive,
            style: const TextStyle(color: AppTheme.textCream),
            hint: const Text('İl Seç'),
            onChanged: (value) {
              setState(() {
                _city = value;
                _district = null;
                _neighborhood = null;
                _refreshDistricts();
              });
              _emit();
            },
          ),
        ),
        const SizedBox(height: 12),
        JobFormSection(
          title: 'İlçe',
          child: SafeDropdownButtonFormField(
            name: 'district',
            value: _district,
            items: _districts,
            decoration: const InputDecoration(
              filled: true,
              fillColor: AppTheme.surfaceOlive,
            ),
            dropdownColor: AppTheme.surfaceOlive,
            style: const TextStyle(color: AppTheme.textCream),
            hint: const Text('İlçe Seç'),
            onChanged: _city == null
                ? null
                : (value) {
                    setState(() {
                      _district = value;
                      _neighborhood = null;
                      _refreshNeighborhoods();
                    });
                    _emit();
                  },
          ),
        ),
        const SizedBox(height: 12),
        JobFormSection(
          title: 'Mahalle',
          child: SafeDropdownButtonFormField(
            name: 'neighborhood',
            value: _neighborhood,
            items: _neighborhoods,
            decoration: const InputDecoration(
              filled: true,
              fillColor: AppTheme.surfaceOlive,
            ),
            dropdownColor: AppTheme.surfaceOlive,
            style: const TextStyle(color: AppTheme.textCream),
            hint: Text(_district == null ? 'Önce ilçe seçin' : 'Mahalle Seç'),
            onChanged: _district == null || _neighborhoods.isEmpty
                ? null
                : (value) {
                    setState(() => _neighborhood = value);
                    _emit();
                  },
          ),
        ),
        if (widget.showFullAddress) ...[
          const SizedBox(height: 12),
          JobFormSection(
            title: 'Açık Adres',
            helperText: 'Sokak, bina no, daire vb. Ustaya ödeme sonrası açılır.',
            child: TextFormField(
              controller: _fullAddressController,
              maxLines: 2,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                hintText: 'Sokak, bina no, daire',
                filled: true,
                fillColor: AppTheme.surfaceOlive,
              ),
              onChanged: (_) => _emit(),
            ),
          ),
        ],
      ],
    );
  }
}
