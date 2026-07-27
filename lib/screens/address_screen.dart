import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/customer/customer_saved_address_mapper.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/address_model.dart';
import '../services/customer_integrity_service.dart';
import '../utils/feedback_utils.dart';
import '../widgets/marketplace/structured_address_fields.dart';

class AddressScreen extends ConsumerStatefulWidget {
  const AddressScreen({super.key});

  @override
  ConsumerState<AddressScreen> createState() => _AddressScreenState();
}

class _AddressScreenState extends ConsumerState<AddressScreen> {
  final _integrity = CustomerIntegrityService();
  bool _loading = true;
  bool _submitInFlight = false;
  String? _error;
  List<AddressModel> _activeAddresses = [];
  List<AddressModel> _archivedAddresses = [];
  List<AddressModel> _legacyReadOnlyAddresses = [];
  int _limit = 10;
  int _remaining = 10;
  int _activeCount = 0;
  bool _showArchived = false;
  bool _legacyFallbackActive = false;

  @override
  void initState() {
    super.initState();
    _loadAddresses();
  }

  Future<void> _loadAddresses() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final user = await ref.read(currentUserModelProvider.future);
      final data = await _integrity.listSavedAddresses();
      final rawList = (data['addresses'] as List?) ?? [];
      final active = <AddressModel>[];
      final archived = <AddressModel>[];
      for (final item in rawList) {
        if (item is! Map) continue;
        final map = Map<String, dynamic>.from(item);
        final model = CustomerSavedAddressMapper.fromCallableMap(
          map,
          isDefault: CustomerSavedAddressMapper.matchesUserProfile(
            CustomerSavedAddressMapper.fromCallableMap(map),
            user?.city,
            user?.district,
            user?.address,
          ),
        );
        if (CustomerSavedAddressMapper.isArchived(map)) {
          archived.add(model);
        } else if (CustomerSavedAddressMapper.isActive(map)) {
          active.add(model);
        }
      }

      final legacy = <AddressModel>[];
      var legacyFallback = false;
      if (active.isEmpty && archived.isEmpty) {
        final legacyRaw = user?.savedAddresses ?? [];
        if (legacyRaw.isNotEmpty) {
          legacy.addAll(legacyRaw);
          legacyFallback = true;
        }
      }

      setState(() {
        _activeAddresses = active;
        _archivedAddresses = archived;
        _legacyReadOnlyAddresses = legacy;
        _legacyFallbackActive = legacyFallback;
        _limit = (data['limit'] as num?)?.toInt() ?? 10;
        _remaining = (data['remaining'] as num?)?.toInt() ?? 0;
        _activeCount = (data['activeCount'] as num?)?.toInt() ?? active.length;
        _loading = false;
      });
    } on FirebaseFunctionsException catch (e) {
      setState(() {
        _error = _mapCallableError(e);
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Adresler yüklenemedi. Lütfen tekrar deneyin.';
        _loading = false;
      });
    }
  }

  String _mapCallableError(FirebaseFunctionsException e) {
    final code = e.code;
    final message = e.message ?? '';
    if (code == 'unauthenticated') {
      return 'Oturum süreniz dolmuş olabilir. Lütfen yeniden giriş yapın.';
    }
    if (code == 'already-exists') {
      return 'Bu adres zaten kayıtlı.';
    }
    if (code == 'resource-exhausted' || message.contains('adres')) {
      return message.isNotEmpty
          ? message
          : 'Aktif adres limitine ulaştınız. Eski adresleri arşivleyin.';
    }
    if (code == 'invalid-argument') {
      return 'Adres bilgileri eksik veya geçersiz.';
    }
    if (code == 'permission-denied') {
      return 'Bu işlem için yetkiniz yok.';
    }
    return 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';
  }

  void _showAddressDialog({AddressModel? addressToEdit}) {
    if (_legacyFallbackActive) {
      showThemedSnackBar(
        context,
        'Eski adres kayıtları salt okunurdur. Yeni adres eklemek için arşivleyin veya destek ile iletişime geçin.',
        type: FeedbackType.info,
      );
      return;
    }
    if (addressToEdit == null && _remaining <= 0) {
      showThemedSnackBar(
        context,
        'En fazla $_limit aktif adres kaydedebilirsiniz. Eski adresleri arşivleyin.',
        type: FeedbackType.error,
      );
      return;
    }

    final titleController = TextEditingController(text: addressToEdit?.title);
    final buildingController = TextEditingController();
    final formKey = GlobalKey<FormState>();
    var addressSelection = StructuredAddressSelection(
      city: addressToEdit?.city,
      district: addressToEdit?.district,
      neighborhood: addressToEdit?.neighborhood,
      fullAddress: addressToEdit?.fullAddress,
    );

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom + 20,
          left: 20,
          right: 20,
          top: 20,
        ),
        child: Form(
          key: formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  addressToEdit == null ? 'Yeni Adres Ekle' : 'Adresi Düzenle',
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.textCream,
                  ),
                ),
                SizedBox(height: 20.h),
                TextFormField(
                  controller: titleController,
                  style: const TextStyle(color: AppTheme.textCream),
                  decoration: _inputDecoration('Adres Başlığı (örn: Ev, Ofis)'),
                  validator: (v) =>
                      v == null || v.isEmpty ? 'Başlık giriniz' : null,
                ),
                SizedBox(height: 16.h),
                StructuredAddressFields(
                  initialCity: addressToEdit?.city,
                  initialDistrict: addressToEdit?.district,
                  initialNeighborhood: addressToEdit?.neighborhood,
                  initialFullAddress: addressToEdit?.fullAddress,
                  onChanged: (selection) => addressSelection = selection,
                ),
                SizedBox(height: 12.h),
                TextFormField(
                  controller: buildingController,
                  style: const TextStyle(color: AppTheme.textCream),
                  decoration: _inputDecoration(
                    'Bina / Daire / Erişim notu (isteğe bağlı)',
                  ),
                ),
                SizedBox(height: 20.h),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: _submitInFlight
                        ? null
                        : () async {
                            if (!formKey.currentState!.validate()) return;
                            final validationError = addressSelection.validate(
                              requireFullAddress: true,
                            );
                            if (validationError != null) {
                              showThemedSnackBar(
                                context,
                                validationError,
                                type: FeedbackType.error,
                              );
                              return;
                            }
                            Navigator.pop(context);
                            await _saveAddress(
                              editingId: addressToEdit?.id,
                              title: titleController.text.trim(),
                              city: addressSelection.city!,
                              district: addressSelection.district!,
                              neighborhood: addressSelection.neighborhood,
                              fullAddress: addressSelection.fullAddress!,
                              buildingNo: buildingController.text.trim(),
                            );
                          },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    child: _submitInFlight
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text(
                            'Kaydet',
                            style: TextStyle(fontWeight: FontWeight.bold),
                          ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  InputDecoration _inputDecoration(String label) {
    return InputDecoration(
      labelText: label,
      labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
      filled: true,
      fillColor: AppTheme.backgroundOlive.withValues(alpha: 0.5),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: BorderSide(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
        ),
      ),
    );
  }

  Future<void> _saveAddress({
    String? editingId,
    required String title,
    required String city,
    required String district,
    String? neighborhood,
    required String fullAddress,
    String? buildingNo,
  }) async {
    if (_submitInFlight) return;
    setState(() => _submitInFlight = true);
    try {
      await _integrity.upsertSavedAddress(
        addressId: editingId,
        address: CustomerSavedAddressMapper.toUpsertPayload(
          label: title,
          city: city,
          district: district,
          neighborhood: neighborhood,
          fullAddress: fullAddress,
          buildingNo: buildingNo,
        ),
      );
      await _loadAddresses();
      if (mounted) {
        showThemedSnackBar(
          context,
          'Adres başarıyla kaydedildi',
          type: FeedbackType.success,
        );
      }
    } on FirebaseFunctionsException catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          _mapCallableError(e),
          type: FeedbackType.error,
        );
      }
    } catch (_) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Adres kaydedilemedi.',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _submitInFlight = false);
    }
  }

  Future<void> _confirmArchive(AddressModel address) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Adresi arşivle'),
        content: Text(
          '"${address.title}" adresini arşivlemek istediğinize emin misiniz? '
          'Geçmiş iş adresleri değişmez.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Arşivle'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    if (_submitInFlight) return;
    setState(() => _submitInFlight = true);
    try {
      await _integrity.archiveSavedAddress(address.id);
      await _loadAddresses();
      if (mounted) {
        showThemedSnackBar(
          context,
          'Adres arşivlendi',
          type: FeedbackType.success,
        );
      }
    } on FirebaseFunctionsException catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          _mapCallableError(e),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _submitInFlight = false);
    }
  }

  Future<void> _setDefaultAddress(AddressModel address) async {
    if (_legacyFallbackActive) {
      await _setDefaultFromLegacy(address);
      return;
    }
    try {
      final user = await ref.read(currentUserModelProvider.future);
      if (user == null) return;
      final updatedUser = user.copyWith(
        city: address.city,
        district: address.district,
        address: address.fullAddress,
      );
      await ref.read(firestoreServiceProvider).updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider);
      await _loadAddresses();
      if (mounted) {
        showThemedSnackBar(
          context,
          'Varsayılan adres güncellendi',
          type: FeedbackType.success,
        );
      }
    } catch (_) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Varsayılan adres güncellenemedi.',
          type: FeedbackType.error,
        );
      }
    }
  }

  Future<void> _setDefaultFromLegacy(AddressModel address) async {
    try {
      final user = await ref.read(currentUserModelProvider.future);
      if (user == null) return;
      final updatedUser = user.copyWith(
        city: address.city,
        district: address.district,
        address: address.fullAddress,
      );
      await ref.read(firestoreServiceProvider).updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider);
      if (mounted) {
        showThemedSnackBar(
          context,
          'Konum güncellendi (eski kayıt)',
          type: FeedbackType.success,
        );
      }
    } catch (_) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Konum güncellenemedi.',
          type: FeedbackType.error,
        );
      }
    }
  }

  Widget _buildLimitBanner() {
    return Container(
      width: double.infinity,
      margin: EdgeInsets.fromLTRB(16.w, 16.w, 16.w, 0),
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.35),
        ),
      ),
      child: Text(
        'Aktif adres: $_activeCount / $_limit (kalan: $_remaining)',
        style: const TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  Widget _buildLegacyBanner() {
    return Container(
      width: double.infinity,
      margin: EdgeInsets.fromLTRB(16.w, 12.w, 16.w, 0),
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: Colors.orange.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.orange.withValues(alpha: 0.4)),
      ),
      child: const Text(
        'Eski adres kayıtları salt okunur görüntüleniyor. Yeni kayıtlar güvenli '
        'adres koleksiyonuna yazılır; otomatik taşıma bu aşamada yapılmaz.',
        style: TextStyle(color: AppTheme.textCream, fontSize: 12),
      ),
    );
  }

  Widget _addressTile(
    AddressModel address, {
    required bool archived,
    bool readOnly = false,
  }) {
    return Card(
      color: AppTheme.surfaceOlive,
      margin: EdgeInsets.only(bottom: 12.h),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: address.isDefault
              ? AppTheme.accentMustard
              : Colors.transparent,
        ),
      ),
      child: ListTile(
        leading: Icon(
          address.title.toLowerCase().contains('ev') ? Icons.home : Icons.work,
          color: AppTheme.accentMustard,
        ),
        title: Text(
          address.title,
          style: const TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.bold,
          ),
        ),
        subtitle: Text(
          '${address.fullAddress}\n${address.neighborhood ?? ''}${address.neighborhood != null ? ', ' : ''}${address.district} / ${address.city}',
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
        ),
        isThreeLine: true,
        trailing: readOnly
            ? null
            : PopupMenuButton<String>(
                iconColor: AppTheme.textCream,
                onSelected: (value) {
                  if (value == 'edit')
                    _showAddressDialog(addressToEdit: address);
                  if (value == 'archive') _confirmArchive(address);
                  if (value == 'default') _setDefaultAddress(address);
                },
                itemBuilder: (context) => [
                  if (!archived && !address.isDefault)
                    const PopupMenuItem(
                      value: 'default',
                      child: Text('Varsayılan Yap'),
                    ),
                  if (!archived)
                    const PopupMenuItem(value: 'edit', child: Text('Düzenle')),
                  if (!archived)
                    const PopupMenuItem(
                      value: 'archive',
                      child: Text(
                        'Arşivle',
                        style: TextStyle(color: Colors.orange),
                      ),
                    ),
                ],
              ),
        onTap: archived || readOnly ? null : () => _setDefaultAddress(address),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final displayActive = _legacyFallbackActive
        ? _legacyReadOnlyAddresses
        : _activeAddresses;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Adreslerim'),
        backgroundColor: AppTheme.backgroundOlive,
        foregroundColor: AppTheme.textCream,
        actions: [
          IconButton(
            icon: Icon(
              _showArchived ? Icons.expand_less : Icons.archive_outlined,
            ),
            tooltip: 'Arşivlenmiş adresler',
            onPressed: () => setState(() => _showArchived = !_showArchived),
          ),
        ],
      ),
      floatingActionButton: _legacyFallbackActive
          ? null
          : FloatingActionButton(
              onPressed: _submitInFlight ? null : () => _showAddressDialog(),
              backgroundColor: AppTheme.accentMustard,
              child: const Icon(Icons.add, color: AppTheme.backgroundOlive),
            ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    _error!,
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                  SizedBox(height: 12.h),
                  FilledButton(
                    onPressed: _loadAddresses,
                    child: const Text('Tekrar dene'),
                  ),
                ],
              ),
            )
          : RefreshIndicator(
              onRefresh: _loadAddresses,
              child: ListView(
                padding: EdgeInsets.all(16.w),
                children: [
                  if (!_legacyFallbackActive) _buildLimitBanner(),
                  if (_legacyFallbackActive) _buildLegacyBanner(),
                  if (displayActive.isEmpty && _archivedAddresses.isEmpty)
                    Padding(
                      padding: EdgeInsets.only(top: 80.h),
                      child: Column(
                        children: [
                          const Icon(
                            Icons.location_off,
                            size: 64,
                            color: AppTheme.secondaryGrey,
                          ),
                          SizedBox(height: 16.h),
                          const Text(
                            'Kayıtlı adresiniz yok',
                            style: TextStyle(color: AppTheme.textCream),
                          ),
                        ],
                      ),
                    )
                  else ...[
                    ...displayActive.map(
                      (a) => _addressTile(
                        a,
                        archived: false,
                        readOnly: _legacyFallbackActive,
                      ),
                    ),
                    if (_showArchived && _archivedAddresses.isNotEmpty) ...[
                      SizedBox(height: 16.h),
                      Text(
                        'Arşivlenmiş Adresler',
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.8),
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      ..._archivedAddresses.map(
                        (a) => _addressTile(a, archived: true),
                      ),
                    ],
                  ],
                ],
              ),
            ),
    );
  }
}
