import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/safe_user_error.dart';
import '../../../core/theme/app_theme.dart';
import '../../../features/provider_area/provider_service_area.dart';
import '../../../utils/turkish_cities.dart';

/// Usta 360: the open request for another province (approve / refuse) and
/// changing the province and districts by hand. Permission, audit and what
/// moves with a new province are on the server (provider_service_area.ts).
class CrmProviderAreaCard extends ConsumerStatefulWidget {
  const CrmProviderAreaCard({
    super.key,
    required this.providerId,
    required this.city,
    required this.districts,
    required this.approved,
    required this.onChanged,
  });

  final String providerId;
  final String? city;
  final List<String> districts;

  /// The server changes the area of approved ustas only; before that the usta
  /// still picks it in the app.
  final bool approved;
  final VoidCallback onChanged;

  @override
  ConsumerState<CrmProviderAreaCard> createState() =>
      _CrmProviderAreaCardState();
}

class _CrmProviderAreaCardState extends ConsumerState<CrmProviderAreaCard> {
  ServiceAreaRequest? _request;
  bool _failed = false;
  bool _busy = false;

  ProviderServiceAreaService get _service =>
      ref.read(providerServiceAreaServiceProvider);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _failed = false);
    try {
      final request = await _service.requestOf(widget.providerId);
      if (mounted) setState(() => _request = request);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  Future<void> _run(String done, Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return;
      _tell(done);
      widget.onChanged();
    } catch (e) {
      if (!mounted) return;
      _tell(
        e is FirebaseFunctionsException
            ? (e.message ?? SafeUserError.generalActionFailure)
            : SafeUserError.messageFor(e),
      );
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        await _load();
      }
    }
  }

  void _tell(String text) => ScaffoldMessenger.of(
    context,
  ).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _approve(ServiceAreaRequest request) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          'Hizmet ili ${request.city} olsun mu?',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          'Onaydan önce ustayı arayıp gerçekten ${request.city} ilinde '
          'çalıştığını doğrulayın. Verdiği teklifler ve aldığı işler sürer. '
          'Eski ildeki servis ücretleri kalkar, iş fiyatları kalır.',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Onayla'),
          ),
        ],
      ),
    );
    if (yes != true) return;
    await _run(
      'Hizmet ili ${request.city} oldu.',
      () => _service.approve(widget.providerId, request),
    );
  }

  Future<void> _reject() async {
    final result = await showDialog<_AreaChange>(
      context: context,
      builder: (_) => const _AreaDialog.reason(),
    );
    if (result == null) return;
    await _run(
      'Talep reddedildi, ustaya nedeni yazıldı.',
      () => _service.reject(widget.providerId, result.reason),
    );
  }

  Future<void> _edit() async {
    final city = TurkishCities.normalizeCity(widget.city);
    final result = await showDialog<_AreaChange>(
      context: context,
      builder: (_) => _AreaDialog(
        city: city,
        districts: knownDistricts(city, widget.districts),
      ),
    );
    if (result == null) return;
    await _run(
      'Hizmet bölgesi güncellendi.',
      () => _service.setArea(
        widget.providerId,
        result.city!,
        result.districts.toList(),
        result.reason,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final request = _request;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (_failed)
          TextButton(
            onPressed: _load,
            child: const Text('İl değişikliği talebi okunamadı. Tekrar dene'),
          ),
        if (request != null)
          Card(
            key: const Key('crm-area-request'),
            color: AppTheme.surfaceOlive,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'İl değiştirmek istiyor: ${request.city} '
                    '(${request.districts.join(', ')})',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: [
                      FilledButton(
                        onPressed: _busy ? null : () => _approve(request),
                        child: const Text('Onayla'),
                      ),
                      OutlinedButton(
                        onPressed: _busy ? null : _reject,
                        child: const Text('Reddet'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        if (widget.approved)
          OutlinedButton.icon(
            key: const Key('crm-area-edit'),
            onPressed: _busy ? null : _edit,
            icon: const Icon(Icons.edit_location_alt_outlined),
            label: const Text('İl ve ilçeleri değiştir'),
          ),
      ],
    );
  }
}

typedef _AreaChange = ({String? city, Set<String> districts, String reason});

/// Area and reason, or the reason alone when a request is refused.
class _AreaDialog extends StatefulWidget {
  const _AreaDialog({required this.city, required this.districts})
    : reasonOnly = false;
  const _AreaDialog.reason()
    : reasonOnly = true,
      city = null,
      districts = const {};

  final bool reasonOnly;
  final String? city;
  final Set<String> districts;

  @override
  State<_AreaDialog> createState() => _AreaDialogState();
}

class _AreaDialogState extends State<_AreaDialog> {
  late String? _city = widget.city;
  late Set<String> _districts = widget.districts;
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ready =
        _reason.text.trim().length >= 5 &&
        (widget.reasonOnly || (_city != null && _districts.isNotEmpty));
    return AlertDialog(
      backgroundColor: AppTheme.surfaceOlive,
      title: Text(
        widget.reasonOnly ? 'Talebi reddet' : 'İl ve ilçeleri değiştir',
        style: TextStyle(color: AppTheme.textCream),
      ),
      content: SizedBox(
        width: 480,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (!widget.reasonOnly) ...[
                ServiceAreaPicker(
                  city: _city,
                  districts: _districts,
                  savedCity: widget.city,
                  onChanged: (city, districts) => setState(() {
                    _city = city;
                    _districts = districts;
                  }),
                ),
                if (_city != widget.city)
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Text(
                      'Verdiği teklifler ve aldığı işler sürer. Eski ildeki '
                      'servis ücretleri kalkar, iş fiyatları kalır.',
                      style: TextStyle(
                        color: AppTheme.secondaryGrey,
                        fontSize: 13,
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
              ],
              TextField(
                key: const Key('crm-area-reason'),
                controller: _reason,
                maxLines: 2,
                style: TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  labelText: widget.reasonOnly
                      ? 'Neden (ustaya gönderilir)'
                      : 'Neden (kayda yazılır, en az 5 karakter)',
                ),
                onChanged: (_) => setState(() {}),
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Vazgeç'),
        ),
        FilledButton(
          onPressed: ready
              ? () => Navigator.pop<_AreaChange>(context, (
                  city: _city,
                  districts: _districts,
                  reason: _reason.text.trim(),
                ))
              : null,
          child: Text(widget.reasonOnly ? 'Reddet' : 'Kaydet'),
        ),
      ],
    );
  }
}
